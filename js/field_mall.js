'use strict';
// ショッピングモール (mall, on the surface): a big shopping mall shut some fifteen years ago. It was white and still is, under the dust; most lamps are dead, a pane here and there is broken, ceilings have come down. Two or three storeys of shops round
// open wells under a glass roof that lets the night in, a square with a dry fountain, a food court, boards with the plan of the place. Its device: escalators and
// moving walks that never stopped. Who stands on one is carried; walked with, it is quick, walked against, slow. The foes ride them too.
// The plan is drawn from the area's own dice alone. An escalator's body, where you stand on it, is a slope of fine steps that does not
// move (the drawn treads run within a hand's breadth of it): nothing that moves can shut anyone in, and every screen has the same ground.
// Also here: the merchant's hall, the rooms, the way to the guardian and its hall (the mall's event square), and the lift.
(function () {
  if (!G.LevelGen) return;
  const ML = (G.Mall = {});
  const LG = G.LevelGen, H = LG._, F = G.FieldGen, FB = F._, U = G.U, T = G.Backroom.T, BF = F._backroom;
  const { MM, quad, bxm, tube, carton } = T;
  const V = (x, y, z) => new THREE.Vector3(x, y, z), P = () => G.Props, noop = () => {};
  const hsh = (x, z, k) => { let h = Math.imul(Math.round(x * 97) | 0, 374761393) ^ Math.imul(Math.round(z * 89) | 0, 668265263) ^ Math.imul((k | 0) + 1, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k], mix = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
  const UV4 = [[0, 0], [1, 0], [1, 1], [0, 1]];
  // a storey's height, its slab, the clear height under it; the height of a rail; the ways out's height
  const FH = ML.FH = 5, SLAB = ML.SLAB = 0.6, CLR = FH - SLAB, RAIL = 1.05, DOOR = ML.DOOR = 4.4;
  // metres a second along the ground: the walks as fast as the foundry's belts, the escalators slower
  const SP_W = ML.SP_W = 3.2, SP_E = ML.SP_E = 2.4;
  ML.LAYOUTS = ['twin', 'galleria', 'court'];

  G.Tex.BIOMES.mall = { name: 'ショッピングモール', stone: '#8d877a', stone2: '#8d877a', floor: '#857d6e', trim: '#8f897c', rock: '#6a665e', wood: '#6f5a45', fog: '#14181e', fogD: 0.0085, hemiS: '#b9c4d4', hemiG: '#6f6a60', hemiI: 0.82, amb: 0.5, moon: '#b8cbe8', moonI: 0.5, sunDir: [0.03, 1, 0.05], torch: '#ffe2b4', flame: 0xffe2b4, cloth: '#5a3436', accent: 'bones', floorTex: 'earth',
    mood: { c: '#3a4450', vig: 'rgba(8,11,17,0.6)', p: [0.72, 0.82, 1], dread: '#1c1f2a', moon: '#c4d2ee', edge: '8,11,17' } };

  // ================================================================ the make of things (drawn once on the graphics card: gfx.js)
  const SURF = {
    // the floor (2.4 m a tile, four slabs a side): pale stone that was polished once, dull now. (What is laid over all of a place - dust, puddles, slabs that are missing - is the shader's: AGE, below)
    mlTile: [1024, 0.35, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 q = uv * 4., id = mod(floor(q), 4.), f = fract(q); float e = min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)) * .6;
  float k = fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5), j = smoothstep(.0045, .0015, e);
  float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 18., 2.), n3 = vnoise(uv * 420., 420., 3.);
  vec3 a = voro(uv, 90., 4.), b = voro(uv, 190., 5.);
  vec3 c = vec3(.64, .62, .575) * (.93 + k * .12) * (1. + (n1 - .5) * .20 + (n2 - .5) * .09 + (n3 - .5) * .04);
  c = mix(c, vec3(.42, .385, .355), smoothstep(.26, .14, a.x) * step(.72, a.z) * .6); c = mix(c, vec3(.76, .74, .70), smoothstep(.3, .16, b.x) * step(.70, b.z) * .5); c = mix(c, vec3(.24, .22, .21), smoothstep(.22, .1, b.x) * step(b.z, .10) * .6);
  float wear = smoothstep(.5, .8, fbm(uv, 5., 8.)), scuff = smoothstep(.76, .84, fbmA(uv, vec2(7., 40.), 9.)) * wear;
  float grime = smoothstep(.060, .0, e) * smoothstep(.30, .72, fbm(uv, 9., 12.)); c = mix(c, c * vec3(.66, .63, .58), grime * .5); c = mix(c, c * .62, scuff * .35); c = mix(c, vec3(.36, .34, .30), j * .7);
  h = .5 - j * .22 + (n3 - .5) * .01; col = S(c); rough = .40 + n1 * .10 + wear * .12 + scuff * .20 + grime * .18 + j * .4; metal = 0.;
}`],
    // its dark companion (2.4 m a tile, eight slabs a side), for the bands and the squares
    mlDark: [512, 0.35, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 q = uv * 8., id = mod(floor(q), 8.), f = fract(q); float e = min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)) * .3;
  float k = fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5), j = smoothstep(.0045, .0015, e), n1 = fbm(uv, 4., 1.), n3 = vnoise(uv * 256., 256., 3.); vec3 b = voro(uv, 120., 5.);
  vec3 c = vec3(.27, .27, .28) * (.84 + k * .32) * (1. + (n1 - .5) * .2 + (n3 - .5) * .05); c = mix(c, vec3(.60, .60, .62), smoothstep(.26, .12, b.x) * step(.80, b.z) * .5); c = mix(c, vec3(.17), j * .7);
  h = .5 - j * .22; col = S(c); rough = .42 + n1 * .16 + j * .35; metal = 0.;
}`],
    // a shop's boards (2 m a tile, laid along v): the varnish gone grey, black where the wet got in, a board here and there sprung
    mlWood: [1024, 0.7, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float s = uv.x * 14., i = mod(floor(s), 14.), k = fract(sin(i * 12.9) * 4375.5), t = uv.y * 2. + k, l = floor(t), k2 = fract(sin((i + mod(l, 2.) * 17.) * 7.7) * 3758.5);
  float jx = min(fract(s), 1. - fract(s)) * .143, jy = min(fract(t), 1. - fract(t)), j = max(smoothstep(.006, .002, jx), smoothstep(.0035, .001, jy));
  float g = fbmA(uv + vec2(k * .37, k2 * .61), vec2(70., 5.), 1.), g2 = fbmA(uv + vec2(k2, k), vec2(240., 14.), 2.), n1 = fbm(uv, 3., 3.), wet = smoothstep(.52, .72, fbm(uv, 4., 13.)), worn = smoothstep(.46, .66, fbmA(uv, vec2(20., 5.), 23.));
  vec3 c = mix(vec3(.36, .255, .165), vec3(.47, .36, .25), clamp(g * .8 + (k2 - .5) * .7 + .1, 0., 1.)) * (1. + (g2 - .5) * .35); c *= .84 + n1 * .28; c = mix(c, vec3(dot(c, vec3(.4))) * vec3(1.02, .98, .90), worn * .65); c = mix(c, c * vec3(.38, .36, .33), wet * .75); c = mix(c, vec3(.07, .05, .035), j * .9);
  h = .5 - j * .3 + (g2 - .5) * .12 + (k2 - .5) * .1; col = S(c); rough = .66 + n1 * .16 + j * .2 - wet * .14; metal = 0.;
}`],
    // carpet of the dearer shops (1.6 m a tile): trodden flat, matted, rings of old wet in it
    mlCarpet: [512, 0.9, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 14., 21.), n3 = vnoise(uv * 256., 256., 3.); vec3 t = voro(uv, 110., 6.); float loop = smoothstep(.62, .08, t.x), lay = smoothstep(.35, .65, fbmA(uv, vec2(5., 9.), 9.)), w = fbm(uv, 3., 33.), ring = smoothstep(.035, .0, abs(w - .56)), wet = smoothstep(.55, .60, w);
  vec3 c = vec3(.46, .44, .41) * (.72 + loop * .34 + (t.z - .5) * .24 + (n3 - .5) * .2) * (1. - lay * .22 + (n1 - .5) * .34 + (n2 - .5) * .24); c *= mix(vec3(1.), vec3(.60, .54, .44), wet * .8); c *= 1. - ring * .45; c = mix(c, vec3(.17, .19, .13), smoothstep(.66, .78, fbm(uv, 9., 51.)) * .6);
  h = .3 + loop * .4 * (1. - lay * .6); col = S(c); rough = .97; metal = 0.;
}`],
    // wall panels (2.4 by 2.4 m a tile: 1.2 by 0.8 m boards with open joints): white lacquer gone a little to cream, thin runs of water down it
    mlWall: [1024, 0.4, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 q = uv * vec2(2., 3.), id = mod(floor(q), vec2(2., 3.)), f = fract(q), p = f * vec2(1.2, .8); float e = min(min(p.x, 1.2 - p.x), min(p.y, .8 - p.y));
  float k = fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5), j = smoothstep(.006, .0035, e), bev = smoothstep(.016, .006, e) * (1. - j), n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 22., 2.), n3 = vnoise(uv * 400., 400., 3.);
  float run = smoothstep(.6, .85, fbmA(uv, vec2(36., 3.), 6.));
  vec3 c = vec3(.68, .665, .62) * (.95 + k * .10) * (1. + (n1 - .5) * .13 + (n2 - .5) * .06 + (n3 - .5) * .02); c = mix(c, c * vec3(.80, .765, .71), run * .55); c = mix(c, c * vec3(.74, .71, .66), smoothstep(.05, .0, e) * smoothstep(.35, .75, fbm(uv, 7., 14.)) * .6); c = mix(c, vec3(.43, .415, .375), j * .75);
  float s = smoothstep(.004, .0025, length(p - vec2(.05, .05))) + smoothstep(.004, .0025, length(p - vec2(1.15, .05))) + smoothstep(.004, .0025, length(p - vec2(.05, .75))) + smoothstep(.004, .0025, length(p - vec2(1.15, .75))); c = mix(c, vec3(.55), min(s, 1.) * .7);
  h = .55 - j * .4 - bev * .1; col = S(c); rough = .58 + n1 * .1 + run * .06 + j * .3; metal = 0.;
}`],
    // the ceiling (2.4 m a tile: 1.2 by 0.6 m boards, a band of fine holes in every second one), white once, a little yellow
    mlCeil: [1024, 0.35, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 q = uv * vec2(2., 4.), id = mod(floor(q), vec2(2., 4.)), f = fract(q), p = f * vec2(1.2, .6); float e = min(min(p.x, 1.2 - p.x), min(p.y, .6 - p.y));
  float j = smoothstep(.007, .004, e), n1 = fbm(uv, 3., 1.), n3 = vnoise(uv * 400., 400., 3.), k = mod(id.x + id.y, 2.);
  vec2 g = fract(uv * 96.) - .5; float hole = smoothstep(.26, .18, length(g)) * step(.5, k) * smoothstep(.06, .07, e);
  vec3 c = vec3(.64, .63, .59) * (1. + (n1 - .5) * .14 + (n3 - .5) * .02); c = mix(c, vec3(.36), hole * .45); c = mix(c, vec3(.36, .35, .32), j * .7); c = mix(c, c * vec3(.74, .68, .58), smoothstep(.60, .74, fbm(uv, 2., 21.)) * .10);
  h = .5 - j * .3 - hole * .15; col = S(c); rough = .85; metal = 0.;
}`],
    // brushed steel (1.2 m a tile, brushed along u), dull and pitted, rust in spots
    mlSteel: [512, 0.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float g = fbmA(uv, vec2(6., 200.), 1.), g2 = fbmA(uv, vec2(3., 90.), 2.), n1 = fbm(uv, 4., 3.), n2 = fbm(uv, 26., 8.), sm = smoothstep(.45, .75, fbm(uv, 7., 5.)), r = smoothstep(.64, .76, fbm(uv, 8., 41.) * .7 + n2 * .3);
  vec3 c = vec3(.56, .555, .54) * (1. + (g - .5) * .24 + (g2 - .5) * .16 + (n1 - .5) * .24); c = mix(c, c * vec3(.68, .63, .55), sm * .6); c = mix(c, mix(vec3(.25, .13, .07), vec3(.40, .22, .11), n2), r * .9);
  h = .5 + (g - .5) * .06 + r * (n2 - .3) * .3; col = S(c); rough = .52 + g * .12 + sm * .16 + r * .3; metal = .72 * (1. - r * .9) * (1. - sm * .3);
}`],
    // an escalator's tread and a walk's pallet: ribs along v, 5 cm of them a tile's tenth, bare where feet went, rust and fluff down between
    mlTread: [256, 0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float s = abs(fract(uv.x * 32.) - .5) * 2., rib = smoothstep(.42, .58, s), n1 = fbm(uv, 6., 1.), n2 = fbm(uv, 14., 5.), n3 = vnoise(uv * 128., 128., 2.), r = smoothstep(.44, .64, n2);
  vec3 c = mix(mix(vec3(.085, .075, .065), vec3(.20, .11, .06), r), mix(vec3(.37, .365, .35), vec3(.33, .20, .115), r * .75), rib) * (.78 + n1 * .4 + (n3 - .5) * .16); h = rib * .8; col = S(c); rough = .56 + (1. - rib) * .3 + r * .2; metal = .55 * rib * (1. - r * .8);
}`],
  };
  const regSurf = () => { const X = G.GFX; if (X && X.EXSRC) for (const k in SURF) if (!X.EXSRC[k]) X.EXSRC[k] = SURF[k]; };
  regSurf();

  // ---------------------------------------------------------------- pictures drawn on a canvas (no dice: a fixed sequence)
  const GC = {}, gk = (k, f) => GC[k] || (GC[k] = f());
  const canvasTex = (wd, ht, draw) => { const c = document.createElement('canvas'); c.width = wd; c.height = ht; const g = c.getContext('2d'); draw(g, wd, ht); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; return t; };
  const prand = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // the shops' signs, four across and five down: [a word, a small line, ground, ink, figure]. Drawn in the
  // writing all the signs of the world are in (oddscript.js), beside a figure of what is sold
  const SIGN = [
    ['a', 'WEAR', '#f4f1ea', '#1d1d22', 'hanger'], ['b', 'SHOES', '#23314a', '#f6efe0', 'shoe'], ['c', 'BOOKS', '#1f5a48', '#fff4d8', 'book'], ['d', 'CAFE', '#4a2c1c', '#ffe3b4', 'cup'],
    ['e', 'TOYS', '#ffcf3a', '#c2263a', 'star'], ['f', 'ELECTRIC', '#1458c8', '#ffffff', 'plug'], ['g', 'DRUG', '#ffffff', '#12906a', 'cross'], ['h', 'HOME', '#8c5a38', '#fff6e6', 'chair'],
    ['i', 'WATCH', '#15161c', '#e6c884', 'clock'], ['j', 'FLOWERS', '#f7dfe4', '#b03a5c', 'flower'], ['k', 'MUSIC', '#7a1f2c', '#ffe9c8', 'note'], ['l', 'GLASSES', '#e6eef2', '#1c4a6a', 'glass'],
    ['m', 'NOODLES', '#b3241e', '#fff2d2', 'bowl'], ['n', 'CURRY', '#e08a1a', '#3a1c08', 'bowl'], ['o', 'BAKERY', '#f3dcb0', '#6a3a18', 'loaf'], ['p', 'SWEETS', '#f3a9bd', '#5a1f38', 'cone'],
    ['q', 'EXIT', '#0a8f4e', '#ffffff', 'run'], ['r', 'INFORMATION', '#1c4a8a', '#ffffff', 'info'], ['s', 'EVENT SQUARE', '#20242e', '#ffd870', 'star'], ['t', 'RESTROOM', '#3a4654', '#ffffff', 'wc'],
  ];
  const FIG = {
    hanger(g) { g.beginPath(); g.moveTo(0, -20); g.lineTo(0, -8); g.lineTo(-40, 20); g.lineTo(40, 20); g.lineTo(0, -8); g.stroke(); g.beginPath(); g.arc(5, -22, 8, Math.PI, Math.PI * 2.4); g.stroke(); },
    shoe(g) { g.beginPath(); g.moveTo(-38, -20); g.lineTo(-10, -20); g.quadraticCurveTo(0, 0, 30, 4); g.quadraticCurveTo(42, 8, 40, 20); g.lineTo(-38, 20); g.closePath(); g.fill(); },
    book(g) { g.beginPath(); g.moveTo(0, -18); g.quadraticCurveTo(-20, -30, -40, -20); g.lineTo(-40, 20); g.quadraticCurveTo(-20, 10, 0, 22); g.quadraticCurveTo(20, 10, 40, 20); g.lineTo(40, -20); g.quadraticCurveTo(20, -30, 0, -18); g.lineTo(0, 22); g.stroke(); },
    cup(g) { g.fillRect(-30, -12, 46, 34); g.beginPath(); g.arc(18, 3, 12, -1.4, 1.4); g.stroke(); for (const x of [-20, -7, 6]) { g.beginPath(); g.moveTo(x, -18); g.quadraticCurveTo(x + 6, -24, x, -32); g.stroke(); } },
    star(g) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 15 : 36; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); },
    plug(g) { for (const x of [-14, 7]) g.fillRect(x, -36, 7, 20); g.beginPath(); g.moveTo(-24, -14); g.lineTo(24, -14); g.lineTo(24, 2); g.quadraticCurveTo(22, 20, 0, 20); g.quadraticCurveTo(-22, 20, -24, 2); g.closePath(); g.fill(); g.fillRect(-4, 20, 8, 16); },
    cross(g) { g.fillRect(-11, -34, 22, 68); g.fillRect(-34, -11, 68, 22); },
    chair(g) { g.fillRect(-24, -34, 9, 68); g.fillRect(-24, 0, 46, 9); g.fillRect(14, 0, 9, 34); },
    clock(g) { g.beginPath(); g.arc(0, 0, 33, 0, 7); g.stroke(); g.beginPath(); g.moveTo(0, -22); g.lineTo(0, 0); g.lineTo(15, 9); g.stroke(); },
    flower(g) { for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(Math.cos(i * 1.047) * 20, Math.sin(i * 1.047) * 20, 12, 0, 7); g.fill(); } },
    note(g) { g.beginPath(); g.ellipse(-18, 24, 13, 9, -0.3, 0, 7); g.ellipse(22, 16, 13, 9, -0.3, 0, 7); g.fill(); g.fillRect(-9, -30, 6, 54); g.fillRect(29, -36, 6, 52); g.beginPath(); g.moveTo(-9, -30); g.lineTo(35, -38); g.lineTo(35, -26); g.lineTo(-9, -18); g.fill(); },
    glass(g) { for (const x of [-21, 21]) { g.beginPath(); g.arc(x, 2, 16, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(-6, 0); g.quadraticCurveTo(0, -7, 6, 0); g.stroke(); },
    bowl(g) { g.beginPath(); g.arc(0, -4, 34, 0, Math.PI); g.closePath(); g.fill(); g.fillRect(-13, 28, 26, 6); for (const x of [-12, 4]) { g.beginPath(); g.moveTo(x, -12); g.quadraticCurveTo(x + 8, -22, x, -34); g.stroke(); } },
    loaf(g) { g.beginPath(); g.ellipse(0, 4, 38, 22, 0, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; for (const x of [-16, 0, 16]) { g.beginPath(); g.moveTo(x - 5, -8); g.lineTo(x + 5, 12); g.stroke(); } g.globalCompositeOperation = 'source-over'; },
    cone(g) { g.beginPath(); g.moveTo(-20, 0); g.lineTo(20, 0); g.lineTo(0, 38); g.fill(); g.beginPath(); g.arc(0, -12, 22, 0, 7); g.fill(); },
    run(g) { g.beginPath(); g.arc(12, -30, 8, 0, 7); g.fill(); g.lineWidth = 9; g.beginPath(); g.moveTo(4, -16); g.lineTo(-4, 8); g.lineTo(12, 18); g.lineTo(8, 36); g.moveTo(-4, 8); g.lineTo(-14, 24); g.lineTo(-30, 24); g.moveTo(-20, -8); g.lineTo(4, -16); g.lineTo(16, 0); g.lineTo(28, -4); g.stroke(); },
    info(g) { g.beginPath(); g.arc(0, -10, 24, Math.PI * 0.85, Math.PI * 2.15); g.lineTo(0, 36); g.closePath(); g.stroke(); g.beginPath(); g.arc(0, -12, 8, 0, 7); g.fill(); },
    wc(g) { for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 20, -26, 8, 0, 7); g.fill(); g.beginPath(); if (s < 0) { g.moveTo(-32, -14); g.lineTo(-8, -14); g.lineTo(-20, 34); } else { g.moveTo(20, -16); g.lineTo(34, 18); g.lineTo(6, 18); } g.fill(); } },
  };
  // what the years do to a picture: washed out, brown with damp, run down by water, creased (over x, y, W, H; r its dice, k how badly)
  function aged(g, x, y, W, H, r, k) { k *= 0.62;
    g.fillStyle = `rgba(128,118,96,${0.30 * k})`; g.fillRect(x, y, W, H); const s = Math.min(W, H);
    const spot = (cx, cy, R, a) => { const q = g.createRadialGradient(cx, cy, 0, cx, cy, R); q.addColorStop(0, `rgba(58,42,22,${a})`); q.addColorStop(0.55, `rgba(58,42,22,${a * 0.7})`); q.addColorStop(1, 'rgba(58,42,22,0)'); g.fillStyle = q; g.fillRect(cx - R, cy - R, R * 2, R * 2); };
    for (let i = 0; i < 8; i++) { const cx = x + r() * W, cy = y + r() * H, R = s * (0.10 + r() * 0.26), a = (0.07 + r() * 0.15) * k; for (let j = 0; j < 6; j++) spot(cx + (r() - 0.5) * R * 2.2, cy + (r() - 0.5) * R * 1.8, R * (0.45 + r() * 0.6), a); }
    // (two edges where the damp stopped and dried)
    for (let i = 0; i < 2; i++) { const cx = x + r() * W, cy = y + r() * H, R = s * (0.22 + r() * 0.34), a = []; for (let j = 0; j < 11; j++) a.push(0.6 + r() * 0.8); g.beginPath(); for (let j = 0; j <= 66; j++) { const u = (j % 66) / 6, f = Math.floor(u), t = u - f, e = t * t * (3 - 2 * t), q = R * (a[f % 11] * (1 - e) + a[(f + 1) % 11] * e), w = j / 66 * 6.2832; if (j) g.lineTo(cx + Math.cos(w) * q, cy + Math.sin(w) * q); else g.moveTo(cx + Math.cos(w) * q, cy + Math.sin(w) * q); } g.fillStyle = `rgba(58,42,22,${0.10 * k})`; g.fill(); g.strokeStyle = `rgba(44,29,13,${0.20 * k})`; g.lineWidth = s * 0.012; g.stroke(); }
    for (let i = 0; i < 26; i++) { const cx = x + r() * W, L = H * (0.15 + r() * 0.8), w = 1 + r() * r() * W * 0.035, q = g.createLinearGradient(0, y, 0, y + L), a = (0.10 + r() * 0.30) * k; q.addColorStop(0, `rgba(34,26,16,${a})`); q.addColorStop(1, 'rgba(34,26,16,0)'); g.fillStyle = q; g.fillRect(cx, y, w, L); }
    for (let i = 0; i < 60; i++) { g.fillStyle = r() < 0.5 ? `rgba(24,19,13,${0.2 * k})` : `rgba(196,188,168,${0.16 * k})`; g.fillRect(x + r() * W, y + r() * H, 1 + r() * s * 0.03, 1 + r() * 3); }
    g.lineCap = 'butt'; for (let i = 0; i < 4; i++) { const a = r() < 0.5, u = r(); g.strokeStyle = `rgba(214,206,186,${0.22 * k})`; g.lineWidth = 2; g.beginPath(); if (a) { g.moveTo(x, y + u * H); g.lineTo(x + W, y + (u + (r() - 0.5) * 0.2) * H); } else { g.moveTo(x + u * W, y); g.lineTo(x + (u + (r() - 0.5) * 0.2) * W, y + H); } g.stroke(); }
  }
  // a hole with a ragged edge, n corners, about (x, y)
  const ragged = (g, x, y, a, b, n, r) => { g.beginPath(); for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, q = 0.55 + r() * 0.6; g.lineTo(x + Math.cos(t) * a * q, y + Math.sin(t) * b * q); } g.closePath(); g.fill(); };
  // the marks and the small growth, four by four squares of half a thousand points: see DEC
  const DEC = { hole: 0, hole2: 1, crack: 2, web: 3, run: 4, ring: 5, spall: 6, dust: 7, shards: 8, moss: 9, leaves: 10, paper: 11, grass: 12, vine: 13, ivy: 14, tag: 15 };
  const decTex = () => canvasTex(2048, 2048, (g) => {
    const cell = (k, f) => { g.save(); g.translate((k % 4) * 512, (k >> 2) * 512); g.beginPath(); g.rect(3, 3, 506, 506); g.clip(); f(prand(1301 + k * 977)); g.restore(); };
    const fade = (x, y, R, rgb, a) => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(0.6, `rgba(${rgb},${a * 0.55})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); };
    // (what lies over a ceiling where its boards are gone: joists, a duct with its lagging hanging, pipes, black behind)
    for (const k of [0, 1]) cell(k, (r) => {
      g.fillStyle = '#0a0908'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 40; i++) fade(r() * 512, r() * 512, 40 + r() * 110, '34,29,22', 0.35);
      for (let i = 0; i < 4; i++) { const x = 40 + i * 140 + r() * 30; g.fillStyle = '#1d1a16'; g.fillRect(x, 0, 34, 512); g.fillStyle = '#332c23'; g.fillRect(x, 0, 6, 512); g.fillStyle = '#0c0a08'; g.fillRect(x + 28, 0, 6, 512); }
      const y = k ? 300 : 120, q = g.createLinearGradient(0, y, 0, y + 110); q.addColorStop(0, '#15130f'); q.addColorStop(0.35, '#5a5448'); q.addColorStop(0.6, '#3a352d'); q.addColorStop(1, '#0e0c0a'); g.fillStyle = q; g.fillRect(0, y, 512, 110); g.fillStyle = 'rgba(10,8,6,0.8)'; for (let x = 30 + r() * 60; x < 512; x += 118) g.fillRect(x, y, 5, 110);
      g.fillStyle = '#584a36'; for (let i = 0; i < 5; i++) ragged(g, 60 + r() * 380, y + 80 + r() * 40, 30 + r() * 40, 14 + r() * 26, 11, r); g.fillStyle = 'rgba(120,104,74,0.6)'; for (let i = 0; i < 6; i++) ragged(g, 60 + r() * 380, y + 76 + r() * 40, 10 + r() * 22, 6 + r() * 12, 9, r);
      for (let i = 0; i < 3; i++) { const v = (k ? 60 : 300) + i * 46 + r() * 16; g.fillStyle = ['#4a2c1a', '#3b3a36', '#553420'][i]; g.fillRect(0, v, 512, 12 + i * 3); g.fillStyle = 'rgba(190,160,120,0.20)'; g.fillRect(0, v + 2, 512, 3); }
      g.lineCap = 'round'; for (let i = 0; i < 4; i++) { g.strokeStyle = ['#0d0d0e', '#3a1512', '#131a22', '#26231d'][i]; g.lineWidth = 5; g.beginPath(); g.moveTo(r() * 512, 0); g.quadraticCurveTo(r() * 512, 260, r() * 512, 512); g.stroke(); }
      g.fillStyle = '#77715f'; g.fillRect(0, 0, 512, 11); g.fillRect(0, 501, 512, 11); g.fillRect(0, 0, 9, 512); g.fillRect(503, 0, 9, 512); g.fillStyle = '#4b4436'; for (let i = 0; i < 26; i++) { const e = Math.floor(r() * 4), u = r() * 512, d = 8 + r() * 26; ragged(g, e === 0 ? 0 : e === 1 ? 512 : u, e === 2 ? 0 : e === 3 ? 512 : u, d * 1.4, d, 8, r); }
    });
    // (cracks, forking)
    const fork = (r, x, y, a, L, w, c) => { let px = x, py = y, t = a; const n = Math.max(2, Math.floor(L / 20)); for (let i = 0; i < n; i++) { t += (r() - 0.5) * 1.0; const nx = px + Math.cos(t) * 20, ny = py + Math.sin(t) * 20, k = w * (1 - i / n * 0.8); g.lineCap = 'round'; g.strokeStyle = c[1]; g.lineWidth = k + 3; g.beginPath(); g.moveTo(px + 1.5, py + 1.5); g.lineTo(nx + 1.5, ny + 1.5); g.stroke(); g.strokeStyle = c[0]; g.lineWidth = k; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke(); if (r() < 0.24 && L > 70) fork(r, nx, ny, t + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.7), L * 0.5 * (1 - i / n) + 20, k * 0.75, c); px = nx; py = ny; } };
    cell(2, (r) => { for (const [x, y, a, L] of [[150, 20, 1.3, 560], [330, 250, 0.3, 220], [200, 300, 2.5, 260]]) fork(r, x, y, a, L, 6, ['rgba(14,11,8,0.92)', 'rgba(150,140,118,0.28)']); });
    // (glass struck but not yet fallen: spokes, rings, the hole)
    cell(3, (r) => { const n = 17, A = []; g.lineCap = 'butt'; for (let i = 0; i < n; i++) A.push(i / n * 6.283 + (r() - 0.5) * 0.25); for (const a of A) { g.strokeStyle = `rgba(214,226,222,${0.45 + r() * 0.4})`; g.lineWidth = 1.5 + r() * 2; g.beginPath(); g.moveTo(256, 256); const L = 120 + r() * 130; g.lineTo(256 + Math.cos(a + 0.05) * L * 0.5, 256 + Math.sin(a + 0.05) * L * 0.5); g.lineTo(256 + Math.cos(a) * L, 256 + Math.sin(a) * L); g.stroke(); } for (const R of [34, 62, 104, 160]) for (let i = 0; i < n; i++) { if (r() < 0.25 + R / 420) continue; const a = A[i], b = A[(i + 1) % n], q = R * (0.9 + r() * 0.2), p = R * (0.9 + r() * 0.2); g.strokeStyle = 'rgba(206,220,216,0.55)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(256 + Math.cos(a) * q, 256 + Math.sin(a) * q); g.lineTo(256 + Math.cos(b) * p, 256 + Math.sin(b) * p); g.stroke(); } fade(256, 256, 60, '220,230,226', 0.35); g.fillStyle = 'rgba(8,8,9,0.95)'; ragged(g, 256, 256, 24, 20, 9, r); });
    // (water come down from an edge)
    cell(4, (r) => { for (let i = 0; i < 46; i++) { const x = 30 + r() * 440, m = 1 - Math.abs(x - 256) / 300, L = (120 + r() * 380) * m + 30, w = 3 + r() * r() * 34, a = 0.10 + r() * 0.26, q = g.createLinearGradient(0, 0, 0, L), c = r() < 0.3 ? '78,40,16' : '30,25,17'; q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(0.7, `rgba(${c},${a * 0.8})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x, 0, w, L); } });
    // (damp that came through and dried, over and over)
    cell(5, (r) => { for (let k = 0; k < 4; k++) { const cx = 190 + r() * 130, cy = 190 + r() * 130, R = 90 + r() * 120, a = []; for (let i = 0; i < 13; i++) a.push(0.78 + r() * 0.34); const path = () => { g.beginPath(); for (let i = 0; i <= 78; i++) { const u = (i % 78) / 6, f = Math.floor(u), t = u - f, e = t * t * (3 - 2 * t), q = R * (a[f % 13] * (1 - e) + a[(f + 1) % 13] * e), w = i / 78 * 6.2832; g.lineTo(cx + Math.cos(w) * q, cy + Math.sin(w) * q); } g.closePath(); }; g.fillStyle = 'rgba(70,48,22,0.20)'; path(); g.fill(); g.strokeStyle = 'rgba(52,32,13,0.50)'; g.lineWidth = 7; path(); g.stroke(); g.strokeStyle = 'rgba(52,32,13,0.28)'; g.lineWidth = 18; path(); g.stroke(); } });
    // (the facing fallen off: brick and mortar under it, the plaster's pale broken rim)
    cell(6, (r) => {
      const P0 = []; for (let i = 0; i < 30; i++) { const t = i / 30 * 6.2832, q = 0.62 + r() * 0.34; P0.push([256 + Math.cos(t) * 236 * q, 256 + Math.sin(t) * 226 * q]); } const path = (k) => { g.beginPath(); P0.forEach(([x, y]) => g.lineTo(256 + (x - 256) * k, 256 + (y - 256) * k)); g.closePath(); };
      g.fillStyle = 'rgba(112,104,88,0.95)'; path(1); g.fill(); g.fillStyle = '#3a352c'; path(0.94); g.fill(); g.save(); path(0.9); g.clip(); g.fillStyle = '#2b2721'; g.fillRect(0, 0, 512, 512);
      for (let j = 0; j < 12; j++) for (let i = -1; i < 6; i++) { const x = i * 104 + (j % 2) * 52, y = j * 43 + 3, c = r(); g.fillStyle = `rgb(${Math.round(62 + c * 30)},${Math.round(41 + c * 17)},${Math.round(31 + c * 11)})`; if (r() < 0.93) g.fillRect(x + 3, y, 97, 36); g.fillStyle = 'rgba(12,9,7,0.5)'; g.fillRect(x + 3, y + 29, 97, 7); }
      for (let i = 0; i < 16; i++) fade(r() * 512, r() * 512, 40 + r() * 90, '14,12,9', 0.5); g.restore();
    });
    // (plaster dust and crumbs under what came down)
    cell(7, (r) => { for (let i = 0; i < 30; i++) { const a = r() * 6.28, d = r() * 140; fade(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 50 + r() * 70, '112,105,90', 0.22); } for (let i = 0; i < 420; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 235, s = 2 + r() * r() * 15 * (1 - d / 300), c = 70 + r() * 70; g.fillStyle = 'rgba(8,7,5,0.55)'; ragged(g, 258 + Math.cos(a) * d, 259 + Math.sin(a) * d, s, s * 0.8, 6, r); g.fillStyle = `rgb(${c | 0},${(c * 0.95) | 0},${(c * 0.82) | 0})`; ragged(g, 256 + Math.cos(a) * d, 256 + Math.sin(a) * d, s, s * 0.8, 6, r); } });
    // (a window on the floor)
    cell(8, (r) => { for (let i = 0; i < 230; i++) { const x = 256 + (r() + r() - 1) * 240, y = 256 + (r() + r() - 1) * 240, s = 3 + r() * r() * 42, a = r() * 6.28, P3 = [0, 2.1 + r(), 4.0 + r()].map((t) => [x + Math.cos(a + t) * s * (0.5 + r() * 0.6), y + Math.sin(a + t) * s * (0.5 + r() * 0.6)]), tri = () => { g.beginPath(); P3.forEach(([u, v]) => g.lineTo(u, v)); g.closePath(); }; g.fillStyle = `rgba(${150 + r() * 50 | 0},${172 + r() * 50 | 0},${164 + r() * 50 | 0},${0.22 + r() * 0.40})`; tri(); g.fill(); g.strokeStyle = 'rgba(224,238,232,0.62)'; g.lineWidth = 1.3; tri(); g.stroke(); } });
    cell(9, (r) => { for (let i = 0; i < 1500; i++) { const a = r() * 6.28, d = Math.pow(r(), 0.7) * 240, s = 3 + r() * 9 * (1 - d / 300), c = r(); g.fillStyle = `rgba(${34 + c * 34 | 0},${48 + c * 40 | 0},${18 + c * 16 | 0},${0.55 + r() * 0.4})`; g.beginPath(); g.arc(256 + Math.cos(a) * d * (0.72 + 0.2 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 7)), 256 + Math.sin(a) * d * (0.72 + 0.2 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 7)), s, 0, 7); g.fill(); } });
    const leaf = (x, y, a, L, w, c) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.45, -w, L, 0); g.quadraticCurveTo(L * 0.45, w, 0, 0); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.9, 0); g.stroke(); g.restore(); };
    cell(10, (r) => { for (let i = 0; i < 130; i++) { const c = r(); leaf(256 + (r() + r() - 1) * 215, 256 + (r() + r() - 1) * 215, r() * 6.28, 24 + r() * 30, 7 + r() * 8, `rgb(${62 + c * 56 | 0},${44 + c * 36 | 0},${20 + c * 16 | 0})`); } });
    // (paper: leaflets and bills gone soft with damp, trodden on)
    cell(11, (r) => { for (let i = 0; i < 15; i++) { g.save(); g.translate(80 + r() * 350, 80 + r() * 350); g.rotate(r() * 6.28); const w = 46 + r() * 50, h = 62 + r() * 50, c = 120 + r() * 50 | 0; g.fillStyle = 'rgba(8,7,5,0.45)'; g.fillRect(-w / 2 + 3, -h / 2 + 4, w, h); g.fillStyle = `rgb(${c},${c * 0.95 | 0},${c * 0.80 | 0})`; g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2 - w * 0.2 * r(), -h / 2); g.lineTo(w / 2, -h / 2 + h * 0.25 * r()); g.lineTo(w / 2, h / 2); g.lineTo(-w / 2 + w * 0.3 * r(), h / 2); g.lineTo(-w / 2, h / 2 - h * 0.2 * r()); g.closePath(); g.fill(); g.fillStyle = 'rgba(40,34,26,0.45)'; for (let k = 0; k < 6; k++) if (r() < 0.8) g.fillRect(-w * 0.36, -h * 0.34 + k * h * 0.12, w * (0.3 + r() * 0.4), 3); fade(r() * 20 - 10, r() * 20 - 10, 40, '60,42,20', 0.35); g.restore(); } });
    // (cut out: a tuft, a strand that hangs, a patch that climbs)
    cell(12, (r) => { for (let i = 0; i < 64; i++) { const x = 256 + (r() + r() - 1) * 120, L = 190 + r() * 290, b = (r() - 0.5) * 300 + (x - 256) * 0.9, w = 5 + r() * 7, c = r(), dry = r() < 0.45; g.fillStyle = dry ? `rgb(${86 + c * 36 | 0},${74 + c * 28 | 0},${44 + c * 16 | 0})` : `rgb(${50 + c * 36 | 0},${74 + c * 42 | 0},${30 + c * 16 | 0})`; g.beginPath(); g.moveTo(x - w, 512); g.quadraticCurveTo(x - w * 0.6 + b * 0.15, 512 - L * 0.6, x + b * 0.6, 512 - L); g.quadraticCurveTo(x + w * 0.6 + b * 0.15, 512 - L * 0.55, x + w, 512); g.closePath(); g.fill(); } });
    const green = (r) => { const c = r(); return r() < 0.22 ? `rgb(${92 + c * 40 | 0},${74 + c * 26 | 0},${34 + c * 12 | 0})` : `rgb(${40 + c * 32 | 0},${62 + c * 40 | 0},${28 + c * 18 | 0})`; };
    cell(13, (r) => { for (let k = 0; k < 5; k++) { let x = 120 + k * 66 + r() * 20, y = 0, t = 1.57; const L = 260 + r() * 240; g.lineCap = 'round'; while (y < L) { const nx = x + Math.cos(t) * 20, ny = y + Math.sin(t) * 20; g.strokeStyle = '#3a2f1d'; g.lineWidth = 6 - 3.4 * y / L; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; t = 1.57 + (r() - 0.5) * 0.7; for (const s of [-1, 1]) if (r() < 0.85) leaf(x, y, 1.57 + s * (0.5 + r() * 0.8), 30 + r() * 26, 12 + r() * 8, green(r)); } } });
    cell(14, (r) => { const grow = (x, y, t, L, d) => { const n = Math.floor(L / 22); for (let i = 0; i < n; i++) { t += (r() - 0.5) * 0.5; t += (-1.57 - t) * 0.06; const nx = x + Math.cos(t) * 22, ny = y + Math.sin(t) * 22; g.strokeStyle = '#33291a'; g.lineWidth = Math.max(2, (7 - d * 2) * (1 - i / n)); g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; for (let q = 0; q < 2; q++) leaf(x + (r() - 0.5) * 16, y + (r() - 0.5) * 16, r() * 6.28, 24 + r() * 20, 12 + r() * 7, green(r)); if (d < 2 && r() < 0.22) grow(x, y, t + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), L * 0.55, d + 1); } }; for (let k = 0; k < 6; k++) grow(90 + k * 66, 512, -1.57 + (r() - 0.5) * 0.7, 260 + r() * 220, 0); });
    // (sprayed on by someone who got in, and run)
    cell(15, (r) => { G.Odd.text(g, 'nobody', 256, 226, 150, { n: 4, col: 'rgba(30,44,60,0.80)', w: 0.16, max: 440 }); G.Odd.mark(g, 'ring', 256, 400, 120, 'rgba(30,44,60,0.72)'); for (let i = 0; i < 16; i++) { const x = 70 + r() * 372, y = 210 + r() * 80, L = 30 + r() * 130, q = g.createLinearGradient(0, y, 0, y + L); q.addColorStop(0, 'rgba(30,44,60,0.6)'); q.addColorStop(1, 'rgba(30,44,60,0)'); g.fillStyle = q; g.fillRect(x, y, 3 + r() * 3, L); } });
  });
  // (the sheet and where each mark is on it: another ruined place lays the same ones, field_neon.js)
  let marks = null; ML.marks = () => marks || (marks = { map: decTex(), uv: DUV, DEC });
  const DUV = (k) => { const u = (k % 4) / 4, v = 1 - ((k >> 2) + 1) / 4, e = 0.0025; return [[u + e, v + e], [u + 0.25 - e, v + e], [u + 0.25 - e, v + 0.25 - e], [u + e, v + 0.25 - e]]; };
  // glass nobody has washed: a film of dust, thick in the corners of things, rain down it, a sleeve's wipe (its alpha is how much one cannot see through)
  const filthTex = () => canvasTex(512, 512, (g) => { const r = prand(2203); g.clearRect(0, 0, 512, 512); g.fillStyle = 'rgba(150,148,136,0.30)'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 46; i++) { const x = r() * 512, y = r() * 512, R = 40 + r() * 120, a = r() * 0.16; for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { if (x + dx + R < 0 || x + dx - R > 512 || y + dy + R < 0 || y + dy - R > 512) continue; const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R); q.addColorStop(0, `rgba(${i % 3 ? '168,164,148' : '92,88,74'},${a})`); q.addColorStop(1, 'rgba(112,110,96,0)'); g.fillStyle = q; g.fillRect(x + dx - R, y + dy - R, R * 2, R * 2); } } for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '150,146,126' : '42,40,31'},${0.06 + r() * 0.16})`; g.fillRect(r() * 512, 0, 1 + r() * 4, 512); } });
  // moonlight: on the left how a shaft of it is soft at both edges and thins out downward, on the right what falls on the floor through the bars of a roof
  const beamTex = () => canvasTex(512, 512, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); for (let x = 0; x < 254; x++) { const u = Math.abs(x / 253 - 0.5) * 2, k = Math.pow(1 - u * u, 2) * (0.80 + 0.2 * Math.sin(x * 0.19) * Math.sin(x * 0.07 + 1)), c = Math.round(255 * k), q = g.createLinearGradient(0, 0, 0, 512); q.addColorStop(0, `rgb(${c},${c},${c})`); q.addColorStop(0.5, `rgb(${c * 0.7 | 0},${c * 0.7 | 0},${c * 0.7 | 0})`); q.addColorStop(0.94, `rgb(${c * 0.34 | 0},${c * 0.34 | 0},${c * 0.34 | 0})`); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(x, 0, 1, 512); } const r = prand(77); for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) { const k = r(); if (k < 0.18) continue; const x = 282 + i * 72, y = 44 + j * 88, c = Math.round(120 + k * 110); for (let e = 0; e < 8; e++) { g.globalAlpha = 0.16 + e * 0.04; g.fillStyle = `rgb(${c},${c},${c})`; g.fillRect(x - 9 + e * 2, y - 9 + e * 2, 76 - e * 4, 92 - e * 4); } } g.globalAlpha = 1; });
  const signTex = () => canvasTex(2048, 1280, (g) => {
    SIGN.forEach((s, i) => {
      const x = (i % 4) * 512, y = Math.floor(i / 4) * 256, way = i === 16, r = prand(401 + i * 13); g.save(); g.beginPath(); g.rect(x, y, 512, 256); g.clip(); g.fillStyle = s[2]; g.fillRect(x, y, 512, 256);
      g.fillStyle = g.strokeStyle = s[3]; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.save(); g.translate(x + 92, y + 124); g.scale(1.45, 1.45); FIG[s[4]](g); g.restore();
      G.Odd.text(g, s[1], x + 332, y + 112, 96, { n: 3 + i % 2, col: s[3], w: 0.15, max: 300 }); G.Odd.text(g, s[1] + 'b', x + 332, y + 206, 26, { n: 8 + i % 3, col: s[3], max: 300 });
      aged(g, x, y, 512, 256, r, way ? 0.35 : 1); if (!way) { g.fillStyle = 'rgba(14,12,10,0.94)'; for (let k = 0; k < 3; k++) if (r() < 0.6) ragged(g, x + (r() < 0.5 ? 0 : 512) + (r() - 0.5) * 90, y + r() * 256, 26 + r() * 52, 18 + r() * 44, 8, r); } g.restore();
    });
  });
  // the big sheets on the walls and the hanging cloths, four across and two down: a big figure, a line of the odd script
  const POST = [['star', '#d2202e', '#ffffff'], ['drop', '#f2efe6', '#1b2f5c'], ['ring', '#ffd230', '#c21c2c'], ['flower', '#f6c8d4', '#a5304e'], ['sun', '#28a0d8', '#ffffff'], ['leaf', '#c8641c', '#fff0d0'], ['snow', '#dfeaf4', '#24507c'], ['cup', '#16513e', '#ffe9b0']];
  const petals = (g, x, y, n, R, a, b) => { for (let k = 0; k < n; k++) { g.save(); g.translate(x, y); g.rotate(k * Math.PI * 2 / n); g.beginPath(); g.ellipse(0, -R, a, b, 0, 0, 7); g.fill(); g.restore(); } };
  const EMB = {
    flower(g, x, y) { petals(g, x, y, 5, 92, 50, 78); }, sun(g, x, y) { g.beginPath(); g.arc(x, y, 84, 0, 7); g.fill(); petals(g, x, y, 12, 138, 10, 30); }, snow(g, x, y) { g.lineWidth = 16; for (let k = 0; k < 6; k++) { g.save(); g.translate(x, y); g.rotate(k * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -160); g.moveTo(-38, -140); g.lineTo(0, -100); g.lineTo(38, -140); g.stroke(); g.restore(); } },
    leaf(g, x, y) { g.save(); g.translate(x, y); g.rotate(0.6); g.beginPath(); g.moveTo(0, -165); g.quadraticCurveTo(120, -30, 0, 130); g.quadraticCurveTo(-120, -30, 0, -165); g.fill(); g.fillRect(-7, 110, 14, 70); g.restore(); },
  };
  const postTex = () => canvasTex(2048, 1536, (g) => {
    POST.forEach((s, i) => {
      const x = (i % 4) * 512, y = Math.floor(i / 4) * 768, r = prand(91 + i * 7); g.save(); g.beginPath(); g.rect(x, y, 512, 768); g.clip(); g.fillStyle = s[1]; g.fillRect(x, y, 512, 768); g.fillStyle = s[2];
      g.globalAlpha = 0.16; for (let k = 0; k < 9; k++) { g.beginPath(); const a = 40 + r() * 150; if (i % 2) g.rect(x + r() * 512 - a / 2, y + r() * 768 - a / 2, a, a); else g.arc(x + r() * 512, y + r() * 768, a, 0, 7); g.fill(); } g.globalAlpha = 1;
      g.strokeStyle = s[2]; g.lineCap = 'round'; if (EMB[s[0]]) EMB[s[0]](g, x + 256, y + 270); else G.Odd.mark(g, s[0], x + 256, y + 270, 330, s[2]); G.Odd.text(g, 'sheet' + i, x + 256, y + 502, 66, { n: 4 + i % 3, col: s[2], w: 0.15, max: 400 });
      g.fillRect(x + 56, y + 560, 400, 12); g.globalAlpha = 0.8; for (let k = 0; k < 3; k++) g.fillRect(x + 56 + (k === 2 ? 60 : 0), y + 606 + k * 38, k === 2 ? 280 : 400, 12); g.globalAlpha = 1; aged(g, x, y, 512, 768, r, 1.25);
      // (what is torn out of it: two or three bites at its edges, a corner)
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; for (let k = 0; k < 2 + i % 3; k++) { const e = r() < 0.5; ragged(g, x + (e ? (r() < 0.5 ? 0 : 512) : r() * 512), y + (e ? r() * 768 : r() < 0.3 ? 0 : 768), 40 + r() * 95, 40 + r() * 120, 15, r); } if (i % 2) { const q = i % 4 === 1 ? 0 : 512; g.beginPath(); g.moveTo(x + q, y + 768); for (let k = 0; k <= 8; k++) g.lineTo(x + Math.abs(q - 300 * (1 - k / 8)) + (r() - 0.5) * 26, y + 768 - 260 * k / 8 + (r() - 0.5) * 26); g.closePath(); g.fill(); } g.globalCompositeOperation = 'source-over'; g.restore();
    });
  });
  // what stands on the shelves, seen from the front: eight rows (books, cartons, bottles, folded cloth, shoes, toys, tins, crockery), each four boards of it
  const goodsTex = () => canvasTex(2048, 2048, (g) => {
    const r = prand(4711), pick = (a) => a[Math.floor(r() * a.length)], C = ['#b23a3a', '#2f5f9e', '#e0b23c', '#3c7a56', '#e9e4d8', '#7a4a86', '#d9782e', '#29303c', '#8fb6c8', '#c98a9c'];
    for (let row = 0; row < 8; row++) {
      const y0 = row * 256; g.fillStyle = '#17181b'; g.fillRect(0, y0, 2048, 256); const q = g.createLinearGradient(0, y0, 0, y0 + 256); q.addColorStop(0, 'rgba(0,0,0,0.6)'); q.addColorStop(0.4, 'rgba(60,58,54,0.5)'); q.addColorStop(1, 'rgba(90,86,80,0.6)'); g.fillStyle = q; g.fillRect(0, y0, 2048, 256);
      const b = y0 + 250; let x = 6;
      while (x < 2036) {
        let w = 40, h = 180; g.fillStyle = pick(C); const c = g.fillStyle;
        if (row === 0) { w = 14 + r() * 26; h = 150 + r() * 80; g.fillRect(x, b - h, w, h); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x + w * 0.25, b - h * 0.8, w * 0.5, h * 0.3); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + w - 2, b - h, 2, h); }
        else if (row === 1) { w = 70 + r() * 90; h = 120 + r() * 100; g.fillRect(x, b - h, w, h); g.fillStyle = pick(['#ffffff', '#f3e6b8', '#20242c']); g.fillRect(x + w * 0.12, b - h * 0.85, w * 0.76, h * 0.42); g.fillStyle = pick(C); g.beginPath(); g.arc(x + w / 2, b - h * 0.64, h * 0.15, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x + w - 3, b - h, 3, h); }
        else if (row === 2) { w = 34; h = 130 + (Math.floor(x / 210) % 3) * 30; g.fillStyle = C[(Math.floor(x / 210) * 3) % 10]; g.beginPath(); g.moveTo(x + 2, b); g.lineTo(x + 2, b - h * 0.62); g.quadraticCurveTo(x + 11, b - h * 0.72, x + 12, b - h * 0.95); g.lineTo(x + 22, b - h * 0.95); g.quadraticCurveTo(x + 23, b - h * 0.72, x + 32, b - h * 0.62); g.lineTo(x + 32, b); g.fill(); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(x + 2, b - h * 0.5, 30, h * 0.28); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(x + 6, b - h * 0.6, 4, h * 0.6); g.fillStyle = '#e8e8ea'; g.fillRect(x + 11, b - h, 12, h * 0.07); }
        else if (row === 3) { w = 150; const n = 3 + Math.floor(r() * 6); for (let k = 0; k < n; k++) { g.fillStyle = k % 3 ? c : pick(C); g.beginPath(); g.roundRect(x, b - (k + 1) * 24, w - 4 - r() * 6, 22, 8); g.fill(); g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x + 4, b - (k + 1) * 24 + 17, w - 14, 4); } }
        else if (row === 4) { w = 118; for (const d of [0, 52]) { g.fillStyle = c; g.beginPath(); g.moveTo(x + d * 0.3, b - 8); g.lineTo(x + d * 0.3, b - 62); g.lineTo(x + 34 + d * 0.3, b - 66); g.quadraticCurveTo(x + 50 + d * 0.3, b - 34, x + 88 + d * 0.3, b - 30); g.lineTo(x + 94 + d * 0.3, b - 8); g.fill(); g.fillStyle = '#e6e2d8'; g.fillRect(x + d * 0.3, b - 10, 94, 8); } }
        else if (row === 5) { w = 100 + r() * 30; const k = Math.floor(r() * 3); if (k === 0) { g.beginPath(); g.arc(x + 46, b - 50, 46, 0, 7); g.fill(); g.beginPath(); g.arc(x + 46, b - 120, 34, 0, 7); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.arc(x + 46 + s * 27, b - 148, 13, 0, 7); g.fill(); } g.fillStyle = '#15120f'; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + 46 + s * 12, b - 124, 4, 0, 7); g.fill(); } } else if (k === 1) { g.fillRect(x, b - 74, 92, 50); g.fillRect(x + 46, b - 108, 36, 36); g.fillStyle = '#17181b'; for (const s of [20, 72]) { g.beginPath(); g.arc(x + s, b - 18, 18, 0, 7); g.fill(); } } else { for (let j = 0; j < 4; j++) { g.fillStyle = pick(C); g.fillRect(x + (j % 2) * 44, b - 44 - Math.floor(j / 2) * 44, 42, 42); } } }
        else if (row === 6) { w = 62; g.fillRect(x, b - 84, 58, 84); g.fillStyle = '#ece6d6'; g.fillRect(x, b - 62, 58, 38); g.fillStyle = '#b9bcc0'; g.fillRect(x, b - 90, 58, 7); g.fillRect(x, b - 4, 58, 4); if (r() < 0.6) { g.fillStyle = c; g.fillRect(x, b - 180, 58, 84); g.fillStyle = '#ece6d6'; g.fillRect(x, b - 158, 58, 38); g.fillStyle = '#b9bcc0'; g.fillRect(x, b - 186, 58, 7); } }
        else { w = 110; g.fillStyle = pick(['#ece8df', '#b8c8d2', '#d8b89c', '#4a6070']); if (r() < 0.5) { for (let j = 0; j < 6; j++) g.fillRect(x + 6 + j, b - 12 - j * 13, 92 - j * 2, 9); } else { g.beginPath(); g.arc(x + 48, b - 60, 46, 0, Math.PI); g.fill(); g.fillRect(x + 30, b - 16, 36, 16); } }
        x += w + 4 + r() * 8;
      }
      for (let q = 0; q < 4; q++) aged(g, q * 512, y0, 512, 256, r, 1.3); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, y0, 2048, 14);
    }
  });
  // the night over the glass roof
  const skyTex = () => canvasTex(512, 512, (g) => { const r = prand(31), q = g.createLinearGradient(0, 0, 512, 512); q.addColorStop(0, '#16233c'); q.addColorStop(0.5, '#22345a'); q.addColorStop(1, '#17243e'); g.fillStyle = q; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 12; i++) { const x = r() * 512, y = r() * 512, R = 60 + r() * 110, c = g.createRadialGradient(x, y, 0, x, y, R); c.addColorStop(0, 'rgba(120,146,196,0.26)'); c.addColorStop(1, 'rgba(70,92,140,0)'); g.fillStyle = c; g.fillRect(0, 0, 512, 512); } for (let i = 0; i < 110; i++) { g.fillStyle = `rgba(220,230,255,${0.2 + r() * 0.7})`; const s = r() < 0.1 ? 2 : 1.1; g.fillRect(r() * 512, r() * 512, s, s); } });
  // the plan of the place on its boards: the shops as blocks, the wells, the ways up, where you are
  const planTex = () => canvasTex(512, 640, (g) => {
    const r = prand(77); g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, 512, 640); g.fillStyle = '#1c4a8a'; g.fillRect(0, 0, 512, 92); G.Odd.mark(g, 'ring', 50, 46, 56, '#ffffff'); G.Odd.text(g, 'plan', 186, 46, 44, { n: 5, col: '#ffffff', w: 0.15 }); G.Odd.text(g, 'plan2', 410, 48, 20, { n: 8, col: '#ffffff' });
    const C = ['#e8a0a0', '#a0c0e8', '#e8d48c', '#a8d0a8', '#d4b0e0', '#f0bc90', '#b8c4cc'];
    [[1, 112], [2, 286], [3, 460]].forEach(([n, y]) => { g.fillStyle = '#dedad0'; g.fillRect(84, y, 400, 156); g.fillStyle = '#1c4a8a'; for (let k = 0; k < n; k++) { g.beginPath(); g.arc(44, y + 78 + (k - (n - 1) / 2) * 30, 9, 0, 7); g.fill(); } for (const yy of [y + 6, y + 118]) { let x = 90; while (x < 470) { const w = Math.min(476 - x, 32 + r() * 44); g.fillStyle = C[Math.floor(r() * 7)]; g.fillRect(x, yy, w - 4, 32); x += w; } } let x = 150; while (x < 400) { const w = 34 + r() * 40; g.fillStyle = C[Math.floor(r() * 7)]; g.fillRect(x, y + 60, w - 4, 36); x += w; } g.fillStyle = '#556070'; for (const xx of [122, 430]) { g.fillRect(xx, y + 62, 16, 32); } });
    g.fillStyle = '#d2202e'; g.beginPath(); g.arc(286, 210, 10, 0, 7); g.fill(); aged(g, 0, 0, 512, 640, r, 1.3); g.fillStyle = 'rgba(20,18,15,0.9)'; ragged(g, 470, 610, 120, 90, 13, r);
  });
  const SIGN_UV = (i) => { const u = (i % 4) / 4, v = 1 - (Math.floor(i / 4) + 1) / 5, e = 0.001; return [[u + e, v + e], [u + 0.25 - e, v + e], [u + 0.25 - e, v + 0.2 - e], [u + e, v + 0.2 - e]]; };
  const POST_UV = (i) => { const u = (i % 4) / 4, v = 1 - (Math.floor(i / 4) + 1) / 2, e = 0.001; return [[u + e, v + e], [u + 0.25 - e, v + e], [u + 0.25 - e, v + 0.5 - e], [u + e, v + 0.5 - e]]; };

  // ---------------------------------------------------------------- the light and the dirt of a place. Each place has a map of its lamps (four cells a metre, a sheet
  // for each ceiling: red a lamp that burns, blue one that falters, green walls, alpha where the night sky is over the floor). Everything that stands in
  // the place reads it: it is light round a lamp, blue and faint under the broken roof, dark between - while what moves keeps the world's own even
  // light, and stands out against it. Over that lies what the years have left, worked out from where in the world a thing is, so it never repeats with
  // a tile: water run down the walls, paint come away, rust, dust on all that faces up; on the floor puddles, moss under the open roof, slabs cracked and
  // slabs gone. (No light and no pass of its own: some looks into one small picture)
  // TUNE: [the dark, a lamp's strength, the sky's, how much the floor mirrors a lamp]
  const TUNE = (ML.TUNE = [0.62, 74, 0.52, 2.6]);
  const MQ = 4, LU = { mlT: { value: null }, mlH: { value: null }, mlS: { value: null }, mlO: { value: 1 }, mlX: { value: 1 }, mlU: { value: new THREE.Vector4(...TUNE) }, mlB: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, mlC: { value: 0 } }; let lit4 = null, fed = -1;
  // how bright a faltering lamp is at a time: a slow swell, and every few seconds a dip that comes and goes within a second
  const falter = (t) => { const s = (t / 6.7) % 1, d = s < 0.16 ? Math.sin(s / 0.16 * Math.PI) : 0; return Math.max(0.08, 0.74 + 0.16 * Math.sin(t * 0.83) + 0.08 * Math.sin(t * 2.1 + 1) - 0.72 * d * d); };
  // what stands on a floor is held to it by a soft dark under it (the light's own shadow is hardly seen in here): the nearest ten
  function underFeet() {
    const f = G.renderer && G.renderer.info ? G.renderer.info.render.frame : 0; if (f === fed) return; fed = f; const c = G.camera && G.camera.position, L = [], GM = G.game; if (!c) return;
    const x = falter((GM && GM.time) || 0), M = G.Tex.materials('mall'); LU.mlX.value = x; LU.mlU.value.set(...TUNE); if (M.mlFlick) for (const m of [M.mlFlick, M.vc.mlFlick]) m.color.setScalar(x * LU.mlO.value);
    const put = (p, r) => { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < 34) L.push([d, p.x, p.y, p.z, r]); };
    for (const e of (G.enemies && G.enemies.list) || []) if (e.alive && e.state !== 'spawn' && !e.boss && !e.custom && e.def && e.pos) put(e.pos, (e.radius || 0.5) * 1.5 + 0.22);
    for (const a of (G.combat && G.combat.allies) || []) if (a.up && a.pos && !a.dead) put(a.pos, 0.85);
    L.sort((a, b) => a[0] - b[0]); const n = Math.min(10, L.length); for (let i = 0; i < n; i++) LU.mlB.value[i].set(L[i][1], L[i][2], L[i][3], L[i][4]); LU.mlC.value = n;
  }
  const lampsOf = (w) => w._mlLamps || (Object.defineProperty(w, '_mlLamps', { value: [], enumerable: false }), w._mlLamps);
  // hs: the ceilings' heights from the lowest, both: a floor sees every ceiling over it, else the next one only. wallAt(layer, x, z); skyAt: the open roof over it
  function lampMap(w, W, D, hs, both, wallAt, skyAt) {
    const X = W * MQ, DZ = D + 8, Y = DZ * MQ * hs.length, d = new Uint8Array(X * Y * 4), put = (L, x0, z0, x1, z1, k, c) => { for (let z = Math.max(0, Math.round(z0 * MQ)); z < Math.min(D * MQ, Math.round(z1 * MQ)); z++) for (let x = Math.max(0, Math.round(x0 * MQ)); x < Math.min(X, Math.round(x1 * MQ)); x++) d[((L * DZ * MQ + z) * X + x) * 4 + c] = k; };
    for (const q of lampsOf(w)) { let L = 0; hs.forEach((h, i) => { if (Math.abs(h - q[2]) < Math.abs(hs[L] - q[2])) L = i; }); put(L, q[0] - Math.max(0.25, q[3]), q[1] - Math.max(0.125, q[4]), q[0] + Math.max(0.25, q[3]), q[1] + Math.max(0.125, q[4]), Math.round(255 * q[5]), q[6] ? 2 : 0); }
    for (let L = 0; L < hs.length; L++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const a = wallAt(L, x, z), s = skyAt && skyAt(L, x, z); if (a || s) for (let j = 0; j < MQ; j++) for (let i = 0; i < MQ; i++) { const o = (((L * DZ + z) * MQ + j) * X + x * MQ + i) * 4; if (a) d[o + 1] = 255; if (s) d[o + 3] = 255; } }
    Object.defineProperty(w, '_mlMap', { value: { d, X, Y, h: [hs[0], hs[1] ?? 99, hs[2] ?? 99, both ? 1 : 0], s: [1 / W, 1 / (DZ * hs.length), DZ, 0] }, enumerable: false, configurable: true });
  }
  function useMap(w) {
    const m = w && w._mlMap, v4 = (a) => new THREE.Vector4(a[0], a[1], a[2], a[3]); if (lit4 === (m || 0)) return; lit4 = m || 0; const old = LU.mlT.value; if (old && old.dispose) old.dispose();
    const t = new THREE.DataTexture(m ? m.d : new Uint8Array(4), m ? m.X : 1, m ? m.Y : 1, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    LU.mlT.value = t; LU.mlH.value = v4(m ? m.h : [99, 99, 99, 0]); LU.mlS.value = v4(m ? m.s : [1, 1, 1, 0]);
  }
  // what every one of these surfaces has: where it is, which way it looks (an instance's own place counted), a cheap noise, the lamps about it
  const VERT = (s) => s.replace('#include <common>', '#include <common>\nvarying vec3 vMlP, vMlN;').replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 q = vec4(transformed, 1.); vec3 n = objectNormal;
  #ifdef USE_INSTANCING
    q = instanceMatrix * q; n = mat3(instanceMatrix) * n;
  #endif
    vMlP = (modelMatrix * q).xyz; vMlN = normalize(mat3(modelMatrix) * n); }`);
  const HEAD = `#include <common>
varying vec3 vMlP, vMlN; uniform sampler2D mlT; uniform vec4 mlH, mlS, mlU, mlB[10]; uniform float mlO, mlX; uniform int mlC;
float mlN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 h = fract(sin(mod(vec4(dot(i, vec2(12.99, 78.23)), dot(i + vec2(1., 0.), vec2(12.99, 78.23)), dot(i + vec2(0., 1.), vec2(12.99, 78.23)), dot(i + 1., vec2(12.99, 78.23))), 6.2831853)) * 4375.85); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
float mlI1(vec2 p){ return fract(sin(mod(dot(floor(p), vec2(12.99, 78.23)), 6.2831853)) * 4375.85); }
vec4 mlAt(vec2 p, float L, float lod){ if (p.x < 0. || p.y < 0. || p.x * mlS.x > 1. || p.y > mlS.z - 8.) return vec4(0., 1., 0., 0.); vec4 t = textureLod(mlT, vec2(p.x * mlS.x, (p.y + L * mlS.z) * mlS.y), lod); t.r += t.b * mlX; return t; }
vec2 mlGlow(vec3 p, vec3 n){
  int i = mlH.x > p.y - .1 ? 0 : mlH.y > p.y - .1 ? 1 : 2; vec2 s = vec2(0.), q = p.xz + n.xz * .9; float w = 1. - abs(n.y);
  for (int k = i; k < 3; k++) { float h = k == 0 ? mlH.x : k == 1 ? mlH.y : mlH.z; if (h > 90. || h < p.y - .1) { if (k == i) s.y = 1.; break; } vec4 a = mlAt(q, float(k), 3.3), b = mlAt(q, float(k), 5.); s.x += (a.r * .65 + b.r * 1.6) * mix(1., .55, w * clamp((h - p.y) * .2, 0., 1.)); s.y = max(s.y, b.a); if (mlH.w < .5) break; }
  return s; }
vec3 mlLit(vec2 g, float k){ return vec3(mlU.x * mix(.55, 1., mlO)) * k + vec3(1., .92, .78) * min(3.4, g.x * mlU.y) * mlO + vec3(.55, .74, 1.) * g.y * mlU.z; }`;
  // the make of the dirt on each kind of surface: 0 a wall, painted or panelled, 1 a ceiling, 2 metal, 3 anything else, 4 only the light
  const AGE = [`
  float mlB1 = mlN(mlQ * vec2(.31, .23) + 3.1), mlF = mlN(mlQ * 2.3 + 9.), mlV = 1. - abs(vMlN.y), mlR = smoothstep(.54, .80, mlN(vec2(mlQ.x * 3.7, mlQ.y * .26 + mlB1 * 2.))) * smoothstep(.30, .62, mlB1 + mlF * .2) * mlV;
  mlC3 *= mix(vec3(1.), vec3(.90, .86, .77), smoothstep(.42, .78, mlB1) * .6); mlC3 *= 1. - vec3(.17, .20, .26) * mlR;
  { float v = mlN(mlQ * .9 + 21.) * .52 + mlF * .24 + mlN(mlQ * 8.1) * .15 + mlN(mlQ * 21.) * .09, p = smoothstep(.700, .708, v) * step(.40, mlB1), r = smoothstep(.680, .700, v) * (1. - p) * step(.40, mlB1); mlC3 *= 1. - .22 * r; mlC3 = mix(mlC3, vec3(.260, .240, .200) * (.70 + .5 * mlN(mlQ * 9.)), p * .8); mlRo += p * .2; }
  { float f = (1. - smoothstep(.0, .55 + .9 * mlF, mod(vMlP.y + .02, 5.))) * mlV; mlC3 = mix(mlC3, mlC3 * vec3(.60, .56, .47), f * .6); }`,
  `
  float mlA = mlN(vMlP.xz * .24 + 5.) * .68 + mlN(vMlP.xz * 1.1) * .32, mlS1 = smoothstep(.62, .68, mlA); mlC3 *= .92 + .1 * mlI1(vMlP.xz / vec2(1.2, .6)); mlC3 *= mix(vec3(1.), vec3(.74, .62, .46), mlS1 * .7); mlC3 *= 1. - .26 * mlS1 * (1. - smoothstep(.68, .73, mlA)); mlC3 = mix(mlC3, vec3(.022, .024, .016), smoothstep(.84, .96, mlA + .12 * mlN(vMlP.xz * 6.)) * .5);`,
  `
  { float a = mlN(mlQ * 1.3 + 2.) * .58 + mlN(mlQ * 5.7) * .30 + mlN(mlQ * 17.) * .12, r = smoothstep(.60, .73, a); mlC3 *= .80 + .3 * mlN(mlQ * .6 + 4.); mlC3 = mix(mlC3, mix(vec3(.060, .026, .012), vec3(.150, .066, .026), mlN(mlQ * 23.)), r * .72); mlRo += r * .35; mlMe *= 1. - r * .9; }`,
  `
  mlC3 = mix(mlC3, vec3(dot(mlC3, vec3(.3, .6, .1))) * vec3(1., .95, .84), .22); mlC3 = mix(mlC3, vec3(.110, .100, .082), .08 + .30 * smoothstep(.40, .78, mlN(mlQ * 1.9 + 6.) * .65 + mlN(mlQ * 7.) * .35)); mlRo += .22;`, ''];
  const DUST = `
  { float u = smoothstep(.55, .9, vMlN.y); mlC3 = mix(mlC3, vec3(.300, .282, .245), u * (.26 + .34 * mlN(vMlP.xz * 2.7))); mlRo += u * .25; }`;
  const tick = () => { useMap(G.world); underFeet(); };
  // kind: see AGE; o.keep: the colour it must be known by is kept (a shop's rubbish may be grey, a bottle that bursts may not)
  function age(m, kind, keep) {
    m.onBeforeRender = tick; useMap(lit4 === null ? null : G.world);
    m.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, LU); sh.vertexShader = VERT(sh.vertexShader);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', HEAD).replace('#include <color_fragment>', `#include <color_fragment>
  vec3 mlC3 = diffuseColor.rgb; float mlRo = 0., mlMe = 1.; vec2 mlQ = abs(vMlN.y) > .6 ? vMlP.xz : vec2(abs(vMlN.x) > abs(vMlN.z) ? vMlP.z : vMlP.x, vMlP.y);${keep ? '' : AGE[kind]}${kind === 4 || kind === 1 || keep ? '' : DUST}
  diffuseColor.rgb = mlC3 * mlLit(mlGlow(vMlP, vMlN)${kind === 1 && !keep ? ' * vec2(.55, 1.)' : ''}, ${keep ? '1.7' : kind === 1 ? '1.35' : '1.'});`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = min(1., roughnessFactor + mlRo);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= mlMe;');
    };
    m.customProgramCacheKey = () => 'mlAge' + (keep ? 'K' : kind); return m;
  }
  // the floors. sl: how many of its slabs go to 2.4 m (they come away whole)
  function shine(m, sl, more) {
    m.onBeforeRender = tick; useMap(lit4 === null ? null : G.world);
    m.onBeforeCompile = function (sh) {
      if (more) more.call(this, sh); Object.assign(sh.uniforms, LU); sh.vertexShader = VERT(sh.vertexShader);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', HEAD)
        .replace('#include <color_fragment>', `#include <color_fragment>
  vec2 mlP = vMlP.xz, mlG = mlGlow(vMlP, vec3(0., 1., 0.)); int mlI = mlH.x > vMlP.y + 1. ? 0 : mlH.y > vMlP.y + 1. ? 1 : 2; vec3 mlC3 = diffuseColor.rgb;
  float mlW = smoothstep(.34, .74, mlN(mlP * .16) * .6 + mlN(mlP * .47 + 7.3) * .4), mlF = mlN(mlP * 3.1 + 2.), mlL = mlN(mlP * .31 + 13.) * .62 + mlN(mlP * 1.3 + 5.) * .24 + mlF * .09 + mlN(mlP * 9.) * .05;
  float mlWet = smoothstep(.86 - .17 * mlG.y, .875 - .17 * mlG.y, mlL), mlRim = smoothstep(.77 - .15 * mlG.y, .86 - .17 * mlG.y, mlL) * (1. - mlWet);
  vec2 mlJ = mlP / ${(2.4 / sl).toFixed(3)}, mlE = fract(mlJ); float mlH1 = mlI1(mlJ), mlClu = mlN(mlJ * .21 + 31.), mlGone = step(.89, mlClu + mlH1 * .16) * step(.18, mlH1), mlEd = min(min(mlE.x, 1. - mlE.x), min(mlE.y, 1. - mlE.y));
  mlC3 = mix(mlC3, vec3(.205, .186, .152), .15 + .50 * mlW * mlF + .20 * mlW);
  { float a = mlH1 * 18.8, d = abs(dot(mlE - .5 - .2 * (mlH1 - .5), vec2(cos(a), sin(a))) + .05 * (mlN(mlJ * 7.) - .5)); mlC3 *= 1. - .5 * step(.92, mlI1(mlJ + 51.)) * smoothstep(.014, .004, d); }
  mlC3 = mix(mlC3, vec3(.270, .252, .220) * (.66 + .7 * mlN(mlP * 11.) + .10 * mlN(mlP * 37.)) * (.80 + .20 * smoothstep(.0, .05, mlEd)), mlGone * .9);
  mlC3 = mix(mlC3, mix(vec3(.018, .030, .010), vec3(.045, .066, .020), mlN(mlP * 14.)), smoothstep(.74, .90, mlN(mlP * .7 + 3.) * .6 + mlF * .4 + (mlEd < .05 ? .08 : 0.)) * mlG.y * .7);
  mlC3 *= 1. - .16 * mlRim; mlC3 *= mix(1., .46, mlWet); diffuseColor.rgb = mlC3 * mlLit(mlG, 1.);
  float mlK = 1.; for (int i = 0; i < 10; i++) { if (i >= mlC) break; vec4 b = mlB[i]; float up = b.y - vMlP.y; if (up < -.3 || up > 2.2) continue; mlK *= 1. - .62 * (1. - smoothstep(.12, 1., length(mlP - b.xz) / b.w)) * (1. - smoothstep(0., 2.2, up)); }
  diffuseColor.rgb *= mlK;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(min(1., roughnessFactor + mlW * .16 + mlGone * .4), .05, mlWet);`)
        .replace('#include <normal_fragment_maps>', 'vec3 mlN0 = normal;\n  #include <normal_fragment_maps>\n  normal = normalize(mix(normal, mlN0, mlWet * .97));')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  reflectedLight.indirectSpecular *= 1. - .9 * mlWet;
  {
    vec3 nW = inverseTransformDirection(normal, viewMatrix), vW = normalize(vMlP - cameraPosition);
    if (nW.y > .8 && vW.y < -.004) {
      vec3 rW = reflect(vW, normalize(mix(vec3(0., 1., 0.), nW, .22))); rW.y = max(rW.y, .02); float fr = min(.62, .05 + .95 * pow(1. - clamp(-vW.y, 0., 1.), 4.)), sum = 0.;
      for (int i = mlI; i < 3; i++) {
        float h = i == 0 ? mlH.x : i == 1 ? mlH.y : mlH.z; if (h > 90.) break; vec2 d = rW.xz * ((h - vMlP.y) / rW.y); float r = length(d);
        if (r < 46.) { float see = 1.; for (int k = 1; k < 6; k++) see *= 1. - .85 * mlAt(mlP + d * (float(k) * .18), float(i), 1.5).g; sum += see * smoothstep(46., 20., r) * mlAt(mlP + d, float(i), roughnessFactor * 4.2 + log2(1. + r * .05)).r; }
        if (mlH.w < .5) break;
      }
      reflectedLight.directSpecular += vec3(1., .93, .80) * sum * fr * max(.0, 1.1 - roughnessFactor) * mlU.w * mlO * mlK + vec3(.045, .068, .112) * mlWet * mlG.y * (.06 + fr);
    }
  }`);
    };
    m.customProgramCacheKey = () => (more ? 'mlHall3' : 'mlShine3') + sl;
  }

  // ---------------------------------------------------------------- the materials
  const MK = ['mlTile', 'mlDark', 'mlWood', 'mlCarpet', 'mlWall', 'mlCeil', 'mlSteel', 'mlTread', 'mlPaint', 'mlPlas', 'mlGloss', 'mlLamp', 'mlSign', 'mlPost', 'mlPostLit', 'mlGoods', 'mlGlass', 'mlSky', 'mlPlan', 'mlLeaf', 'mlWater', 'mlKeep', 'mlFlick', 'mlSignD', 'mlCloth', 'mlDec', 'mlVine', 'mlBeam', 'mlHall', 'mlHallD', 'brCard', 'brPlas', 'brPrint', 'brSteel', 'brDark', 'brPit'];
  const AGED = { mlWall: 0, mlPaint: 0, mlCeil: 1, mlSteel: 2, mlTread: 2, brSteel: 2, mlWood: 3, mlCarpet: 3, mlPlas: 3, mlGloss: 3, mlPost: 3, mlSignD: 3, mlCloth: 3, mlGoods: 3, mlPlan: 3, brCard: 3, brPlas: 3, brPrint: 3, mlLeaf: 4, mlVine: 4, mlDec: 4, mlGlass: 4, mlWater: 4 };
  function mats(w) {
    const M = G.Tex.materials('mall');
    if (!M.mlTile) {
      regSurf(); const X = G.GFX, t = G.Tex.tex || {}, B0 = BF.mats(null);
      const tx = (n, fb) => { let r = null; try { r = X && X.tex ? X.tex(n) : null; } catch (e) { r = null; } return r || fb || {}; };
      const mat = (tex, color, ns, extra) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: tex.map || null, normalMap: tex.normalMap || null, color: new THREE.Color(color), roughness: 1, metalness: tex.orm ? 1 : 0 }, tex.orm ? { roughnessMap: tex.orm, aoMap: tex.orm, metalnessMap: tex.orm } : null, extra || {})); m.normalScale.set(ns, ns); return m; };
      const lit = (o) => new THREE.MeshBasicMaterial(Object.assign({ shadowSide: THREE.FrontSide }, o)), std = (o) => new THREE.MeshStandardMaterial(Object.assign({ metalness: 0 }, o));
      const L = {
        mlTile: mat(tx('mlTile', t.smooth), '#ffffff', 0.7), mlDark: mat(tx('mlDark', t.smooth), '#ffffff', 0.7), mlWood: mat(tx('mlWood', t.planks), '#ffffff', 0.7), mlCarpet: mat(tx('mlCarpet', t.cloth), '#ffffff', 1),
        mlWall: mat(tx('mlWall', t.smooth), '#ffffff', 0.7), mlCeil: mat(tx('mlCeil', t.smooth), '#ffffff', 0.7, { shadowSide: THREE.FrontSide }), mlSteel: mat(tx('mlSteel', t.metal), '#ffffff', 0.5), mlTread: mat(tx('mlTread', t.metal), '#ffffff', 1),
        mlPaint: mat(tx('brPaint', t.smooth), '#ffffff', 0.4), mlPlas: std({ color: 0xffffff, roughness: 0.62 }), mlGloss: std({ color: 0xffffff, roughness: 0.34 }), mlKeep: std({ color: 0xffffff, roughness: 0.42 }),
        mlLamp: lit({ color: 0xffffff }), mlFlick: lit({ color: 0xffffff }), mlSign: lit({ map: signTex() }), mlPost: std({ map: postTex(), roughness: 0.85, alphaTest: 0.5 }), mlGoods: std({ map: goodsTex(), roughness: 0.8 }),
        mlGlass: std({ map: filthTex(), roughness: 0.3, transparent: true, depthWrite: false, side: THREE.DoubleSide }), mlSky: lit({ map: skyTex(), fog: false }), mlPlan: std({ map: planTex(), roughness: 0.7 }), mlLeaf: std({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide }),
        mlWater: std({ color: 0x2a3322, roughness: 0.08, transparent: true, opacity: 0.9 }), mlDec: std({ map: ML.marks().map, roughness: 0.95, transparent: true, depthWrite: false, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
        mlBeam: lit({ map: beamTex(), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
      };
      L.mlPostLit = lit({ map: L.mlPost.map, alphaTest: 0.5 }); L.mlSignD = std({ map: L.mlSign.map, roughness: 0.75 }); L.mlCloth = std({ map: L.mlPost.map, roughness: 0.95, alphaTest: 0.5, side: THREE.DoubleSide }); L.mlVine = std({ map: L.mlDec.map, roughness: 0.9, alphaTest: 0.45, side: THREE.DoubleSide });
      L.mlSky.map.wrapS = L.mlSky.map.wrapT = L.mlGoods.map.wrapS = L.mlGlass.map.wrapS = L.mlGlass.map.wrapT = THREE.RepeatWrapping; for (const k of ['mlGlass', 'mlDec', 'mlVine', 'mlBeam']) L[k].userData.noCast = true;
      for (const k of ['brCard', 'brPlas', 'brPrint', 'brSteel']) if (B0[k] && B0[k].clone) L[k] = B0[k].clone();
      L.mlHall = L.mlTile.clone(); L.mlHallD = L.mlDark.clone();
      for (const k of MK) { if (!L[k]) { M[k] = B0[k]; M.vc[k] = B0.vc[k]; continue; } const m = L[k]; m.name = k; if (m.isMeshStandardMaterial) m.envMapIntensity = { mlTile: 0.3, mlDark: 0.3, mlHall: 0.3, mlHallD: 0.3, mlSteel: 0.5, mlGloss: 0.3, mlKeep: 0.5, mlGlass: 0.6, mlWater: 0.9 }[k] || 0.2; M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; }
      // (what the years did to each: AGE)
      for (const k in AGED) for (const m of [M[k], M.vc[k]]) if (m && m.isMeshStandardMaterial) age(m, AGED[k]); for (const m of [M.mlKeep, M.vc.mlKeep]) age(m, 3, true);
      // (the floor of the guardian's hall: under so much light the shadow from straight above is hardly seen, and what is big seems to float.
      // That floor takes it darker and softly, as the carpet of the back rooms does: field_backroom.js grounded)
      for (const k of ['mlTile', 'mlDark']) for (const m of [M[k], M.vc[k]]) shine(m, k === 'mlTile' ? 4 : 8);
      for (const k of ['mlHall', 'mlHallD']) for (const m of [M[k], M.vc[k]]) shine(m, k === 'mlHall' ? 4 : 8, function (sh) { B0.brFloor.onBeforeCompile.call(this, sh); sh.fragmentShader = sh.fragmentShader.replace('(1. - 0.300)', '(1. - 0.200)').replace('reflectedLight.indirectDiffuse *= k;', 'reflectedLight.indirectDiffuse *= k; reflectedLight.directSpecular *= k; reflectedLight.indirectSpecular *= k;'); });
      // what every field shares (the merchant's stalls, an altar, the forge), in this field's own make
      const as = (k, from, color) => { const m = L[from].clone(); if (color) m.color.set(color); m.envMapIntensity = 0.2; M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; for (const q of [m, c]) age(q, from === 'mlWall' || from === 'mlPaint' ? 0 : 3); };
      as('wall', 'mlWall'); as('block', 'mlWall', '#d8d6d0'); as('trim', 'mlPaint', '#dedcd6'); as('rock', 'mlWall', '#a8a6a2'); as('floor', 'mlTile'); as('cobble', 'mlDark'); as('wood', 'mlWood'); as('woodDark', 'mlWood', '#9a7a62');
      for (const m of [M.cloth2, M.vc.cloth2]) if (m) m.color.set('#6e675e');
    }
    if (w && w.mats && w.mats.vc && w.mats.vc !== M.vc) for (const k of MK) if (!w.mats.vc[k]) w.mats.vc[k] = M.vc[k];
    return M;
  }

  // ================================================================ a storey laid out in cells of a metre
  // S: { w, W, D, nf storeys, fl[L] the floor (0 none, else FM's index), wl[L] walls, lum[L] how light, busy[L] taken, open[L] edges with no
  //   rail, roof: cells under the shops' own ceiling (elsewhere the glass roof is seen) }
  const FM = [null, ['mlTile', 2.4, 'stone'], ['mlDark', 2.4, 'stone'], ['mlWood', 2, 'wood'], ['mlCarpet', 1.6, 'cloth']];
  const stop = (w, x0, y0, z0, x1, y1, z1, surf, mk) => { const c = w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'stone' }); c.vis = true; c.noFire = true; c.mk = mk || 'mlWall'; return c; };
  function sheet(w, W, D, nf) {
    const n = W * D, S = { w, W, D, nf, fl: [], wl: [], lum: [], busy: [], open: [], tint: [], roof: new Uint8Array(n), top: nf * FH, RF: nf * FH + 2.8 };
    for (let L = 0; L < nf; L++) { S.fl.push(new Uint8Array(n).fill(L ? 0 : 1)); S.wl.push(new Uint8Array(n)); S.lum.push(new Float32Array(n).fill(1)); S.busy.push(new Uint8Array(n)); S.open.push([]); S.tint.push(new Map()); }
    return S;
  }
  const each = (S, x0, z0, x1, z1, f) => { for (let z = Math.max(0, Math.floor(z0 + 0.01)); z < Math.min(S.D, Math.ceil(z1 - 0.01)); z++) for (let x = Math.max(0, Math.floor(x0 + 0.01)); x < Math.min(S.W, Math.ceil(x1 - 0.01)); x++) f(z * S.W + x, x, z); };
  const setFl = (S, L, x0, z0, x1, z1, v) => each(S, x0, z0, x1, z1, (i) => { S.fl[L][i] = v; });
  const take = (S, L, x0, z0, x1, z1) => each(S, x0, z0, x1, z1, (i) => { S.busy[L][i] = 1; });
  const freeAt = (S, L, x0, z0, x1, z1) => { let ok = x0 >= 0 && z0 >= 0 && x1 <= S.W && z1 <= S.D; each(S, x0, z0, x1, z1, (i) => { if (S.busy[L][i] || S.wl[L][i] || !S.fl[L][i]) ok = false; }); return ok; };
  const light = (S, L, x0, z0, x1, z1, k) => each(S, x0, z0, x1, z1, (i) => { S.lum[L][i] = k; });
  // the light at a corner of the cells of storey L: how light the cells round it are, darker where walls stand by
  const cornerLight = (S, L, x, z) => { let s = 0, n = 0, wl = 0; for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const i = x + a, j = z + b; if (i < 0 || j < 0 || i >= S.W || j >= S.D) { wl++; continue; } const c = j * S.W + i; if (S.wl[L][c]) { wl++; continue; } s += S.lum[L][c]; n++; } return (n ? s / n : 0.6) * (1 - 0.13 * wl); };
  const lumAt = (S, L, x, z) => { const i = Math.min(S.W - 1, Math.max(0, Math.floor(x))), j = Math.min(S.D - 1, Math.max(0, Math.floor(z))); return S.lum[Math.min(L, S.nf - 1)][j * S.W + i]; };

  // flat faces over cells: runs along x of cells whose corners are all as light, else one by one. dn: seen from below
  function flatCells(S, L, y, dn, pick, vary) {
    const { W, D } = S, G0 = {}, B = S.w.batch;
    for (let z = 0; z < D; z++) for (let x = 0; x < W;) {
      const k = pick(z * W + x); if (!k) { x++; continue; }
      const cl = (a, b) => cornerLight(S, L, a, b), a0 = cl(x, z), a1 = cl(x, z + 1); let e = x + 1, b0 = cl(e, z), b1 = cl(e, z + 1);
      if (a0 === a1 && a0 === b0 && b0 === b1) while (e < W && e - x < 12 && pick(z * W + e) === k && cl(e + 1, z) === a0 && cl(e + 1, z + 1) === a0) e++;
      b0 = cl(e, z); b1 = cl(e, z + 1);
      const [mk, uv, tn] = vary(k, x, z), g = G0[mk] || (G0[mk] = B._grp(mk)), s = 1 / uv, c = tn || [1, 1, 1];
      quad(g, [[x, y, z + 1], [e, y, z + 1], [e, y, z], [x, y, z]], [0, dn ? -1 : 1, 0], [[x * s, -(z + 1) * s], [e * s, -(z + 1) * s], [e * s, -z * s], [x * s, -z * s]], [mul(c, a1), mul(c, b1), mul(c, b0), mul(c, a0)]);
      x = e;
    }
  }
  // the fewest boxes (by the greedy way) that cover the cells of one kind
  function boxesOf(S, m, f) {
    const { W, D } = S, done = new Uint8Array(W * D);
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const i = z * W + x, k = m[i]; if (!k || done[i]) continue;
      let e = x; while (e < W && m[z * W + e] === k && !done[z * W + e]) e++;
      let b = z + 1; for (; b < D; b++) { let ok = true; for (let q = x; q < e; q++) if (m[b * W + q] !== k || done[b * W + q]) { ok = false; break; } if (!ok) break; }
      for (let q = z; q < b; q++) for (let p = x; p < e; p++) done[q * W + p] = 1;
      f(x, z, e, b, k);
    }
  }
  // the edges where a mask ends: straight runs. f(ax 'x' | 'z': which way it runs, at, a, b, n: which way is out)
  function edgesOf(S, m, inside, f) {
    const { W, D } = S, on = (x, z) => x >= 0 && z >= 0 && x < W && z < D && !!m[z * W + x], inb = (x, z) => x >= 0 && z >= 0 && x < W && z < D;
    for (const n of [-1, 1]) {
      for (let x = 0; x < W; x++) { let a = -1; for (let z = 0; z <= D; z++) { const o = z < D && on(x, z) && inb(x + n, z) && !on(x + n, z) && inside(x, z, x + n, z); if (o && a < 0) a = z; if (!o && a >= 0) { f('z', n > 0 ? x + 1 : x, a, z, n); a = -1; } } }
      for (let z = 0; z < D; z++) { let a = -1; for (let x = 0; x <= W; x++) { const o = x < W && on(x, z) && inb(x, z + n) && !on(x, z + n) && inside(x, z, x, z + n); if (o && a < 0) a = x; if (!o && a >= 0) { f('x', n > 0 ? z + 1 : z, a, x, n); a = -1; } } }
    }
  }
  // a box in the world, drawn and solid (wall), or only drawn (bx)
  const ID = new THREE.Matrix4();
  const bx = (w, mk, x0, y0, z0, x1, y1, z1, c, o) => bxm(w.batch, ID, mk, x0, y0, z0, x1, y1, z1, Object.assign({ uv: 2.4, tint: c || [1, 1, 1], g: 0 }, o));
  const wall = (S, L, x0, y0, z0, x1, y1, z1, c, o) => { bx(S.w, (o && o.mk) || 'mlWall', x0, y0, z0, x1, y1, z1, c, o); const q = stop(S.w, x0, y0, z0, x1, y1, z1, o && o.surf, o && o.mk); if (!(o && o.high)) each(S, x0, z0, x1, z1, (i) => { S.wl[L][i] = 1; }); return q; };
  // an upright face, axis-aligned, cut in pieces so that it can be darker at its foot. ax 'x': it runs along x at z = at, looking to n
  function face(w, mk, ax, at, a, b, y0, y1, n, uv, c, o) {
    const g = w.batch._grp(mk), s = 1 / uv, foot = o && o.foot === 0 ? 0 : 1, ys = foot && y1 - y0 > 1 ? [y0, y0 + 0.5, y1] : [y0, y1];
    for (let k = 0; k < ys.length - 1; k++) { const ya = ys[k], yb = ys[k + 1], ca = mul(c, foot && !k ? 0.74 : 1), p = ax === 'x' ? [[a, ya, at], [b, ya, at], [b, yb, at], [a, yb, at]] : [[at, ya, a], [at, ya, b], [at, yb, b], [at, yb, a]]; quad(g, p, ax === 'x' ? [0, 0, n] : [n, 0, 0], [[a * s, ya * s], [b * s, ya * s], [b * s, yb * s], [a * s, yb * s]], [ca, ca, c, c]); }
  }
  // a picture on an upright face
  const pic = (w, mk, uv, ax, at, a, b, y0, y1, n, c) => { const fl = (ax === 'x') === (n > 0), p = ax === 'x' ? [[fl ? a : b, y0, at], [fl ? b : a, y0, at], [fl ? b : a, y1, at], [fl ? a : b, y1, at]] : [[at, y0, fl ? a : b], [at, y0, fl ? b : a], [at, y1, fl ? b : a], [at, y1, fl ? a : b]]; quad(w.batch._grp(mk), p, ax === 'x' ? [0, 0, n] : [n, 0, 0], uv, c || [1, 1, 1]); };
  // a shop's sign, th thick with its frame: most are dead and grey, some hang askew, of some only the stain is left; the board of a way out burns (i 16)
  function sign(w, i, ax, at, mid, y, wd, n, k, th) {
    const way = i === 16, h = wd / 2, q = hsh(mid + i * 3.1, at + y, 205), e = hsh(at + i, mid + y, 206), d = th || 0.018, B = w.batch;
    if (i < 16 && q > 0.87) { stick(w, DEC.run, ax, at - n * (d - 0.004), mid, y - h * 0.2, wd, wd * 0.7, 0, n); return; }
    const on = way || ((k || 1) > 0.5 && q < 0.15), rot = way ? 0 : q > 0.15 && q < (wd > 2.4 ? 0.3 : 0.5) ? (e < 0.5 ? -1 : 1) * (0.05 + 0.17 * Math.abs(e - 0.5) * 2) : (e - 0.5) * 0.02, m = (ax === 'x' ? MM(mid, y, at, 0, n > 0 ? 0 : Math.PI, 0) : MM(at, y, mid, 0, n * Math.PI / 2, 0)).multiply(MM(0, -Math.abs(rot) * h * 0.4, 0, 0, 0, rot)), c = on ? (way ? 1 : 0.62) : 0.9;
    if (!way) bxm(B, m, 'mlSteel', -h - 0.04, -h / 2 - 0.04, -d + 0.004, h + 0.04, h / 2 + 0.04, -0.003, { uv: 1.2, tint: [0.6, 0.57, 0.53], g: 0 });
    const N = V(0, 0, 1).transformDirection(m); quad(B._grp(on ? 'mlSign' : 'mlSignD'), [[-h, -h / 2], [h, -h / 2], [h, h / 2], [-h, h / 2]].map(([a, b]) => { const v = V(a, b, 0).applyMatrix4(m); return [v.x, v.y, v.z]; }), [N.x, N.y, N.z], SIGN_UV(i), [c, c, c]);
  }

  // ---------------------------------------------------------------- what the years have done: none of it stops anybody (the floor's crumbs lie lower than a boot, the rest
  // hangs over every head), all of it set by hsh, so no dice are drawn for it and every screen has the same
  // a mark on an upright face, on the floor, under a ceiling
  const stick = (w, k, ax, at, mid, y, wd, ht, rot, n, c) => paper(w, 'mlDec', DUV(k), ax, at, mid, y, wd, ht, rot, n, c || [1, 1, 1]);
  const lay = (w, k, x, y, z, wd, ht, rot, c) => flat(w, 'mlDec', DUV(k), x, y, z, wd, ht, rot, c || [1, 1, 1]);
  const over = (w, k, x0, z0, x1, z1, y, c) => quad(w.batch._grp('mlDec'), [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, -1, 0], DUV(k), c || [1, 1, 1]);
  // a run of light along a wall or an edge, in lengths of some 2.5 m: most are out, p of them burn, a few of those falter
  function strip(w, ax, at, a, b, y0, y1, n, c, p) {
    const m = Math.max(1, Math.round((b - a) / 2.5)), L = (b - a) / m;
    for (let i = 0; i < m; i++) { const u = a + i * L, h = hsh(u + at * 0.37, at + y0, 210), on = h < (p ?? 0.2); pic(w, on ? (h < (p ?? 0.2) * 0.3 ? 'mlFlick' : 'mlLamp') : 'mlPlas', UV4, ax, at, u + 0.02, u + L - 0.02, y0, y1, n, on ? mul(c, 0.72) : [0.12, 0.115, 0.10]); if (on) { const t = at + n * 0.3, v = u + L / 2; lampsOf(w).push(ax === 'x' ? [v, t, y1, L / 2, 0.1, 0.5, h < (p ?? 0.2) * 0.3] : [t, v, y1, 0.1, L / 2, 0.5, h < (p ?? 0.2) * 0.3]); } }
  }
  // a pane, W by H from the corner o along X and Y (unit), seen from n: filthy and whole, struck, in teeth round its frame, or gone but for its foot
  function pane(w, o, X, Y, n, W, H, k, mk) {
    k = k < 0.76 ? k * 0.447 : 0.34 + (k - 0.76) * 2.75;
    const at = (u, v, e) => [0, 1, 2].map((i) => o[i] + X[i] * u + Y[i] * v + n[i] * (e || 0)), g = w.batch._grp(mk || 'mlGlass'), uv = (u, v) => [(u + k * 7) / 2.6, (v + k * 3) / 2.6], put = (q) => quad(g, q.map(([u, v]) => at(u, v)), n, q.map(([u, v]) => uv(u, v)), [1, 1, 1]);
    if (k < 0.34) { put([[0, 0], [W, 0], [W, H], [0, H]]); if (k < 0.06) { const s = Math.min(W, H) * 0.8, u = (W - s) * (k * 16), v = (H - s) * (0.2 + k * 4); quad(w.batch._grp('mlDec'), [at(u, v, 0.006), at(u + s, v, 0.006), at(u + s, v + s, 0.006), at(u, v + s, 0.006)], n, DUV(DEC.web), [1, 1, 1]); } return k < 0.06 ? 1 : 0; }
    const R = [], cx = W * (0.35 + 0.3 * hsh(k * 90, W, 211)), cy = H * (0.45 + 0.25 * hsh(k * 90, H, 212)), side = (a, b, m) => { for (let i = 0; i < m; i++) R.push([a[0] + (b[0] - a[0]) * i / m, a[1] + (b[1] - a[1]) * i / m]); }, nx = Math.max(3, Math.round(W * 2)), ny = Math.max(3, Math.round(H * 1.6)), low = k > 0.84;
    side([0, 0], [W, 0], nx); side([W, 0], [W, H], ny); side([W, H], [0, H], nx); side([0, H], [0, 0], ny);
    const I = R.map(([u, v], i) => { const q = hsh(i * 1.7, k * 500, 213), f = low ? (v < 0.01 ? 0.06 + q * 0.3 : 0.01) : (i % 2 ? 0.05 + q * 0.16 : 0.16 + q * 0.5); return [u + (cx - u) * f, v + (cy - v) * f]; });
    for (let i = 0; i < R.length; i++) { const j = (i + 1) % R.length; if (low && R[i][1] > 0.01 && R[j][1] > 0.01) continue; put([R[i], R[j], I[j], I[i]]); } return 2;
  }
  // a wire that hangs down from a to b's depth, slack
  function wire(w, x, y, z, L, k, c) { let p = [x, y, z]; const dx = (hsh(k, 1, 214) - 0.5) * 0.7, dz = (hsh(k, 2, 214) - 0.5) * 0.7; for (let i = 1; i <= 4; i++) { const t = i / 4, q = [x + dx * Math.sin(t * 2.2) * L * 0.5, y - L * t, z + dz * t * t * L * 0.5]; tube(w.batch, ID, 'mlPlas', p, q, 0.009, c || [0.03, 0.03, 0.03], 4); p = q; } }
  // what came down, in a low heap of dust, broken boards and crumbs
  function heap(w, x, y, z, r, k, mk) {
    lay(w, DEC.dust, x, y + 0.008 + k * 0.002, z, r * 2.7, r * 2.5, k * 6.28); const n = 4 + Math.floor(hsh(k * 77, r, 215) * 4);
    for (let i = 0; i < n; i++) { const h = (q) => hsh(i * 3.1 + k * 91, q + r, 216), a = h(1) * 6.28, d = r * 0.85 * Math.sqrt(h(2)), s = 0.14 + h(3) * 0.36, t = 0.1 + h(4) * 0.17; bxm(w.batch, MM(x + Math.cos(a) * d, y + 0.03 + h(5) * 0.05, z + Math.sin(a) * d, (h(6) - 0.5) * 0.36, h(7) * 6.28, (h(8) - 0.5) * 0.3), mk || 'mlCeil', -s, 0, -t, s, 0.016, t, { uv: 2.4, uo: h(9), g: 0, skip: 'b' }); }
    for (let i = 0; i < 5; i++) { const h = (q) => hsh(i * 5.3 + k * 57, q + r, 217), a = h(1) * 6.28, d = r * h(2), s = 0.03 + h(3) * 0.06; bxm(w.batch, MM(x + Math.cos(a) * d, y, z + Math.sin(a) * d, h(4) * 0.5, h(5) * 6, 0.2), 'mlWall', -s, -0.01, -s * 0.8, s, s * 1.3, s * 0.7, { uv: 1.3, uo: h(6), g: 0, skip: 'b' }); }
  }
  // a ceiling at y come open about (x, z): boards gone, black and pipes over them, one or two still hanging by an edge, a bent rail, wires; fy: the floor they fell to, or null
  function torn(w, x, z, y, k, fy) {
    const h = (q) => hsh(x * 1.3 + q, z + k, 218), nx = 1 + Math.floor(h(1) * 2), nz = 2 + Math.floor(h(2) * 2), x0 = Math.round(x / 1.2) * 1.2, z0 = Math.round(z / 0.6) * 0.6, x1 = x0 + 1.2 * nx, z1 = z0 + 0.6 * nz;
    over(w, h(3) < 0.5 ? DEC.hole : DEC.hole2, x0, z0, x1, z1, y - 0.014); over(w, DEC.ring, x0 - 1.1, z0 - 1, x1 + 0.9, z1 + 1.1, y - 0.01);
    for (let i = 0; i < nx; i++) { if (h(10 + i) < 0.35) continue; const s = h(12 + i) < 0.5, a = 0.5 + h(14 + i) * 0.95, m = s ? MM(x0 + 0.6 + 1.2 * i, y - 0.012, z0, a, 0, (h(16 + i) - 0.5) * 0.14) : MM(x0 + 0.6 + 1.2 * i, y - 0.012, z1, a, Math.PI, (h(16 + i) - 0.5) * 0.14); bxm(w.batch, m, 'mlCeil', -0.59, -0.016, 0, 0.59, 0, 0.58, { uv: 2.4, uo: h(18 + i), g: 0, tint: [1.05, 1.05, 1.05] }); }
    bxm(w.batch, MM(x0 + 0.02, y - 0.01, (z0 + z1) / 2, 0, 0, -0.25 - h(20) * 0.5), 'mlSteel', 0, -0.03, -0.012, 1.15 * nx, 0, 0.012, { uv: 1.2, g: 0 });
    for (let i = 0; i < 1 + h(21) * 3; i++) wire(w, x0 + 0.1 + h(22 + i) * (x1 - x0 - 0.2), y - 0.01, z0 + 0.1 + h(26 + i) * (z1 - z0 - 0.2), 0.5 + h(30 + i) * 1.3, x * 3 + i + z, i % 3 === 1 ? [0.16, 0.03, 0.025] : null);
    if (fy !== null && fy !== undefined) heap(w, (x0 + x1) / 2 + (h(34) - 0.5) * 0.5, fy, (z0 + z1) / 2 + (h(35) - 0.5) * 0.5, 0.7 + h(36) * 0.5, h(37));
  }
  // strands that hang from an edge at y, L long, off a face that looks to n; a patch that climbs; tufts that came up between the slabs
  function strand(w, ax, at, u, y, L, n, k) { const g = w.batch._grp('mlVine'), d = DUV(DEC.vine), wd = 0.34 + 0.2 * k, c = [1, 1, 1].map((v) => v * (0.75 + 0.4 * k)); for (const a of [0.1, 0.9 + k]) { const du = Math.cos(a) * wd, dn = Math.sin(a) * 0.18 * n, P = (s, h) => (ax === 'x' ? [u + du * s, h, at + n * 0.06 + Math.max(-0.05, dn * s * n) * n] : [at + n * 0.06 + Math.max(-0.05, dn * s * n) * n, h, u + du * s]); quad(g, [P(-1, y - L), P(1, y - L), P(1, y), P(-1, y)], ax === 'x' ? [0, 0.2, n] : [n, 0.2, 0], d, c); } }
  const climb = (w, ax, at, mid, y, wd, ht, n, k) => paper(w, 'mlVine', DUV(DEC.ivy), ax, at + n * 0.02, mid, y + ht / 2, wd, ht, 0, n, [0.8 + 0.3 * k, 0.8 + 0.3 * k, 0.8 + 0.3 * k]);
  function tuft(w, x, y, z, s, k) { const g = w.batch._grp('mlVine'), d = DUV(DEC.grass), c = [0.8 + 0.4 * k, 0.8 + 0.4 * k, 0.8 + 0.4 * k]; for (let i = 0; i < 2; i++) { const a = k * 6 + i * 1.57, dx = Math.cos(a) * s * 0.5, dz = Math.sin(a) * s * 0.5; quad(g, [[x - dx, y - 0.01, z - dz], [x + dx, y - 0.01, z + dz], [x + dx, y + s * 0.9, z + dz], [x - dx, y + s * 0.9, z - dz]], [0, 1, 0], d, c); } }
  // moonlight that comes in at (x, y, z), slanting, and lies on the floor at 0
  function beam(w, x, y, z, wd, k) {
    const g = w.batch._grp('mlBeam'), dx = y * 0.20, dz = y * 0.07, c = mul([0.55, 0.74, 1], 0.060 + 0.05 * k), uv = [[0.004, 0.02], [0.492, 0.02], [0.492, 0.99], [0.004, 0.99]], e = wd * 0.62;
    quad(g, [[x + dx - e, 0.1, z + dz], [x + dx + e, 0.1, z + dz], [x + wd / 2, y, z], [x - wd / 2, y, z]], [0, 0, 1], uv, c); quad(g, [[x + dx, 0.1, z + dz - e], [x + dx, 0.1, z + dz + e], [x, y, z + wd / 2], [x, y, z - wd / 2]], [1, 0, 0], uv, c);
    quad(g, [[x + dx - e * 1.1, 0.014, z + dz + e * 1.3], [x + dx + e * 1.1, 0.014, z + dz + e * 1.3], [x + dx + e * 1.1, 0.014, z + dz - e * 1.3], [x + dx - e * 1.1, 0.014, z + dz - e * 1.3]], [0, 1, 0], [[0.53, 0.06], [0.975, 0.06], [0.975, 0.94], [0.53, 0.94]], mul([0.55, 0.74, 1], 0.20 + 0.12 * k));
  }
  // the panes of a glass roof, st m a side, seen from under: filthy, broken, some fallen out; strands of green let down through the gaps
  function panes(w, x0, z0, x1, z1, y, st, okAt) {
    for (let z = z0; z < z1 - 0.5; z += st) for (let x = x0; x < x1 - 0.5; x += st) { if (okAt && !okAt(x + st / 2, z + st / 2)) continue; const k = hsh(x, z, 219), m = hsh(x * 0.13 + 5, z * 0.11, 220); if (k > 0.86 || m < 0.14) { if (hsh(x, z, 221) < 0.07) { const g = w.batch._grp('mlVine'), L = 1.2 + k * 2; for (const a of [0, 1.57]) { const c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, X = x + st / 2, Z = z + st / 2; quad(g, [[X - c, y - L, Z - s], [X + c, y - L, Z + s], [X + c, y, Z + s], [X - c, y, Z - s]], [0, 0.3, 1], DUV(DEC.vine), [0.7, 0.7, 0.7]); } } continue; } pane(w, [x + 0.03, y, z + 0.03], [1, 0, 0], [0, 0, 1], [0, -1, 0], st - 0.06, st - 0.06, k < 0.6 ? 0.2 + k * 0.2 : 0.36 + (k - 0.6) * 1.7); }
  }
  // a shutter let down years ago, wd wide and h high, its foot at 0, seen from +z: rust through its paint; by k it hangs half up and askew with the dark under
  // it, or is stove in, or only stands there
  function roller(B, m, wd, h, c, k) {
    const hw = wd / 2, up = k < 0.3 ? 0.22 + k * 2.9 : 0.02, tl = k < 0.3 ? (k - 0.15) * 0.22 : 0, dent = k > 0.84, nc = dent ? 6 : 1, n = Math.round((h - up) / 0.1), st = mul(c, 0.74 + 0.16 * hsh(k * 50, wd, 222)), G0 = B._grp('brSteel'), cx = (hsh(k * 90, h, 223) - 0.5) * wd * 0.5, cy = 0.9 + k * 0.6;
    const V3 = (x, y, z) => { const v = V(x, y, z).applyMatrix4(m); return [v.x, v.y, v.z]; }, N3 = (x, y, z) => { const v = V(x, y, z).transformDirection(m); return [v.x, v.y, v.z]; }, foot = (x) => up + x * tl, Y = (x, t) => foot(x) + (h - foot(x)) * t, zz = (x, y) => (dent ? 0.085 * Math.exp(-((x - cx) ** 2) / 0.5 - ((y - cy) ** 2) / 0.35) : 0);
    for (let i = 0; i < n; i++) for (const [a, b, za, zb, ny, q] of [[0, 0.22, 0, 0.02, -0.8, 0.55], [0.22, 1, 0.02, 0, 0.25, 1]]) for (let j = 0; j < nc; j++) { const xa = -hw + wd * j / nc, xb = -hw + wd * (j + 1) / nc, t0 = (i + a) / n, t1 = (i + b) / n, P4 = [[xa, t0, za], [xb, t0, za], [xb, t1, zb], [xa, t1, zb]].map(([x, t, z]) => { const y = Y(x, t); return V3(x, y, z + zz(x, y)); }), mx = (xa + xb) / 2, sl = dent ? 2 * (mx - cx) / 0.5 * zz(mx, Y(mx, t0)) : 0; quad(G0, P4, N3(sl, ny, 1), [[xa / 2, t0 * h / 2], [xb / 2, t0 * h / 2], [xb / 2, t1 * h / 2], [xa / 2, t1 * h / 2]], mul(st, q)); }
    bxm(B, m.clone().multiply(MM(0, up, 0, 0, 0, Math.atan(tl))), 'brSteel', -hw, -0.02, -0.02, hw, 0.08, 0.035, { uv: 2, tint: mul(st, 0.8), g: 0 });
    if (up > 0.1) quad(B._grp('mlPlas'), [V3(-hw, 0, -0.012), V3(hw, 0, -0.012), V3(hw, up + hw * Math.abs(tl) + 0.05, -0.012), V3(-hw, up + hw * Math.abs(tl) + 0.05, -0.012)], N3(0, 0, 1), UV4, [0.012, 0.011, 0.010]);
  }
  // the marks of a stretch of bare wall, from a to b, from the floor y up to y1: cracks, facing that fell off, water from over it, a word someone sprayed. Few
  function scars(w, ax, at, a, b, y, y1, n, p) {
    for (let u = a + 1, i = 0; u < b - 1; i++) { const h = (q) => hsh(u * 1.9 + q, at + y * 3, 224), k = h(1), e = at + n * (0.012 + (i % 5) * 0.0012), H = y1 - y; if (k < (p ?? 0.75) * 0.6) { const t = h(2); if (t < 0.58) stick(w, DEC.run, ax, e, u, y1 - Math.min(H, 2.2 + h(3) * 2) / 2, 1.4 + h(4) * 1.6, Math.min(H, 2.2 + h(3) * 2), 0, n); else if (t < 0.66) stick(w, DEC.crack, ax, e, u, y + Math.min(H * 0.5, 1.6), 1.6 + h(4), 2.4 + h(5) * 0.8, (h(6) - 0.5) * 0.9, n); else if (t < 0.78) stick(w, DEC.spall, ax, e, u, y + 0.5 + h(3) * Math.min(H - 1, 2.2), 0.8 + h(4) * 0.9, 0.7 + h(5) * 0.8, 0, n); else if (t < 0.86 && H > 2.6) stick(w, DEC.tag, ax, e, u, y + 1.5, 1.7, 1.6, (h(6) - 0.5) * 0.16, n); else stick(w, DEC.ring, ax, e, u, y + H * 0.6, 1.8, 1.8, h(6) * 6, n); } u += 1.6 + h(7) * 3.4; }
  }

  // ---------------------------------------------------------------- rails: a steel post every 2 m, five wires, a round hand rail. Shots and sight go between the wires, no body does
  function rail(w, y, ax, at, a, b, n, c) {
    const t = 0.05, z = at - n * 0.12, L = b - a, k = Math.max(1, Math.round(L / 2)), st = mul([0.66, 0.62, 0.56], c), q = (u, v0, v1, h0, h1, mk, tn) => (ax === 'x' ? bx(w, mk, u[0], y + h0, v0, u[1], y + h1, v1, tn, { uv: 1.2 }) : bx(w, mk, v0, y + h0, u[0], v1, y + h1, u[1], tn, { uv: 1.2 }));
    for (let i = 0; i <= k; i++) { const u = Math.min(b - 0.03, Math.max(a + 0.03, a + L * i / k)); q([u - 0.025, u + 0.025], z - 0.03, z + 0.03, 0, RAIL - 0.04, 'mlSteel', st); }
    for (let i = 0; i < 5; i++) { const h = 0.16 + i * 0.165; q([a, b], z - 0.008, z + 0.008, h, h + 0.016, 'mlSteel', mul(st, 0.9)); }
    q([a, b], z - 0.04, z + 0.04, RAIL - 0.05, RAIL, 'mlWood', mul([0.9, 0.82, 0.75], c)); q([a, b], z - 0.05, z + 0.05, 0, 0.07, 'mlSteel', mul(st, 0.75));
    const l = ax === 'x' ? w.addCollider(a, y, z - t, b, y + RAIL, z + t, { surf: 'metal' }) : w.addCollider(z - t, y, a, z + t, y + RAIL, b, { surf: 'metal' });
    l.vis = true; l.noFire = true; l.bars = true; l.mk = 'mlSteel'; return l;
  }

  // ---------------------------------------------------------------- the ways up. A slope along z: u metres along it from its foot's flat (0..1), up (1..11), its head's flat (11..12)
  const prof = (u) => Math.min(FH, Math.max(0, (u - 1) * 0.5));
  // its upright sides: a panel that follows the slope, from under the steps to over the hand rail, at x0..x1; closed to the ground where nobody could stand under
  const LOW = 1 + (2.15 + 0.72) / 0.5;
  function flank(w, x0, x1, y0, zu, u0, u1, hi, mk, c, o) {
    const g = w.batch._grp(mk), dn = 0.72, foot = !o || o.foot !== false, seg = [u0, 1, LOW, 11, u1].filter((v, i, q) => v >= u0 && v <= u1 && q.indexOf(v) === i), lo = (u, m) => (foot && m < LOW ? 0 : Math.max(0, prof(u) - dn));
    for (let i = 0; i < seg.length - 1; i++) {
      const a = seg[i], b = seg[i + 1], m = (a + b) / 2, za = zu(a), zb = zu(b), A0 = y0 + lo(a, m), B0 = y0 + lo(b, m), A1 = y0 + prof(a) + hi, B1 = y0 + prof(b) + hi;
      for (const [x, n] of [[x0, -1], [x1, 1]]) quad(g, [[x, A0, za], [x, B0, zb], [x, B1, zb], [x, A1, za]], [n, 0, 0], [[za / 1.2, A0 / 1.2], [zb / 1.2, B0 / 1.2], [zb / 1.2, B1 / 1.2], [za / 1.2, A1 / 1.2]], [mul(c, 0.8), mul(c, 0.8), c, c]);
      quad(g, [[x0, A1, za], [x1, A1, za], [x1, B1, zb], [x0, B1, zb]], [0, 1, 0], [[0, 0], [0.1, 0], [0.1, 1], [0, 1]], c);
      quad(g, [[x0, A0, za], [x1, A0, za], [x1, B0, zb], [x0, B0, zb]], [0, -1, 0], [[0, 0], [0.1, 0], [0.1, 1], [0, 1]], mul(c, 0.6));
    }
    for (const [u, s] of [[u0, -1], [u1, 1]]) { const z = zu(u), n = Math.sign(zu(1) - zu(0)) * s, y1 = y0 + prof(u) + hi, a = y0 + lo(u, u); quad(g, [[x0, a, z], [x1, a, z], [x1, y1, z], [x0, y1, z]], [0, 0, n], UV4, c); }
    // (its boxes: half a metre of it each)
    for (let u = u0; u < u1 - 0.01; u += 0.5) { const e = Math.min(u1, u + 0.5), za = zu(u), zb = zu(e), q = stop(w, x0, y0 + lo(u, (u + e) / 2), Math.min(za, zb), x1, y0 + (prof(u) + prof(e)) / 2 + hi, Math.max(za, zb), 'metal', mk); q.navIgnore = false; }
  }
  // the ground of it: fine steps from x0 to x1; to the floor where it is low
  function slope(w, x0, x1, y0, zu, du, surf, mk) {
    for (let u = 1; u < 11 - 1e-6; u += du) { const za = zu(u), zb = zu(u + du), t = prof(u + du / 2 + du / 2 * (du > 0.4 ? 1 : 0)), b = u < LOW ? 0 : t - 0.7; const c = stop(w, x0, y0 + b, Math.min(za, zb), x1, y0 + t, Math.max(za, zb), surf, mk); c.st = 0; }
  }
  // an escalator pair, 4 m wide at X, from the edge e on storey L up toward s; lane 0 goes up, lane 1 down
  function escalator(S, L, X, e, s) {
    const w = S.w, y0 = L * FH, zu = (u) => e + s * (u - 1), c = [1, 1, 1], M = S.ml, z0 = Math.min(zu(0), zu(12)), z1 = Math.max(zu(0), zu(12));
    for (const [a, b] of [[0, 0.16], [1.84, 2.16], [3.84, 4]]) {
      flank(w, X + a, X + b, y0, zu, 0.25, 11.75, 0.9, 'mlSteel', mul([0.92, 0.94, 0.97], 1));
      // (the hand rail's black belt, round at both ends; a line of light under it)
      const mx = X + (a + b) / 2, r = 0.05, pts = [[0.25, 0.92], [1, 0.92], [11, 0.92], [11.75, 0.92]].map(([u, h]) => [mx, y0 + prof(u) + h, zu(u)]);
      for (let i = 0; i < 3; i++) tube(w.batch, ID, 'mlPlas', pts[i], pts[i + 1], r, [0.05, 0.05, 0.055], 8);
      for (const x of [X + a - 0.004, X + b + 0.004]) for (const [u, v] of [[0.3, 1], [1, 11], [11, 11.7]]) { const n = x < mx ? -1 : 1; if ((a === 0 && n < 0) || (b === 4 && n > 0)) continue; const ya = y0 + prof(u) + 0.8, yb = y0 + prof(v) + 0.8; const cut = Math.max(1, Math.round((v - u) / 1.25)); for (let i = 0; i < cut; i++) { if (hsh(x + i, e + u, 207) > 0.42) continue; const ua = u + (v - u) * i / cut, ub = u + (v - u) * (i + 1) / cut - 0.03, yy = (t) => ya + (yb - ya) * (t - u) / (v - u); quad(w.batch._grp('mlLamp'), [[x, yy(ua), zu(ua)], [x, yy(ub), zu(ub)], [x, yy(ub) + 0.035, zu(ub)], [x, yy(ua) + 0.035, zu(ua)]], [n, 0, 0], UV4, [0.34, 0.46, 0.5]); } }
    }
    for (const [a, b] of [[0.16, 1.84], [2.16, 3.84]]) slope(w, X + a, X + b, y0, zu, 0.2, 'metal', 'mlTread');
    // (its underside, and the plate that closes the low end of it)
    { const g = w.batch._grp('mlWall'), A = LOW, B = 11, ya = y0 + prof(A) - 0.715, yb = y0 + prof(B) - 0.715; quad(g, [[X, ya, zu(A)], [X + 4, ya, zu(A)], [X + 4, yb, zu(B)], [X, yb, zu(B)]], [0, -0.9, s * 0.44], [[0, 0], [1.6, 0], [1.6, 2.5], [0, 2.5]], [0.8, 0.8, 0.82]); quad(g, [[X, y0, zu(A)], [X + 4, y0, zu(A)], [X + 4, ya, zu(A)], [X, ya, zu(A)]], [0, 0, s], [[0, 0], [1.6, 0], [1.6, 0.9], [0, 0.9]], [0.7, 0.7, 0.72]); }
    // (the comb plates at both ends, each with its yellow lip)
    for (const [a, b] of [[0.16, 1.84], [2.16, 3.84]]) for (const [u, v, h] of [[0, 0.6, 0], [11.4, 12, FH]]) { const za = zu(u), zb = zu(v), y = y0 + h; bx(w, 'mlSteel', X + a, y, Math.min(za, zb), X + b, y + 0.022, Math.max(za, zb), [0.8, 0.8, 0.8], { uv: 1.2, skip: 'b' }); const q = u ? zu(11.4) : zu(0.6); bx(w, 'mlKeep', X + a, y + 0.022, q - 0.035, X + b, y + 0.025, q + 0.035, [0.80, 0.58, 0.08], { skip: 'b' }); }
    // (which way each goes, on the floor at either end: an arrow of light, or a bar for the wrong end)
    for (const [k, up] of [[0, true], [1, false]]) M.ways.push({ k: 'esc', x0: X + (k ? 2.16 : 0.16), x1: X + (k ? 3.84 : 1.84), z0, z1, y0, e, s, dz: up ? s : -s, sp: SP_E, up });
    // (what lies on it goes with it, and no machine is set down on it: a belt for each 0.4 m, rising with the slope)
    for (const [k, up] of [[0, true], [1, false]]) for (let u = 0; u < 12 - 1e-6; u += 0.4) { const a = zu(u), b = zu(u + 0.4), d = up ? 1 : -1; w.belts.push({ x0: X + (k ? 2.16 : 0.16), x1: X + (k ? 3.84 : 1.84), z0: Math.min(a, b), z1: Math.max(a, b), y: y0 + prof(u + 0.25), dx: 0, dy: u >= 1 && u < 11 ? d * 0.5 : 0, dz: d * s, sp: SP_E }); }
    for (const [k, up] of [[0, true], [1, false]]) for (const [u, top] of [[0.1, false], [11.9, true]]) arrow(w, X + (k ? 3 : 1), y0 + (top ? FH : 0) + 0.024, zu(u) + (top ? -s : s) * 0.24, up !== top, top ? -s : s);
    S.open[L].push([X, Math.min(e, zu(1.5)) - 0.3, X + 4, Math.max(e, zu(1.5)) + 0.3]); const h = zu(11); S.open[L + 1].push([X, h - 0.3, X + 4, h + 0.3]);
    take(S, L, X, Math.min(zu(-2.5), zu(LOW + 0.5)), X + 4, Math.max(zu(-2.5), zu(LOW + 0.5))); take(S, L + 1, X, Math.min(zu(10), zu(14.5)), X + 4, Math.max(zu(10), zu(14.5)));
    each(S, X, Math.min(zu(1), zu(LOW)), X + 4, Math.max(zu(1), zu(LOW)), (i) => { S.wl[L][i] = S.wl[L][i] || 0; S.lum[L][i] = 0.55; });
  }
  // a small arrow of light on the plate (go: you may get on here), or a red bar
  function arrow(w, x, y, z, go, s) { const g = w.batch._grp('mlLamp'), n = [0, 1, 0]; if (go) { const c = [0.15, 1, 0.45]; quad(g, [[x - 0.16, y, z - s * 0.02], [x + 0.16, y, z - s * 0.02], [x, y, z + s * 0.16], [x, y, z + s * 0.16]], n, UV4, c); quad(g, [[x - 0.05, y, z - s * 0.16], [x + 0.05, y, z - s * 0.16], [x + 0.05, y, z - s * 0.02], [x - 0.05, y, z - s * 0.02]], n, UV4, c); } else quad(g, [[x - 0.17, y, z - 0.035], [x + 0.17, y, z - 0.035], [x + 0.17, y, z + 0.035], [x - 0.17, y, z + 0.035]], n, UV4, [1, 0.12, 0.08]); }
  // a pair of moving walks on the ground, 4 m wide at X, z0..z1; the one at the west goes north
  function walks(S, X, z0, z1) {
    const w = S.w, M = S.ml, st = [0.92, 0.94, 0.97];
    for (const [a, b] of [[0, 0.16], [1.84, 2.16], [3.84, 4]]) {
      bx(w, 'mlSteel', X + a, 0, z0 + 0.5, X + b, 0.9, z1 - 0.5, st, { uv: 1.2, g: 0.4 }); stop(w, X + a, 0, z0 + 0.5, X + b, 0.95, z1 - 0.5, 'metal', 'mlSteel'); tube(w.batch, ID, 'mlPlas', [X + (a + b) / 2, 0.92, z0 + 0.5], [X + (a + b) / 2, 0.92, z1 - 0.5], 0.05, [0.05, 0.05, 0.055], 8);
      for (const x of [X + a - 0.004, X + b + 0.004]) { const n = x < X + (a + b) / 2 ? -1 : 1; strip(w, 'z', x, z0 + 0.6, z1 - 0.6, 0.78, 0.815, n, [0.5, 0.64, 0.7], 0.4); }
    }
    for (const k of [0, 1]) {
      const x0 = X + (k ? 2.16 : 0.16), x1 = X + (k ? 3.84 : 1.84), dz = k ? 1 : -1;
      for (const [za, zb, q] of [[z0, z0 + 0.6, z0 + 0.6], [z1 - 0.6, z1, z1 - 0.6]]) { bx(w, 'mlSteel', x0, 0, za, x1, 0.022, zb, [0.8, 0.8, 0.8], { uv: 1.2, skip: 'b' }); bx(w, 'mlKeep', x0, 0.022, q - 0.035, x1, 0.025, q + 0.035, [0.80, 0.58, 0.08], { skip: 'b' }); }
      arrow(w, (x0 + x1) / 2, 0.024, z0 + 0.3, dz > 0, 1); arrow(w, (x0 + x1) / 2, 0.024, z1 - 0.3, dz < 0, -1);
      M.ways.push({ k: 'walk', x0, x1, z0, z1, y0: 0, dz, sp: SP_W }); w.belts.push({ x0, z0: z0 + 0.3, x1, z1: z1 - 0.3, y: 0, dx: 0, dz, sp: SP_W });
    }
    take(S, 0, X, z0 - 2, X + 4, z1 + 2);
  }
  // a fixed stair, wd wide at x0, from the edge e on storey L up toward s; closed below
  function stair(S, L, x0, wd, e, s, sides) {
    const w = S.w, y0 = L * FH, zu = (u) => e + s * (u - 1), x1 = x0 + wd, g = w.batch;
    for (let i = 0; i < 20; i++) {
      const u = 1 + i * 0.5, t = (i + 1) * 0.25, za = Math.min(zu(u), zu(u + 0.5)), zb = Math.max(zu(u), zu(u + 0.5)); const c = stop(w, x0, y0, za, x1, y0 + t, zb, 'stone', 'mlTile'); c.st = 0;
      bx(w, 'mlTile', x0, y0 + t - 0.25, za, x1, y0 + t, zb, [0.96, 0.95, 0.93], { skip: 'bew' + (s > 0 ? 's' : 'n') }); const zn = zu(u); bx(w, 'mlPlas', x0, y0 + t - 0.03, Math.min(zn - s * 0.003, zn + s * 0.045), x1, y0 + t + 0.003, Math.max(zn - s * 0.003, zn + s * 0.045), [0.2, 0.21, 0.24], { skip: 'b' });
    }
    { const gg = g._grp('mlWall'), z = zu(11); quad(gg, [[x0, y0, z], [x1, y0, z], [x1, y0 + FH, z], [x0, y0 + FH, z]], [0, 0, s], [[0, 0], [wd / 2.4, 0], [wd / 2.4, 2], [0, 2]], [0.85, 0.85, 0.85]); }
    for (const q of sides) { const a = q < 0 ? x0 : x1 - 0.12; flankFull(w, a, a + 0.12, y0, zu); }
    S.open[L + 1].push([x0, zu(11) - 0.3, x1, zu(11) + 0.3]); if (L) S.open[L].push([x0, e - 0.3, x1, e + 0.3]);
    each(S, x0, Math.min(zu(1), zu(11)), x1, Math.max(zu(1), zu(11)), (i) => { S.busy[L][i] = 1; }); take(S, L, x0, Math.min(zu(1), zu(-2)), x1, Math.max(zu(1), zu(-2))); take(S, L + 1, x0, Math.min(zu(11), zu(14)), x1, Math.max(zu(11), zu(14)));
  }
  // a stair's side: white panel down to the ground, a rail along its top
  function flankFull(w, x0, x1, y0, zu) {
    const g = w.batch._grp('mlWall'), hi = 0.95, c = [1, 1, 1];
    for (const [x, n] of [[x0, -1], [x1, 1]]) quad(g, [[x, y0, zu(1)], [x, y0, zu(11)], [x, y0 + FH + hi, zu(11)], [x, y0 + hi, zu(1)]], [n, 0, 0], [[zu(1) / 2.4, 0], [zu(11) / 2.4, 0], [zu(11) / 2.4, (FH + hi) / 2.4], [zu(1) / 2.4, hi / 2.4]], c);
    quad(g, [[x0, y0 + hi, zu(1)], [x1, y0 + hi, zu(1)], [x1, y0 + FH + hi, zu(11)], [x0, y0 + FH + hi, zu(11)]], [0, 1, 0], UV4, c); for (const [u, k] of [[1, -1], [11, 1]]) { const z = zu(u), n = Math.sign(zu(1) - zu(0)) * k; quad(g, [[x0, y0, z], [x1, y0, z], [x1, y0 + prof(u) + hi, z], [x0, y0 + prof(u) + hi, z]], [0, 0, n], UV4, c); }
    tube(w.batch, ID, 'mlSteel', [(x0 + x1) / 2, y0 + hi + 0.05, zu(1)], [(x0 + x1) / 2, y0 + FH + hi + 0.05, zu(11)], 0.035, c, 8);
    for (let u = 1; u < 11; u += 0.5) { const a = zu(u), b = zu(u + 0.5); stop(w, x0, y0, Math.min(a, b), x1, y0 + (prof(u) + prof(u + 0.5)) / 2 + hi + 0.05, Math.max(a, b), 'stone', 'mlWall'); }
  }

  // ================================================================ what stands in it
  const PAL = [[0.50, 0.22, 0.20], [0.20, 0.28, 0.41], [0.63, 0.53, 0.30], [0.24, 0.35, 0.28], [0.62, 0.58, 0.50], [0.35, 0.27, 0.38], [0.57, 0.36, 0.22], [0.15, 0.16, 0.17], [0.41, 0.47, 0.50], [0.53, 0.38, 0.39]];
  const lathe = (n, pts, seg) => gk(n, () => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg || 14)), bead = () => gk('mlBead', () => new THREE.SphereGeometry(1, 7, 5)), ball = () => gk('ball', () => new THREE.SphereGeometry(1, 14, 10));
  const cyl = (w, mk, x, y0, z, r, y1, c, seg) => tube(w.batch, ID, mk, [x, y0, z], [x, y1, z], r, c, seg || 14);
  // a row of goods on an upright face: ax the way it runs
  // (what is left of them: a stretch here and there, the rest was carried off)
  function goods(w, row, ax, at, a, b, y0, y1, n, c, k) { const H1 = (y1 - y0) * 8, m = Math.max(1, Math.round((b - a) / 0.55)), v0 = 1 - (row + 1) / 8 + 0.001, v1 = 1 - row / 8 - 0.001, on = (i) => i < m && hsh(at + i * 0.77, a + y0 * 3 + k, 208) < 0.36; for (let i = 0; i < m; i++) { if (!on(i)) continue; let e = i + 1; while (on(e)) e++; const p = a + (b - a) * i / m, q = a + (b - a) * e / m, u = k % 1 + (p - a) / H1, L = (q - p) / H1; pic(w, 'mlGoods', [[u, v0], [u + L, v0], [u + L, v1], [u, v1]], ax, at, p, q, y0, y1, n, c); i = e; } }
  // shelves filled with goods: a box x0..x1 by z0..z1, h high; rows: which goods from the bottom up; faces: 'n' both long sides, or one
  function shelf(S, L, x0, z0, x1, z1, h, row, one, c0) {
    const w = S.w, y = L * FH, l = lumAt(S, L, (x0 + x1) / 2, (z0 + z1) / 2), alongX = x1 - x0 >= z1 - z0, a = alongX ? x0 : z0, b = alongX ? x1 : z1, lo = alongX ? z0 : x0, hi = alongX ? z1 : x1, n = Math.max(1, Math.round((h - 0.14) / 0.42)), rh = (h - 0.14) / n, c = mul(c0 || [0.58, 0.55, 0.48], l), k = hsh(x0, z0, 5), D = 0.035;
    const bb = (p0, p1, q0, q1, h0, h1, cc) => (alongX ? bx(w, 'mlPaint', p0, y + h0, q0, p1, y + h1, q1, cc) : bx(w, 'mlPaint', q0, y + h0, p0, q1, y + h1, p1, cc));
    bb(a, b, lo + D, hi - D, 0, h, c); for (const e of [[a, a + 0.03], [b - 0.03, b]]) bb(e[0], e[1], lo, hi, 0, h, c);
    for (const s of one ? [one] : [-1, 1]) { const at = s > 0 ? hi : lo; for (let i = 0; i <= n; i++) { const h0 = i === n ? h - 0.03 : 0.1 + i * rh; if (i && i < n && hsh(a + i, at, 209) < 0.16) { const t = (hsh(at, a + i, 209) - 0.5) * 0.16, m = alongX ? MM((a + b) / 2, y + h0, at - s * D / 2, 0, 0, t) : MM(at - s * D / 2, y + h0, (a + b) / 2, t, 0, 0), q = (b - a) / 2 - 0.05; if (alongX) bxm(w.batch, m, 'mlPaint', -q, 0, -D / 2, q, 0.03, D / 2, { uv: 2.4, tint: c, g: 0 }); else bxm(w.batch, m, 'mlPaint', -D / 2, 0, -q, D / 2, 0.03, q, { uv: 2.4, tint: c, g: 0 }); } else bb(a, b, s > 0 ? hi - D : lo, s > 0 ? hi : lo + D, i ? h0 : 0, h0 + 0.03, c); if (i < n) goods(w, Array.isArray(row) ? row[i % row.length] : row, alongX ? 'x' : 'z', at - s * D * 0.9 + s * 0.002 - s * 0.002, a + 0.03, b - 0.03, y + h0 + 0.03, y + h0 + rh, s, mul([1.05, 1.05, 1.05], l), k + i * 0.37 + s * 0.2); } }
    stop(w, x0, y, z0, x1, y + h, z1, 'wood', 'mlPaint'); take(S, L, x0, z0, x1, z1); if (h > 1) each(S, x0 + 0.2, z0 + 0.2, x1 - 0.2, z1 - 0.2, (i) => { S.busy[L][i] = 1; });
  }
  // clothes on a rail, along x or z
  function rack(S, L, x, z, len, ax) {
    const w = S.w, y = L * FH, l = lumAt(S, L, x, z), h = len / 2, st = mul([0.55, 0.50, 0.44], l), at = (u, v) => (ax === 'x' ? [x + u, z + v] : [x + v, z + u]), T3 = (u0, v0, h0, u1, v1, h1) => { const [a, b] = at(u0, v0), [c, d] = at(u1, v1); tube(w.batch, ID, 'mlSteel', [a, y + h0, b], [c, y + h1, d], 0.014, st, 6); };
    T3(-h, 0, 1.45, h, 0, 1.45); for (const s of [-1, 1]) { T3(s * h, 0, 0.04, s * h, 0, 1.45); T3(s * h, -0.24, 0.03, s * h, 0.24, 0.03); }
    const n = Math.floor(len / 0.11), k0 = Math.floor(hsh(x, z, 9) * 10); for (let i = 0; i < n; i++) { if (hsh(x + Math.floor(i / 4) * 1.3, z, 14) < 0.52 || hsh(x + i, z, 15) < 0.2) continue; const u = -h + 0.08 + i * (len - 0.16) / n, t = 0.20 + hsh(x + i, z, 10) * 0.05, c = mul(PAL[(k0 + Math.floor(i / 5) * 3) % 10], l * (0.85 + 0.25 * hsh(x, z + i, 11))), lo = 0.42 + hsh(x + i, z, 12) * 0.2, [a, b] = at(u, 0), m = MM(a, y, b, 0, (ax === 'x' ? 0 : Math.PI / 2) + (hsh(i, x, 13) - 0.5) * 0.25, 0); bxm(w.batch, m, 'mlPlas', -0.026, lo, -t, 0.026, 1.24, t, { tint: c, g: 0 }); bxm(w.batch, m, 'mlPlas', -0.02, 1.24, -t * 0.72, 0.02, 1.34, t * 0.72, { tint: c, g: 0, skip: 'b' }); }
    const [a, b] = ax === 'x' ? [h, 0.24] : [0.24, h]; w.openWork(stop(w, x - a, y + 0.3, z - b, x + a, y + 1.46, z + b, 'cloth', 'mlPlas')); stop(w, x - a, y, z - b, x + a, y + 0.06, z + b, 'metal', 'mlSteel').navIgnore = true; take(S, L, x - a, z - b, x + a, z + b);
  }
  // a low stand with piles on it
  function stand(S, L, x0, z0, x1, z1, k) {
    const w = S.w, y = L * FH, l = lumAt(S, L, (x0 + x1) / 2, (z0 + z1) / 2); bx(w, 'mlWood', x0, y + 0.70, z0, x1, y + 0.76, z1, mul([0.72, 0.67, 0.6], l), { uv: 2 }); bx(w, 'mlPaint', x0 + 0.06, y, z0 + 0.06, x1 - 0.06, y + 0.7, z1 - 0.06, mul([0.55, 0.53, 0.47], l), { g: 0.3 }); lay(w, DEC.dust, (x0 + x1) / 2, y + 0.766, (z0 + z1) / 2, Math.min(1.1, x1 - x0), Math.min(1.1, z1 - z0), 0);
    const nx = Math.max(1, Math.floor((x1 - x0) / 0.46)), nz = Math.max(1, Math.floor((z1 - z0) / 0.46)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const q = hsh(x0 + i, z0 + j, 21); if (q < 0.58) continue; const cx = x0 + (i + 0.5) * (x1 - x0) / nx, cz = z0 + (j + 0.5) * (z1 - z0) / nz, m = MM(cx, y + 0.76, cz, 0, (hsh(i, j + x0, 22) - 0.5) * 0.25, 0), c = PAL[(k + i * 3 + j) % 10]; const n = 1 + Math.floor((q - 0.58) * 9); for (let e = 0; e < n; e++) bxm(w.batch, m, 'mlPlas', -0.16 + 0.006 * (e % 2), e * 0.04, -0.14, 0.16, e * 0.04 + 0.037, 0.14 - 0.006 * (e % 2), { tint: mul(e % 3 ? c : PAL[(k + e) % 10], l * 0.95), g: 0, skip: 'b' }); }
    stop(w, x0, y, z0, x1, y + 0.76, z1, 'wood', 'mlPaint'); take(S, L, x0, z0, x1, z1);
  }
  // a till: a counter, its screen and drawer
  function till(S, L, x0, z0, x1, z1, c) {
    const w = S.w, y = L * FH, l = lumAt(S, L, (x0 + x1) / 2, (z0 + z1) / 2), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; bx(w, 'mlPaint', x0, y, z0, x1, y + 0.96, z1, mul(c || [0.5, 0.42, 0.36], l), { g: 0.3 }); bx(w, 'mlGloss', x0 - 0.03, y + 0.96, z0 - 0.03, x1 + 0.03, y + 1.0, z1 + 0.03, mul([0.24, 0.24, 0.26], l)); bx(w, 'mlPlas', mx - 0.18, y + 1.0, mz - 0.18, mx + 0.18, y + 1.09, mz + 0.18, mul([0.14, 0.14, 0.15], l)); bx(w, 'mlPlas', mx - 0.17, y + 1.12, mz - 0.03, mx + 0.17, y + 1.36, mz + 0.0, mul([0.12, 0.12, 0.13], l)); for (const s of [-1, 1]) { pic(w, 'mlGloss', UV4, 'x', mz - 0.015 + s * 0.018, mx - 0.15, mx + 0.15, y + 1.14, y + 1.34, s, [0.03, 0.035, 0.035]); if (hsh(mx, mz, 23) < 0.6) stick(w, DEC.web, 'x', mz - 0.015 + s * 0.02, mx, y + 1.24, 0.22, 0.2, 0, s); }
    stop(w, x0 - 0.03, y, z0 - 0.03, x1 + 0.03, y + 1.0, z1 + 0.03, 'wood', 'mlPaint'); take(S, L, x0, z0, x1, z1);
  }
  // a figure for clothes, turned by ry, grey with dust: bare or in what the moths left. Many have lost a head or an arm; some lean on what is behind
  // them, of some only the trunk lies there, of some the plate alone is left
  function figure(w, x, y, z, ry, k, l) {
    const q = hsh(x + k, z, 200), h = (i) => hsh(x + i, z + k, 201), sk = mul([0.42, 0.385, 0.325], l * (0.72 + 0.45 * h(1))), rag = h(2) < 0.5, c1 = rag ? mul(PAL[k % 10], l * 0.8) : sk, c2 = rag && h(3) < 0.6 ? mul(PAL[(k * 3 + 7) % 10], l * 0.8) : sk, B = w.batch;
    cyl(w, 'mlGloss', x, y, z, 0.2, y + 0.02, mul([0.26, 0.25, 0.24], l), 12); if (q < 0.24) { if (q < 0.1) cyl(w, 'mlSteel', x, y + 0.02, z, 0.012, y + 0.9, mul([0.6, 0.6, 0.6], l), 5); return; }
    const down = q < 0.42, m0 = down ? MM(x, y + 0.13, z, Math.PI / 2, ry + Math.PI / 2 + (h(4) - 0.5) * 0.9, 0).multiply(MM(0, -1.22, 0)) : MM(x, y, z, q < 0.54 ? -0.13 : 0, ry + (q < 0.54 ? (h(4) - 0.5) * 0.9 : 0), q < 0.54 ? (h(5) - 0.5) * 0.12 : 0), G3 = (g, mk, a, b, c, sx, sy, sz, t, rz) => { const e = MM(a, b, c, 0, 0, rz || 0); e.scale(V(sx, sy, sz)); B.geo(mk, g, m0.clone().multiply(e), { tint: t }); };
    if (h(6) > (down ? 0.6 : 0.3)) { G3(ball(), 'mlGloss', 0, 1.70, 0.01, 0.085, 0.115, 0.1, sk); tube(B, m0, 'mlGloss', [0, 1.46, 0], [0, 1.62, 0], 0.045, sk, 7); } else tube(B, m0, 'mlSteel', [0, 1.46, 0], [0, 1.56, 0], 0.014, [0.5, 0.5, 0.5], 5);
    const torso = lathe('mlTorso', [[0, 0.94], [0.155, 0.94], [0.165, 1.0], [0.125, 1.16], [0.15, 1.32], [0.165, 1.40], [0.12, 1.47], [0.05, 1.50], [0, 1.50]], 11), skirt = lathe('mlSkirt', [[0.24, 0.52], [0.2, 0.8], [0.155, 1.0]], 11), sd = k % 3 === 0 && rag && !down;
    G3(torso, 'mlPlas', 0, 0, 0, 1.15, 1, 0.72, c1); if (sd) G3(skirt, 'mlPlas', 0, 0, 0, 1.1, 1, 0.8, c2);
    for (const s of [-1, 1]) {
      const col = sd ? sk : c2; if (!down) { tube(B, m0, 'mlPlas', [s * 0.085, 0.95, 0], [s * 0.09, 0.5, s * 0.03], 0.07, col, 7); tube(B, m0, 'mlPlas', [s * 0.09, 0.52, s * 0.03], [s * 0.095, 0.08, s * 0.02], 0.052, col, 7); G3(bead(), 'mlGloss', s * 0.095, 0.05, 0.05, 0.045, 0.035, 0.11, sk); }
      const r = h(8 + s); if (r < 0.42) { G3(bead(), 'mlPlas', s * 0.19, 1.40, 0, 0.03, 0.045, 0.045, [0.03, 0.028, 0.025]); continue; } G3(bead(), 'mlPlas', s * 0.195, 1.40, 0, 0.06, 0.06, 0.06, c1); tube(B, m0, 'mlPlas', [s * 0.205, 1.40, 0], [s * 0.26, 1.14, 0.02], 0.045, c1, 6); if (r < 0.58) continue;
      tube(B, m0, 'mlGloss', [s * 0.26, 1.14, 0.02], [s * 0.23, 0.9, 0.12], 0.034, sk, 6); G3(bead(), 'mlGloss', s * 0.225, 0.86, 0.135, 0.03, 0.055, 0.022, sk);
    }
  }
  // a plant in a tub: most have been dead for years - brown, limp, the stalks bare, earth spilled over a cracked side -, a few under the open roof ran wild
  function plant(S, L, x, z, s, tree) {
    const w = S.w, y = L * FH, l = lumAt(S, L, x, z), h = 0.55, r = s / 2, g = w.batch._grp('mlLeaf'), k = hsh(x, z, 31), wild = hsh(x, z, 34) < 0.2, pot = mul([0.40, 0.385, 0.35], l); bx(w, 'mlPaint', x - r, y, z - r, x + r, y + h, z + r, pot, { g: 0.2, skip: 't' }); bx(w, 'mlPaint', x - r, y + h - 0.06, z - r, x + r, y + h - 0.05, z + r, mul([0.10, 0.075, 0.05], l), { g: 0, skip: 'bnsew' }); stop(w, x - r, y, z - r, x + r, y + h, z + r, 'stone', 'mlPaint'); take(S, L, x - r, z - r, x + r, z + r);
    { const a = k < 0.5 ? 'x' : 'z', n = k * 4 % 1 < 0.5 ? -1 : 1, at = (a === 'x' ? z : x) + n * (r + 0.004), m = a === 'x' ? x : z; stick(w, DEC.crack, a, at, m, y + h / 2, h * 0.95, h * 0.95, k * 3, n); if (k > 0.55) lay(w, DEC.dust, a === 'x' ? x : x + n * (r + 0.2), y + 0.009, a === 'x' ? z + n * (r + 0.2) : z, 0.9, 0.9, k * 6, [0.45, 0.34, 0.24]); }
    const leaf = (bxx, by, bz, a, up, len, wd, c, sag) => { const dx = Math.cos(a), dz = Math.sin(a), px = -dz * wd, pz = dx * wd; let p = [bxx, by, bz], e = up; const n = 3; for (let i = 0; i < n; i++) { const q = [p[0] + dx * Math.cos(e) * len / n, Math.max(y + 0.03, p[1] + Math.sin(e) * len / n), p[2] + dz * Math.cos(e) * len / n], w0 = [0.35, 1, 0.75][i], w1 = [1, 0.75, 0.03][i], nn = [-dx * Math.sin(e), Math.cos(e), -dz * Math.sin(e)]; quad(g, [[p[0] - px * w0, p[1], p[2] - pz * w0], [p[0] + px * w0, p[1], p[2] + pz * w0], [q[0] + px * w1, q[1], q[2] + pz * w1], [q[0] - px * w1, q[1], q[2] - pz * w1]], nn, UV4, mul(c, 0.75 + i * 0.16)); p = q; e -= sag; } };
    const hue = (i) => { const t = hsh(i, k * 9, 33); return mul(wild ? [0.09 + 0.08 * t, 0.17, 0.05] : [0.17 + 0.09 * t, 0.115 + 0.05 * t, 0.05], l); }, sag = wild ? 0.75 : 1.15;
    if (tree) { const top = y + h + 1.7; tube(w.batch, ID, 'mlPlas', [x, y + h - 0.05, z], [x + 0.06, top, z + 0.04], 0.05, mul([0.19, 0.145, 0.105], l), 8); for (let i = 0; i < 4; i++) { const a = i * 2.1 + k * 6, b = top - 0.25 - i * 0.16; tube(w.batch, ID, 'mlPlas', [x + 0.05, b, z + 0.03], [x + 0.05 + Math.cos(a) * 0.5, b + 0.22, z + 0.03 + Math.sin(a) * 0.5], 0.014, mul([0.17, 0.13, 0.09], l), 4); } for (let i = 0; i < (wild ? 40 : 13); i++) { const a = i * 2.39996 + k * 6, e = (wild ? 0.9 : 0.2) - (i % 9) * 0.22; leaf(x + 0.06, top - 0.35 + (i % 5) * 0.12, z + 0.04, a, e, 0.75 + hsh(i, k * 50, 32) * 0.4, wild ? 0.075 : 0.05, hue(i), sag); } stop(w, x - 0.05, y + h, z - 0.05, x + 0.1, top, z + 0.09, 'wood', 'mlPlas'); }
    else for (let i = 0; i < (wild ? 34 : 14); i++) { const a = i * 2.39996 + k * 6, rr = Math.sqrt(i / 30) * r * 0.7; leaf(x + Math.cos(a) * rr, y + h - 0.03, z + Math.sin(a) * rr, a, (wild ? 1.35 : 1.0) - i / 30 * 0.7, 0.55 + hsh(i, k * 50, 32) * 0.35, wild ? 0.05 : 0.035, hue(i), sag); }
  }
  function bench(S, L, x, z, len, ax) {
    const w = S.w, y = L * FH, l = lumAt(S, L, x, z), [a, b] = ax === 'x' ? [len / 2, 0.26] : [0.26, len / 2], k = hsh(x, z, 36); for (let i = 0; i < 4; i++) { const q = hsh(x + i, z, 37), v0 = -0.26 + i * 0.133, v1 = v0 + 0.12, c = mul([0.62, 0.57, 0.50], l * (0.75 + 0.4 * q)), cut = q < 0.2 ? len * (0.3 + q * 2) : 0; if (ax === 'x') bx(w, 'mlWood', x - a + (k < 0.5 ? cut : 0), y + 0.39, z + v0, x + a - (k < 0.5 ? 0 : cut), y + 0.44, z + v1, c, { uv: 2 }); else bx(w, 'mlWood', x + v0, y + 0.39, z - b + (k < 0.5 ? cut : 0), x + v1, y + 0.44, z + b - (k < 0.5 ? 0 : cut), c, { uv: 2 }); }
    for (const s of [-1, 1]) { const q = s * (len / 2 - 0.3), st = mul([0.55, 0.52, 0.48], l); if (ax === 'x') bx(w, 'mlSteel', x + q - 0.06, y, z - 0.22, x + q + 0.06, y + 0.39, z + 0.22, st, { uv: 1.2 }); else bx(w, 'mlSteel', x - 0.22, y, z + q - 0.06, x + 0.22, y + 0.39, z + q + 0.06, st, { uv: 1.2 }); }
    const c1 = w.openWork(stop(w, x - a, y, z - b, x + a, y + 0.44, z + b, 'wood', 'mlWood'), [[x - a, y + 0.38, z - b, x + a, y + 0.44, z + b]]); take(S, L, x - a, z - b, x + a, z + b); return c1;
  }
  // a round table on one leg and its chairs: a seat of them split or knocked askew, on some tables a chair put up legs in the air for a floor nobody swept
  function chair(w, x, y, z, ry, c, l) {
    const k = hsh(x, z, 38), m = MM(x, y, z, 0, ry, 0).multiply(k < 0.3 ? MM(0, 0, 0.17, 0.16 + k * 0.5, 0, (k - 0.15) * 0.3).multiply(MM(0, 0, -0.17)) : ID), B = w.batch, st = mul([0.42, 0.38, 0.34], l), cc = mul(c, l * (0.8 + 0.3 * k)); bxm(B, m, 'mlPlas', -0.2, 0.43, -0.2, k > 0.85 ? 0.02 : 0.2, 0.46, 0.2, { tint: cc, g: 0 }); bxm(B, m, 'mlPlas', -0.19, 0.6, -0.215, 0.19, 0.84, -0.19, { tint: cc, g: 0 }); for (const s of [-1, 1]) { tube(B, m, 'mlSteel', [s * 0.17, 0, 0.18], [s * 0.17, 0.43, 0.15], 0.012, st, 5); tube(B, m, 'mlSteel', [s * 0.17, 0, -0.22], [s * 0.17, 0.84, -0.2], 0.012, st, 5); }
    w.openWork(stop(w, x - 0.2, y, z - 0.2, x + 0.2, y + 0.46, z + 0.2, 'metal', 'mlPlas'), [[x - 0.2, y + 0.42, z - 0.2, x + 0.2, y + 0.46, z + 0.2]]); const bxs = Math.abs(Math.sin(ry)) > 0.7 ? [x - Math.sin(ry) * 0.2 - 0.02, z - 0.19, x - Math.sin(ry) * 0.2 + 0.02, z + 0.19] : [x - 0.19, z - Math.cos(ry) * 0.2 - 0.02, x + 0.19, z - Math.cos(ry) * 0.2 + 0.02]; w.openWork(stop(w, bxs[0], y + 0.46, bxs[1], bxs[2], y + 0.84, bxs[3], 'metal', 'mlPlas'), [[bxs[0], y + 0.6, bxs[1], bxs[2], y + 0.84, bxs[3]]]);
  }
  function table(S, L, x, z, k, nChairs) {
    const w = S.w, y = L * FH, l = lumAt(S, L, x, z), cc = PAL[[6, 3, 1, 0][k % 4]], h = hsh(x, z, 39); cyl(w, 'mlGloss', x, y + 0.71, z, 0.42, y + 0.74, mul([0.44, 0.42, 0.36], l), 20); cyl(w, 'mlSteel', x, y + 0.02, z, 0.035, y + 0.71, mul([0.6, 0.57, 0.52], l), 8); cyl(w, 'mlSteel', x, y, z, 0.24, y + 0.025, mul([0.5, 0.48, 0.44], l), 14); w.roundCollider(x, z, 0.42, y + 0.68, y + 0.74, { surf: 'wood' }).forEach((c) => { c.vis = true; c.noFire = true; }); stop(w, x - 0.1, y, z - 0.1, x + 0.1, y + 0.7, z + 0.1, 'metal', 'mlSteel');
    for (let i = 0; i < nChairs; i++) { const a = (i + (k % 2) * (nChairs < 4 ? 1 : 0)) * Math.PI / 2, d = 0.68; chair(w, x + Math.sin(a) * d, y, z + Math.cos(a) * d, a + Math.PI, cc, l); }
    if (h < 0.36) { const m = MM(x, y + 0.742, z, 0, h * 17, 0), st = mul([0.42, 0.38, 0.34], l), B = w.batch, c = mul(cc, l * 0.9); bxm(B, m, 'mlPlas', -0.2, 0, -0.2, 0.2, 0.03, 0.2, { tint: c, g: 0 }); for (const s of [-1, 1]) for (const e of [-1, 1]) tube(B, m, 'mlSteel', [s * 0.17, 0.03, e * 0.16], [s * 0.18, 0.45, e * 0.2], 0.012, st, 5); }
    else if (k % 3 === 0) { bx(w, 'mlPlas', x - 0.2, y + 0.74, z - 0.12, x + 0.12, y + 0.755, z + 0.12, mul([0.24, 0.14, 0.10], l)); tube(w.batch, ID, 'mlPlas', [x - 0.02, y + 0.79, z], [x + 0.08, y + 0.79, z + 0.04], 0.035, mul([0.42, 0.40, 0.33], l), 8); }
    take(S, L, x - 0.9, z - 0.9, x + 0.9, z + 0.9);
  }
  // a board with the plan of the place, its lamp long out, read from both sides (ax: the way it runs)
  function board(S, L, x, z, ax) {
    const w = S.w, y = L * FH, l = lumAt(S, L, x, z), [a, b] = ax === 'x' ? [0.62, 0.11] : [0.11, 0.62]; bx(w, 'mlSteel', x - a, y, z - b, x + a, y + 2.05, z + b, mul([0.55, 0.54, 0.52], l), { uv: 1.2 }); for (const s of [-1, 1]) { const at = ax === 'x' ? z + s * (b + 0.003) : x + s * (a + 0.003), m = ax === 'x' ? x : z; pic(w, 'mlPlan', UV4, ax, at, m - 0.54, m + 0.54, y + 0.62, y + 1.97, s, mul([0.8, 0.78, 0.72], l)); stick(w, DEC.web, ax, at + s * 0.004, m + 0.1 * s, y + 1.35, 1.0, 1.0, x, s); }
    stop(w, x - a, y, z - b, x + a, y + 2.05, z + b, 'metal', 'mlSteel'); take(S, L, x - a, z - b, x + a, z + b); each(S, x - a, z - b, x + a, z + b, (i) => { S.wl[L][i] = 1; });
  }
  // a stall on the street: a counter you see over, its sides emptied, a roof on four posts with what is left of its signs round it
  function kiosk(S, L, x, z, k) {
    const w = S.w, y = L * FH, l = lumAt(S, L, x, z), h = 1.3, c = PAL[k % 10], row = [7, 5, 2, 6][k % 4], si = [15, 9, 8, 11][k % 4]; bx(w, 'mlPaint', x - h, y, z - h, x + h, y + 0.95, z + h, mul(c, l), { g: 0.3, skip: 't' }); bx(w, 'mlGloss', x - h - 0.05, y + 0.95, z - h - 0.05, x + h + 0.05, y + 1.0, z + h + 0.05, mul([0.42, 0.40, 0.35], l));
    for (const s of [-1, 1]) { goods(w, row, 'x', z + s * (h + 0.004), x - h + 0.15, x + h - 0.15, y + 0.3, y + 0.72, s, mul([1, 1, 1], l), k * 0.3); goods(w, row, 'z', x + s * (h + 0.004), z - h + 0.15, z + h - 0.15, y + 0.3, y + 0.72, s, mul([1, 1, 1], l), k * 0.7); for (const q of [-1, 1]) { const px = x + s * (h - 0.08), pz = z + q * (h - 0.08); bx(w, 'mlSteel', px - 0.04, y + 1, pz - 0.04, px + 0.04, y + 2.45, pz + 0.04, mul([0.65, 0.62, 0.58], l), { uv: 1.2 }); stop(w, px - 0.04, y + 1, pz - 0.04, px + 0.04, y + 2.45, pz + 0.04, 'metal', 'mlSteel'); } }
    for (let i = 0; i < 9; i++) { if (hsh(x + i, z, 42) < 0.55) continue; const a = i * 2.4, r = 0.25 + (i % 3) * 0.32, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, hh = 0.10 + hsh(i, k, 41) * 0.16; bxm(w.batch, MM(px, y + 1.0, pz, 0, hsh(i, x, 43) * 6, 0), 'mlPlas', -0.11, 0, -0.09, 0.11, hh, 0.09, { tint: mul(PAL[(k + i * 3) % 10], l), g: 0, skip: 'b' }); }
    lay(w, DEC.dust, x, y + 1.006, z, 2.4, 2.4, k); const e = h + 0.25; bx(w, 'mlPaint', x - e, y + 2.45, z - e, x + e, y + 3.05, z + e, mul([0.44, 0.42, 0.37], l)); for (const s of [-1, 1]) { sign(w, si, 'x', z + s * (e + 0.03), x, y + 2.75, 1.16, s, 0.9, 0.025); sign(w, si, 'z', x + s * (e + 0.03), z, y + 2.75, 1.16, s, 0.9, 0.025); stick(w, DEC.run, s > 0 ? 'x' : 'z', (s > 0 ? z : x) + s * (e + 0.006), (s > 0 ? x : z) - 0.9, y + 2.75, 1.0, 0.6, 0, s); } pic2(w, 'mlPlas', x - 0.5, z - 0.5, x + 0.5, z + 0.5, y + 2.445, [0.10, 0.095, 0.085]); wire(w, x + 0.3, y + 2.44, z - 0.2, 0.7, x + z);
    stop(w, x - h - 0.05, y, z - h - 0.05, x + h + 0.05, y + 1.0, z + h + 0.05, 'wood', 'mlPaint'); stop(w, x - e, y + 2.45, z - e, x + e, y + 3.05, z + e, 'wood', 'mlPaint').navIgnore = true; take(S, L, x - e, z - e, x + e, z + e);
  }
  // a lit panel that looks down
  const pic2 = (w, mk, x0, z0, x1, z1, y, c) => { quad(w.batch._grp(mk), [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, -1, 0], UV4, c); if (mk === 'mlLamp' || mk === 'mlFlick') lampsOf(w).push([(x0 + x1) / 2, (z0 + z1) / 2, y + 0.009, (x1 - x0) / 2, (z1 - z0) / 2, Math.min(1, c[0]), mk === 'mlFlick']); };
  // a lamp let into a ceiling at y: its steel rim, its light; k 0: dead. Of the dead some have come out of the ceiling and hang by an end, some have lost their
  // pane; of those that burn some falter
  function lamp(w, x, z, y, a, b, c, k) {
    const q = hsh(x, z + y * 3, 202); if (k === undefined) k = hsh(z, x + y, 203) < 0.34 ? 1 : 0;
    if (k === 0) {
      if (q < 0.14 && a > 0.3) { pic2(w, 'mlPlas', x - a, z - b, x + a, z + b, y - 0.006, [0.02, 0.02, 0.02]); const s = q < 0.07 ? 1 : -1, t = 0.35 + q * 4; bxm(w.batch, MM(x + s * a, y - 0.02, z, 0, 0, s * t), 'mlSteel', s > 0 ? -2 * a : 0, -0.06, -b, s > 0 ? 0 : 2 * a, 0, b, { uv: 1.2, tint: [0.62, 0.58, 0.52], g: 0 }); wire(w, x - s * a * 0.4, y - 0.01, z, Math.sin(t) * a * 1.5 + 0.1, x + z); return; }
      pic2(w, 'mlCeil', x - a - 0.05, z - b - 0.05, x + a + 0.05, z + b + 0.05, y - 0.004, [0.5, 0.48, 0.44]); pic2(w, 'mlPlas', x - a, z - b, x + a, z + b, y - 0.009, q < 0.5 ? [0.025, 0.024, 0.022] : [0.20, 0.19, 0.16]); return;
    }
    const f = q > 0.76; c = mul(c || [1, 0.93, 0.78], 0.86 * k); pic2(w, 'mlCeil', x - a - 0.05, z - b - 0.05, x + a + 0.05, z + b + 0.05, y - 0.004, [0.5, 0.48, 0.44]); pic2(w, f ? 'mlFlick' : 'mlLamp', x - a, z - b, x + a, z + b, y - 0.009, c);
  }
  // how light the ways of storey L are at a spot: whole bays of them lie with their lamps out (never the ground before the ways out, nor about the way in)
  const bayK = (L, c, b, W) => (hsh(c * 31 + W, b * 17 + L * 5, 140) < 0.46 ? 0.8 : 1);
  function bayAt(S, L, x, z, Z0) {
    const { W, D } = S, cw = W / 3, u = x / cw - 0.5, v = (z - Z0) / 9 - 0.5, sm = (t) => { const q = Math.min(1, Math.max(0, (t - 0.5) * 2.4 + 0.5)); return q * q * (3 - 2 * q); }, ui = Math.floor(u), vi = Math.floor(v), a = sm(u - ui), b = sm(v - vi), g = (i, j) => bayK(L, Math.min(2, Math.max(0, i)), j, W + D * 3);
    const k = (g(ui, vi) * (1 - a) + g(ui + 1, vi) * a) * (1 - b) + (g(ui, vi + 1) * (1 - a) + g(ui + 1, vi + 1) * a) * b, e = L ? 1 : Math.min(1, Math.max(0, Math.min((z - Z0 + 1) / 5, (D - 9 - z) / 4))); return Math.round((1 - (1 - k) * e) * 24) / 24;
  }

  // ---------------------------------------------------------------- a shop
  // [sign, floor (FM), floor's tint, goods on its walls, on its stands, what else]
  const SHOPS = [
    { s: 0, fl: 3, wall: [3, 3, 1], mid: 'rack', c: [1, 0.98, 0.94] }, { s: 1, fl: 4, t: [0.62, 0.60, 0.66], wall: [4], mid: 'low', row: [4, 1], c: [1, 0.95, 0.9] }, { s: 2, fl: 3, t: [0.8, 0.75, 0.7], wall: [0], mid: 'high', row: [0], c: [1, 0.95, 0.86] }, { s: 3, fl: 3, t: [0.7, 0.62, 0.56], wall: [7], mid: 'cafe', c: [1, 0.88, 0.7] },
    { s: 4, fl: 1, wall: [5, 1], mid: 'low', row: [5, 1], c: [1, 1, 1] }, { s: 5, fl: 2, wall: [1], mid: 'low', row: [1], c: [0.92, 0.97, 1] }, { s: 6, fl: 1, wall: [2, 6], mid: 'high', row: [2, 6], c: [0.97, 1, 1] }, { s: 7, fl: 3, wall: [7, 3], mid: 'stand', c: [1, 0.94, 0.84] },
    { s: 8, fl: 4, t: [0.52, 0.22, 0.26], wall: [7, 1], mid: 'stand', c: [1, 0.92, 0.8] }, { s: 9, fl: 1, wall: [7, 6], mid: 'plants', c: [1, 0.98, 0.94] }, { s: 10, fl: 4, t: [0.36, 0.40, 0.52], wall: [1, 0], mid: 'stand', c: [1, 0.93, 0.82] }, { s: 11, fl: 4, t: [0.60, 0.64, 0.66], wall: [7], mid: 'low', row: [7], c: [1, 1, 1] },
  ];
  // U: { L, xf the front's line, f which way it looks (+1: east), za, len, d, i the shop, shut, dim, gap: open to the one before it, last, back: it builds its own back wall }
  function shop(S, rng, u) {
    const { L, xf, f, za, len, d } = u, w = S.w, y = L * FH, K = SHOPS[u.i], on = !u.shut && !u.dim && hsh(xf + L, za + len, 225) < 0.3, l = u.shut ? 0.8 : on ? 1 : 0.82, zb = za + len, X = (b) => xf - f * b, box = (a0, b0, a1, b1) => [Math.min(X(b0), X(b1)), za + a0, Math.max(X(b0), X(b1)), za + a1];
    const WL = (a0, b0, a1, b1, h0, h1, c, o) => { const r = box(a0, b0, a1, b1); return wall(S, L, r[0], y + h0, r[1], r[2], y + h1, r[3], c, o); }, white = [0.98, 0.97, 0.95];
    const ow = 4, ao = u.shut ? 0 : u.ao, e0 = 0.65, e1 = u.last ? len - 0.65 : len + 0.35;
    // its walls: the one it shares with the shop before it, its end, its back
    if (u.gap) { WL(0.35, 0.35, 0.65, d - 4, 0, CLR, white); WL(0.35, d - 1, 0.65, d, 0, CLR, white); WL(0.35, d - 4, 0.65, d - 1, 3.2, CLR, white, { high: true }); } else WL(0.35, 0.35, 0.65, d, 0, CLR, white);
    if (u.last) WL(len - 0.65, 0.35, len - 0.35, d, 0, CLR, white);
    if (u.back) WL(0.65, d - 0.65, u.last ? len - 0.65 : len + 0.35, d - 0.35, 0, CLR, white);
    // over the front: the board with its sign
    const hd = [0.62, 0.64, 0.75], r0 = box(0.65, 0.3, u.last ? len - 0.65 : len + 0.35, 0.75); bx(w, 'mlPaint', r0[0], y + 3.2, r0[1], r0[2], y + CLR, r0[3], hd); const hc = stop(w, r0[0], y + 3.2, r0[1], r0[2], y + CLR, r0[3], 'stone', 'mlPaint'); void hc;
    const sx = f > 0 ? r0[2] + 0.06 : r0[0] - 0.06, mid = za + (u.shut ? len / 2 : ao + ow / 2), sw = Math.min(1.9, len * 0.3); sign(w, K.s, 'z', sx + f * 0.004, mid, y + 3.8, sw, f, on ? 1 : 0.3, 0.06); if (hsh(mid, xf, 226) < 0.5) stick(w, DEC.run, 'z', (f > 0 ? r0[2] : r0[0]) + f * 0.005, mid + (hsh(xf, mid, 227) - 0.5) * len * 0.6, y + CLR - 0.6, 1.7, 1.2, 0, f);
    if (!u.shut) { const a = r0[1] + 0.02, b = r0[3] - 0.02; strip(w, 'z', (f > 0 ? r0[2] : r0[0]) + f * 0.003, a, b, y + 3.24, y + 3.29, f, K.c, on ? 0.6 : 0.05); }
    if (u.shut) {
      // (down for good: the shutter, nothing behind it)
      const r = box(0.65, 0.42, u.last ? len - 0.65 : len + 0.35, u.back ? d - 0.35 : d); stop(w, r[0], y, r[1], r[2], y + CLR, r[3], 'metal', 'brSteel'); each(S, r[0], r[1], r[2], r[3], (i) => { S.wl[L][i] = 1; });
      roller(w.batch, MM(X(0.4), y, (r[1] + r[3]) / 2, 0, f * Math.PI / 2, 0), r[3] - r[1], 3.2, mul([1.2, 1.2, 1.2], 0.8 + 0.4 * hsh(za, xf, 228)), hsh(xf + L * 3, za, 229)); if (hsh(za, xf + L, 230) < 0.5) stick(w, hsh(za, xf + L, 231) < 0.35 ? DEC.tag : DEC.run, 'z', X(0.4) + f * 0.03, (r[1] + r[3]) / 2 + (hsh(xf, za, 232) - 0.5) * (len - 3), y + 1.6, 2.1, 2, 0, f); return;
    }
    light(S, L, Math.min(X(0.7), X(d)), za + 0.7, Math.max(X(0.7), X(d)), zb + (u.last ? -0.7 : 0.3), l); setFl(S, L, Math.min(X(0), X(d)), za, Math.max(X(0), X(d)), zb, K.fl); if (K.t) each(S, Math.min(X(0), X(d)), za, Math.max(X(0), X(d)), zb, (i) => S.tint[L].set(i, K.t));
    // its windows: a box of glass each side of the way in, its back shut
    for (const [a0, a1] of [[e0, ao], [ao + ow, e1]]) {
      if (a1 - a0 < 0.12) continue; if (a1 - a0 < 1.1) { WL(a0, 0.35, a1, 0.75, 0, 3.2, white); continue; }
      const r = box(a0, 0.35, a1, 1.3), bk = box(a0, 1.2, a1, 1.3), gx = f > 0 ? r[2] : r[0]; bx(w, 'mlPaint', r[0], y, r[1], r[2], y + 0.32, r[3], hd); bx(w, 'mlPaint', bk[0], y + 0.32, bk[1], bk[2], y + 3.2, bk[3], mul(PAL[(u.i * 3 + 2) % 10], 0.9 * l)); for (const z of [r[1], r[3] - 0.06]) bx(w, 'mlSteel', r[0], y + 0.32, z, r[2], y + 3.2, z + 0.06, [0.7, 0.7, 0.72], { uv: 1.2 });
      { const m = Math.max(1, Math.round((r[3] - r[1]) / 2.2)), g = (r[3] - r[1]) / m; for (let i = 0; i < m; i++) { const q = hsh(gx + i * 1.9, r[1] + L, 233), z0 = r[1] + i * g; if (pane(w, [gx, y + 0.32, z0 + 0.02], [0, 0, 1], [0, 1, 0], [f, 0, 0], g - 0.04, 2.88, q) === 2) lay(w, DEC.shards, gx + f * (0.35 + q * 0.3), y + 0.011 + i * 0.001, z0 + g / 2, 1.5, Math.min(1.9, g), q < 0.6 ? 0 : Math.PI); if (i) bx(w, 'mlSteel', Math.min(gx, gx - f * 0.05), y + 0.32, z0 - 0.025, Math.max(gx, gx - f * 0.05), y + 3.2, z0 + 0.025, [0.6, 0.57, 0.52], { uv: 1.2 }); } } pic2(w, on ? 'mlLamp' : 'mlPlas', r[0] + 0.2, r[1] + 0.2, r[2] - 0.2, r[3] - 0.2, y + 3.19, on ? mul(K.c, 0.7) : [0.08, 0.075, 0.065]);
      const n = Math.max(1, Math.floor((a1 - a0) / 0.95)); for (let i = 0; i < n; i++) { const pz = za + a0 + (i + 0.5) * (a1 - a0) / n, px = X(0.78); if (K.mid === 'rack' || K.s === 1 || hsh(px, pz, 51) < 0.3) figure(w, px, y + 0.32, pz, f * Math.PI / 2 + (hsh(px, pz, 52) - 0.5) * 0.7, Math.floor(hsh(px, pz, 53) * 97), l); else { const h = 0.4 + hsh(px, pz, 54) * 0.5; bx(w, 'mlPaint', px - 0.24, y + 0.32, pz - 0.24, px + 0.24, y + 0.32 + h, pz + 0.24, mul([0.56, 0.53, 0.47], l)); if (hsh(px, pz, 58) < 0.55) continue; goods(w, K.wall[0], 'z', px + f * 0.2, pz - 0.23, pz + 0.23, y + 0.32 + h, y + 0.62 + h, f, [l, l, l], hsh(px, pz, 55)); bx(w, 'mlPaint', px - 0.2, y + 0.32 + h, pz - 0.23, px + 0.195, y + 0.62 + h, pz + 0.23, mul(PAL[Math.floor(hsh(px, pz, 56) * 10)], 0.6 * l), { skip: 'b' }); } }
      if (a1 - a0 > 1.9) { const m = za + (a0 + a1) / 2; pic(w, 'mlPost', POST_UV(Math.floor(hsh(m, u.i, 57) * 8)), 'z', (f > 0 ? bk[0] : bk[2]) - f * 0.004, m - 0.7, m + 0.7, y + 0.75, y + 2.85, -f, [l, l, l]); }
      stop(w, r[0], y, r[1], r[2], y + 3.2, r[3], 'stone', 'mlGlass'); each(S, r[0], r[1], r[2], r[3], (i) => { S.wl[L][i] = 1; });
    }
    for (const a of [ao, ao + ow]) { const r = box(a - 0.05, 0.33, a + 0.05, 0.72); bx(w, 'mlSteel', r[0], y, r[1], r[2], y + 3.2, r[3], [0.58, 0.55, 0.50], { uv: 1.2 }); }
    take(S, L, Math.min(X(-1), X(2)), za + ao, Math.max(X(-1), X(2)), za + ao + ow);
    // inside: shelves along the back, stands down the middle, the till by the wall that has no way through
    const bk = u.back ? d - 0.66 : d - 0.01, sh = 2.1, put = (a0, b0, a1, b1, fn) => { const r = box(a0, b0, a1, b1); fn(r[0], r[1], r[2], r[3]); }, k = Math.floor(rng.next() * 100);
    if (K.mid !== 'cafe') { put(1.3, bk - 0.42, len - 0.9, bk, (a, b, c, e) => shelf(S, L, a, b, c, e, sh, K.wall, f)); }
    else { put(1.4, bk - 0.42, len - 1, bk, (a, b, c, e) => shelf(S, L, a, b, c, e, sh, [7, 6], f, [0.4, 0.3, 0.24])); put(1.6, bk - 2.3, len - 2.6, bk - 1.7, (a, b, c, e) => till(S, L, a, b, c, e, [0.42, 0.28, 0.2])); }
    if (K.mid !== 'cafe' && !u.gap && ao >= 2) put(0.75, 2.4, 1.35, 4.2, (a, b, c, e) => till(S, L, a, b, c, e)); else if (K.mid !== 'cafe' && !u.gapN && ao + ow <= len - 1) put(len - 0.4 - 0.6 - (u.last ? 0.35 : -0.25), 2.4, len - 0.4 - (u.last ? 0.35 : -0.25), 4.2, (a, b, c, e) => till(S, L, a, b, c, e));
    const b0 = 2.7, b1 = bk - 2.2, n = len >= 9 ? 2 : 1, as = n === 2 ? [len * 0.32, len * 0.7] : [len * 0.52];
    as.forEach((a, i) => {
      if (K.mid === 'cafe') { for (let b = b0 + 0.6; b < b1 - 0.6; b += 2.3) table(S, L, X(b), za + a, k + i + Math.round(b), 2); return; }
      if (b1 - b0 < 1.4) return;
      if (K.mid === 'rack') { const mb = (b0 + b1) / 2; rack(S, L, X(mb), za + a, b1 - b0 - 0.2, 'x'); } else if (K.mid === 'plants') { for (let b = b0 + 0.6; b < b1; b += 1.5) plant(S, L, X(b), za + a, 0.7, (Math.round(b) + i) % 2 === 0); }
      else if (K.mid === 'stand') put(a - 0.5, b0, a + 0.5, b1, (p, q, r, t) => stand(S, L, p, q, r, t, k)); else put(a - 0.4, b0, a + 0.4, b1, (p, q, r, t) => shelf(S, L, p, q, r, t, K.mid === 'high' ? 1.75 : 1.2, K.row));
    });
    // its lamps
    for (let b = 2; b < d - 0.8; b += 2.6) for (let a = 1.8; a < len - 0.8; a += 2.6) lamp(w, X(b), za + a, y + CLR, 0.14, 0.14, K.c, on && hsh(a, X(b) + za, 234) < 0.6 ? 1 : 0);
    if (S.lit && on) S.lit.push([X(d * 0.5), y + 3.4, za + len / 2, K.c, 0.8]); if (!on && hsh(xf, za, 235) < 0.55) torn(w, X(d * (0.45 + 0.2 * hsh(za, xf, 236))), za + len * 0.5 - 0.8, y + CLR - 0.002, L, null);
    if (hsh(za + 3, xf, 237) < 0.7) for (const q of [0, 1]) lay(w, [DEC.paper, DEC.dust, DEC.leaves][Math.floor(hsh(za + q, xf, 238) * 3)], X(1.9 + q * 2.2), y + 0.012 + q * 0.001, za + ao + 1 + 2 * hsh(xf, za + q, 239), 1.7, 1.7, q * 2 + za);
    S.shops.push({ L, x0: Math.min(X(1.5), X(bk - 0.6)), x1: Math.max(X(1.5), X(bk - 0.6)), z0: za + 0.8, z1: zb - 0.8, y });
  }
  // a row of shops with their fronts on the line xf, from z0 to z1
  function row(S, rng, L, xf, f, d, z0, z1, back, shutP) {
    let len = z1 - z0; if (len < 7) return; const n = Math.max(1, Math.round(len / 9)), US = []; let z = z0;
    for (let i = 0; i < n; i++) { const e = Math.round(z0 + (z1 - z0) * (i + 1) / n), q = e - z; US.push({ L, xf, f, za: z, len: q, d, back, last: i === n - 1, i: pickShop(S, rng), shut: rng.chance(shutP), dim: rng.chance(0.18), ao: rng.int(q > 7 ? 1 : 1, q - 5) }); z = e; }
    if (US.every((u) => u.shut)) US[rng.int(0, n - 1)].shut = false;
    for (let i = 1; i < n; i++) if (!US[i].shut && !US[i - 1].shut && rng.chance(0.6)) { US[i].gap = true; US[i - 1].gapN = true; }
    for (const u of US) shop(S, rng, u);
    // (the blank walls at the row's two ends)
    const x0 = Math.min(xf, xf - f * d), x1 = Math.max(xf, xf - f * d); for (const [at, n1] of [[z0 + 0.35, -1], [z1 - 0.35, 1]]) if (d >= 6) vitrine(S, L, at, x0 + 0.75, x1 - 0.75, n1);
  }
  const pickShop = (S, rng) => { if (!S.bag || !S.bag.length) S.bag = rng.shuffle(SHOPS.map((q, i) => i)) || SHOPS.map((q, i) => i); return S.bag.pop(); };
  // a long show window out of a blank end wall (its face at z = at, looking along n): a foot, a coloured back, figures under a lamp, glass
  function vitrine(S, L, at, x0, x1, n) {
    const w = S.w, y = L * FH, d = 0.62, z0 = Math.min(at, at + n * d), z1 = Math.max(at, at + n * d), gz = at + n * d, k = Math.floor(hsh(at, x0, 91 + L) * 10), hd = [0.62, 0.64, 0.75], st = [0.55, 0.52, 0.47], m = (x0 + x1) / 2, on = hsh(at * 1.7, x0 + L * 3, 144) < 0.2, l = on ? 1 : 0.85, WL = [0.8, 0.74, 0.62];
    bx(w, 'mlPaint', x0, y, z0, x1, y + 0.32, z1, hd); bx(w, 'mlPaint', x0, y + 3.2, z0, x1, y + 3.95, z1, hd); bx(w, 'mlPaint', x0 + 0.06, y + 0.32, Math.min(at, at + n * 0.04), x1 - 0.06, y + 3.2, Math.max(at, at + n * 0.04), mul(PAL[k], 0.8));
    for (const x of [x0, m - 0.03, x1 - 0.06]) bx(w, 'mlSteel', x, y + 0.32, z0, x + 0.06, y + 3.2, z1, st, { uv: 1.2 });
    const g = n > 0 ? [x0, x1] : [x1, x0]; for (const [p, e] of [[x0 + 0.06, m - 0.03], [m + 0.03, x1 - 0.06]]) { const q = hsh(p, at + L, 240); if (pane(w, [p, y + 0.32, gz], [1, 0, 0], [0, 1, 0], [0, 0, n], e - p, 2.88, q) === 2) lay(w, DEC.shards, (p + e) / 2, y + 0.011, gz + n * 0.5, Math.min(2.2, e - p), 1.4, 0); } pic2(w, on ? 'mlLamp' : 'mlPlas', x0 + 0.2, at + n * 0.34 - 0.12, x1 - 0.2, at + n * 0.34 + 0.12, y + 3.19, on ? WL : [0.08, 0.075, 0.07]); void g;
    strip(w, 'x', gz + n * 0.003, x0 + 0.02, x1 - 0.02, y + 3.24, y + 3.29, n, WL, on ? 0.6 : 0.04); const q = Math.max(2, Math.floor((x1 - x0) / 1.15)); for (let i = 0; i < q; i++) { const x = x0 + (i + 0.5) * (x1 - x0) / q; if (Math.abs(x - m) > 0.2) figure(w, x, y + 0.32, at + n * 0.33, (n > 0 ? 0 : Math.PI) + (hsh(x, at, 92) - 0.5) * 0.8, Math.floor(hsh(x, at, 93 + L) * 97), on ? 0.95 : 0.8); }
    sign(w, [0, 1, 4, 10][k % 4], 'x', gz + n * 0.05, m, y + 3.62, 1.7, n, on ? 1 : 0.22, 0.05); stop(w, x0, y, z0, x1, y + 3.95, z1, 'stone', 'mlGlass');
  }
  // a big sheet in a steel frame on a wall, lit from behind (k0 -1: the frame alone, its lamp out). sc: how big
  function poster(S, L, ax, at, mid, n, k0, y0, sc) {
    const w = S.w, e = sc || 1, y = y0 ?? L * FH + 0.8, k = k0 ?? Math.floor(hsh(at, mid, 61 + L) * 8), a = mid - 0.95 * e, b = mid + 0.95 * e, h = 2.85 * e, lo = (d) => Math.min(at, at + n * d), hi = (d) => Math.max(at, at + n * d), st = [0.55, 0.52, 0.47], q = hsh(mid, at + y, 241);
    if (ax === 'x') bx(w, 'mlSteel', a - 0.06, y - 0.06, lo(0.045), b + 0.06, y + h + 0.06, hi(0.045), st, { uv: 1.2 }); else bx(w, 'mlSteel', lo(0.045), y - 0.06, a - 0.06, hi(0.045), y + h + 0.06, b + 0.06, st, { uv: 1.2 });
    pic(w, 'mlPlas', UV4, ax, at + n * 0.05, a, b, y, y + h, n, [0.13, 0.12, 0.10]); if (k >= 0 && q > 0.3) paper(w, postK(q), POST_UV(k), ax, at + n * 0.058, mid, y + h / 2 - (q > 0.8 ? 0.1 : 0), 1.86 * e, h * 0.98, q > 0.8 ? 0.05 : 0, n, [0.8, 0.8, 0.8]); if (q < 0.62) stick(w, DEC.web, ax, at + n * 0.064, mid + (q - 0.3) * e, y + h * (0.3 + q * 0.6), 1.5 * e, 1.5 * e, q * 9, n);
  }
  // (a sheet whose lamp still burns behind it: one in twelve)
  const postK = (q) => (q > 0.45 && q < 0.53 ? 'mlPostLit' : 'mlPost');
  // a sheet of paper stuck on a wall a little askew (at: the wall, n: which way it looks), or lying on the floor
  function paper(w, mk, uv, ax, at, mid, y, wd, ht, rot, n, c) {
    const fl = (ax === 'x') === (n > 0) ? 1 : -1, co = Math.cos(rot), si = Math.sin(rot), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const a = u * wd / 2, b = v * ht / 2, e = (a * co - b * si) * fl + mid, f = a * si + b * co + y; return ax === 'x' ? [e, f, at] : [at, f, e]; });
    quad(w.batch._grp(mk), q, ax === 'x' ? [0, 0, n] : [n, 0, 0], uv, c);
  }
  const flat = (w, mk, uv, x, y, z, wd, ht, rot, c) => { const co = Math.cos(rot), si = Math.sin(rot); quad(w.batch._grp(mk), [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, v]) => { const a = u * wd / 2, b = v * ht / 2; return [x + a * co - b * si, y, z + a * si + b * co]; }), [0, 1, 0], uv, c); };
  // what hangs and stands flat along a bare wall from a to b: sheets large and small, no two alike side by side, a door for the staff, a hose behind
  // a red lid, a grille, papers stuck up by hand, a frame with nothing in it. Nothing more than a hand deep: nobody is stopped by it
  function wallBits(S, ax, at, a, b, n) {
    const w = S.w, h = (k, q) => hsh(at * 3 + k * 7.1, a + q, 150), box = (mk, u0, y0, u1, y1, d, c, o) => (ax === 'x' ? bx(w, mk, u0, y0, Math.min(at, at + n * d), u1, y1, Math.max(at, at + n * d), c, o) : bx(w, mk, Math.min(at, at + n * d), y0, u0, Math.max(at, at + n * d), y1, u1, c, o));
    let u = a + 0.5 + h(0, 1) * 1.2, was = -1, pk = Math.floor(h(0, 2) * 8);
    for (let i = 0; i < 14; i++) {
      let t = Math.floor(h(i, 3) * 7); if (t === was) t = (t + 3) % 7; was = t; pk = (pk + 1 + Math.floor(h(i, 4) * 3)) % 8; const wd = [2.0, 1.4, 1.5, 1.25, 0.8, 1.6, 2.0][t], m = u + wd / 2; if (u + wd > b - 0.3) break;
      if (t === 0) poster(S, 0, ax, at, m, n, pk, 0.8 + h(i, 5) * 0.25); else if (t === 1) poster(S, 0, ax, at, m, n, pk, 1.25 + h(i, 5) * 0.5, 0.66); else if (t === 6) poster(S, 0, ax, at, m, n, -1, 0.85);
      else if (t === 2) for (let k = 0; k < 4; k++) paper(w, 'mlPost', POST_UV((pk + k * (1 + (i % 2))) % 8), ax, at + n * (0.006 + k * 0.002), m - 0.55 + k * 0.36, 1.45 + h(i, 6 + k) * 0.55, 0.34, 0.5, (h(i, 10 + k) - 0.5) * 0.3, n, [0.72, 0.71, 0.68]);
      else if (t === 3) { box('mlSteel', m - 0.6, 0, m + 0.6, 2.24, 0.05, [0.5, 0.51, 0.54], { uv: 1.2 }); box('mlPaint', m - 0.52, 0.01, m + 0.52, 2.16, 0.065, [0.46, 0.49, 0.50]); box('mlSteel', m + 0.34, 0.98, m + 0.44, 1.14, 0.1, [0.8, 0.8, 0.82], { uv: 1.2 }); box('mlSteel', m - 0.5, 0.03, m + 0.5, 0.28, 0.068, [0.42, 0.42, 0.44], { uv: 1.2 }); box('mlPlas', m - 0.14, 1.62, m + 0.14, 1.86, 0.069, [0.72, 0.60, 0.16]); box('mlPaint', m - 0.2, 2.34, m + 0.2, 2.5, 0.07, [0.3, 0.3, 0.31]); pic(w, h(i, 30) < 0.25 ? 'mlFlick' : 'mlPlas', UV4, ax, at + n * 0.072, m - 0.17, m + 0.17, 2.37, 2.47, n, h(i, 30) < 0.25 ? [0.5, 0.1, 0.06] : [0.1, 0.03, 0.025]); }
      else if (t === 4) { box('mlPaint', m - 0.4, 0.62, m + 0.4, 1.72, 0.07, [0.56, 0.09, 0.08]); box('mlSteel', m - 0.34, 1.1, m + 0.34, 1.64, 0.075, [0.42, 0.43, 0.46], { uv: 1.2 }); box('mlPlas', m + 0.2, 0.84, m + 0.28, 1.0, 0.1, [0.1, 0.1, 0.1]); box('mlGloss', m - 0.09, 1.86, m + 0.09, 2.04, 0.06, [0.7, 0.06, 0.05]); }
      else { box('mlSteel', m - 0.8, 2.5, m + 0.8, 3.3, 0.04, [0.5, 0.51, 0.53], { uv: 1.2 }); for (let k = 0; k < 9; k++) box('mlPlas', m - 0.72, 2.57 + k * 0.077, m + 0.72, 2.6 + k * 0.077, 0.044, [0.06, 0.06, 0.065]); }
      u += wd + 0.9 + h(i, 20) * h(i, 21) * 5;
    }
  }
  // sheets of cloth on the wall over them: some, of more than one size and height
  function highSheets(w, ax, at, a, b, y, n, okAt) { let pk = Math.floor(hsh(at, a + y, 160) * 8); for (let u = a + 2 + hsh(at, a, 161) * 3, i = 0; u < b - 2; i++, u += 4.5 + hsh(u, at, 162) * 9) { const e = [1, 0.62, 1.12, 0.8][Math.floor(hsh(u, at, 163) * 4)], y0 = y + hsh(u, at, 164) * (y < 9 ? 2.6 : 1.2) + (e < 0.7 ? 0.8 : 0); pk = (pk + 1 + (i % 3)) % 8; if (hsh(u, at, 165) < 0.5 || okAt && !okAt(u)) continue; paper(w, 'mlPost', POST_UV(pk), ax, at + n * 0.03, u, y0 + 2.1 * e, 2.8 * e, 4.2 * e, hsh(u, at, 166) < 0.3 ? (hsh(u, at, 167) - 0.5) * 0.22 : 0, n, [0.85, 0.85, 0.85]); } }
  // what people let fall: leaflets, receipts, scraps and leaves, flat on the floor (drawn only)
  function fallen(S, L, x0, z0, x1, z1, n, k, festive) {
    const w = S.w, y = L * FH;
    for (let i = 0; i < n; i++) {
      const g = hsh(i, k, 170), x = x0 + hsh(i, k, 171) * (x1 - x0), z = z0 + hsh(i, k, 172) * (z1 - z0), c = Math.min(S.D - 1, Math.floor(z)) * S.W + Math.min(S.W - 1, Math.floor(x)); if (S.wl[L][c] || !S.fl[L][c] || (S.ml && S.ml.ways.some((q) => x > q.x0 - 0.5 && x < q.x1 + 0.5 && z > q.z0 - 0.4 && z < q.z1 + 0.4))) continue;
      const r = hsh(i, k, 173) * 6.283, t = hsh(i, k, 174), yy = y + 0.006 + (i % 9) * 0.0006, P0 = PAL[Math.floor(t * 10)];
      // (every third is a patch: dust and crumbs, sodden papers, leaves that blew in, glass - wholly on the floor, and off all that moves)
      if (i % 3 === 0) { const s = 1.1 + t * 1.1, e = s * 0.72, clear = [[-e, -e], [e, -e], [e, e], [-e, e]].every(([p, q]) => { const X = Math.floor(x + p), Z = Math.floor(z + q); return X >= 0 && Z >= 0 && X < S.W && Z < S.D && S.fl[L][Z * S.W + X] && !S.wl[L][Z * S.W + X]; }) && !(S.ml && S.ml.ways.some((q) => x > q.x0 - e - 0.3 && x < q.x1 + e + 0.3 && z > q.z0 - e - 0.3 && z < q.z1 + e + 0.3)); if (clear) lay(w, [DEC.dust, DEC.paper, DEC.paper, DEC.dust, DEC.shards, DEC.leaves, DEC.paper][Math.floor(g * 7)], x, yy + 0.005, z, s, s, r); continue; }
      if (g < (festive ? 0.12 : 0.5)) flat(w, 'mlPost', POST_UV(Math.floor(t * 8)), x, yy, z, 0.26, 0.38, r, [0.75, 0.72, 0.64]);
      else if (g < (festive ? 0.2 : 0.8)) flat(w, 'mlPlas', UV4, x, yy, z, 0.07, 0.16 + t * 0.14, r, [0.62, 0.61, 0.58]);
      else if (!festive) flat(w, 'mlLeaf', UV4, x, yy, z, 0.05 + t * 0.05, 0.18, r, [0.20, 0.17, 0.07]);
      else if (g < 0.86) for (let j = 0; j < 5; j++) { const a = j * 2.4 + r, d = 0.15 + hsh(i, j, 175) * 0.55, s = 0.035 + hsh(j, i, 176) * 0.04; flat(w, 'mlPlas', UV4, x + Math.cos(a) * d, yy, z + Math.sin(a) * d, s, s * 1.3, a, mul(PAL[(Math.floor(t * 10) + j * 3) % 10], 0.9)); }
      else if (g < 0.94) { const m = MM(x, y + 0.01, z, 0, r, 0).scale(V(0.17, 0.022, 0.13)); w.batch.geo('mlGloss', ball(), m, { tint: mul(P0, 0.8) }); w.batch.geo('mlGloss', ball(), MM(x + Math.cos(r) * 0.19, y + 0.008, z - Math.sin(r) * 0.19, 0, r, 0).scale(V(0.05, 0.012, 0.02)), { tint: mul(P0, 0.6) }); }
      else { let px = x, pz = z, a = r; for (let j = 0; j < 7; j++) { flat(w, 'mlPlas', UV4, px + Math.cos(a) * 0.11, yy, pz + Math.sin(a) * 0.11, 0.24, 0.035, a, mul(P0, j % 2 ? 0.75 : 0.95)); px += Math.cos(a) * 0.22; pz += Math.sin(a) * 0.22; a += (hsh(i, j, 177) - 0.35) * 1.3; } }
    }
  }

  // ---------------------------------------------------------------- the square: a fountain, and where to eat round it
  function fountain(S, cx, cz) {
    const w = S.w, R = 3.6, t = 0.5, h = 0.5, st = [0.55, 0.54, 0.47], B = w.batch;
    for (const [x0, z0, x1, z1] of [[-R, -R, R, -R + t], [-R, R - t, R, R], [-R, -R + t, -R + t, R - t], [R - t, -R + t, R, R - t]]) { bx(w, 'mlDark', cx + x0, 0, cz + z0, cx + x1, h, cz + z1, [1.9, 1.85, 1.7], { uv: 2.4 }); stop(w, cx + x0, 0, cz + z0, cx + x1, h, cz + z1, 'stone', 'mlDark'); }
    const i = R - t, G0 = B._grp('mlDark'); quad(G0, [[cx - i, 0.03, cz + i], [cx + i, 0.03, cz + i], [cx + i, 0.03, cz - i], [cx - i, 0.03, cz - i]], [0, 1, 0], [[0, 0], [2.6, 0], [2.6, 2.6], [0, 2.6]], [0.8, 0.85, 0.6]); quad(B._grp('mlWater'), [[cx - i, 0.17, cz + i], [cx + i, 0.17, cz + i], [cx + i, 0.17, cz - i], [cx - i, 0.17, cz - i]], [0, 1, 0], UV4, [1, 1, 1]);
    // (low brown water, leaves and scum on it; the stone cracked and green)
    for (let q = 0; q < 5; q++) lay(w, q % 2 ? DEC.moss : DEC.leaves, cx + (hsh(q, cx, 242) - 0.5) * 3.9, 0.178 + q * 0.001, cz + (hsh(q, cz, 243) - 0.5) * 3.9, 1.9, 1.9, q * 2); for (const s of [-1, 1]) { stick(w, DEC.crack, 'x', cz + s * (R + 0.006), cx + s * 1.3, 0.26, 0.9, 0.5, 0, s); stick(w, DEC.run, 'z', cx + s * (R + 0.006), cz - s * 1.1, 0.25, 1.6, 0.5, 0, s); tuft(w, cx + s * (R + 0.12), 0, cz + s * 2.1, 0.6, 0.4); tuft(w, cx - s * 1.7, 0, cz + s * (R + 0.14), 0.5, 0.7); }
    // (three basins one over another, the water falling from each)
    const seg = 32; for (const [y0, y1, r0, r1] of [[0.03, 1.1, 0.34, 0.24], [1.24, 1.95, 0.2, 0.15], [2.07, 2.5, 0.1, 0.07]]) B.geo('mlPaint', lathe('mlFo' + y0, [[r0, y0], [r0 * 0.7, y0 + 0.1], [r1 * 0.8, y1 - 0.1], [r1, y1]], seg), MM(cx, 0, cz), { tint: st });
    for (const [y, r] of [[1.1, 1.35], [1.95, 0.8]]) { B.geo('mlPaint', lathe('mlFb' + y, [[0.1, 0], [r * 0.7, 0.03], [r, 0.14], [r + 0.03, 0.17], [r - 0.04, 0.17], [r * 0.66, 0.07], [0, 0.06]], seg), MM(cx, y, cz), { tint: st }); B.geo('mlWater', lathe('mlFw' + y, [[0, 0.1], [r * 0.8, 0.1]], seg), MM(cx, y, cz), { tint: [1, 1, 1] }); }
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6 + 0.26; B.geo('mlPlas', gk('mlFl', () => new THREE.CylinderGeometry(0.12, 0.12, 0.03, 12)), MM(cx + Math.cos(a) * 2.5, 0.05, cz + Math.sin(a) * 2.5), { tint: [0.1, 0.1, 0.09] }); } for (const s of [0, 1.57, 3.5]) { const g = B._grp('mlVine'), x = cx + Math.cos(s) * 1.33, z = cz + Math.sin(s) * 1.33, p = -Math.sin(s) * 0.3, q = Math.cos(s) * 0.3; quad(g, [[x - p, 0.35, z - q], [x + p, 0.35, z + q], [x + p, 1.28, z + q], [x - p, 1.28, z - q]], [Math.cos(s), 0.2, Math.sin(s)], DUV(DEC.vine), [1, 1, 1]); }
    w.roundCollider(cx, cz, 0.34, 0, 2.5, { surf: 'stone' }).forEach((c) => { c.vis = true; c.noFire = true; }); for (const [y, r] of [[1.13, 1.36], [1.98, 0.81]]) w.roundCollider(cx, cz, r, y, y + 0.14, { surf: 'stone' }).forEach((c) => { c.vis = true; c.noFire = true; c.navIgnore = true; });
    if (G.Fields) G.Fields.add(w, 'water', cx - i, cz - i, cx + i, cz + i, { y: 0.34 }); w.addLight(cx, 1.6, cz, { flame: 0, emit: false, steady: true, intensity: 3.2, range: 10, color: '#9fb8dc', prio: 1.1 });
    take(S, 0, cx - R, cz - R, cx + R, cz + R); each(S, cx - R - 1, cz - R - 1, cx + R + 1, cz + R + 1, (k) => { S.fl[0][k] = 2; });
  }
  // a line of kitchens against a wall at z, from x0 to x1, looking to n: a counter to order at, the bill of fare lit over it
  function kitchens(S, rng, x0, x1, z, n) {
    const w = S.w, k = Math.max(1, Math.round((x1 - x0) / 4.6)), KS = [12, 13, 14, 15]; rng.shuffle(KS);
    for (let i = 0; i < k; i++) {
      const a = x0 + (x1 - x0) * i / k + 0.1, b = x0 + (x1 - x0) * (i + 1) / k - 0.1, zz = (u, v) => [Math.min(z + n * u, z + n * v), Math.max(z + n * u, z + n * v)], q = (mk, u, v, y0, y1, xa, xb, c, o) => { const [p, r] = zz(u, v); bx(w, mk, xa, y0, p, xb, y1, r, c, o); }, c = PAL[(KS[i % 4] * 3) % 10];
      q('mlPaint', 0, 0.12, 0, 4.2, a, b, mul(c, 0.8)); q('mlPaint', 1.5, 2.2, 0, 1.0, a, b, mul(c, 1), { g: 0.3 }); q('mlGloss', 1.44, 2.28, 1.0, 1.05, a, b, [0.44, 0.42, 0.36]); q('mlSteel', 0.12, 0.8, 0, 0.92, a, b, [0.62, 0.58, 0.52], { uv: 1.2 }); lay(w, DEC.dust, (a + b) / 2, 1.056, z + n * 1.86, 1.5, 0.8, 0); q('mlPaint', 0.12, 2.0, 2.75, 3.85, a, b, mul(c, 0.7)); goods(w, 7, 'x', z + n * 0.124, a + 0.2, b - 0.2, 1.35, 1.8, n, [0.9, 0.9, 0.9], i * 0.31);
      sign(w, KS[i % 4], 'x', z + n * 2.03, (a + b) / 2, 3.3, 2.0, n, 1, 0.025); for (const e of [-1, 1]) pic(w, 'mlGoods', [[0.1 * i, 0.001], [0.1 * i + 0.16, 0.001], [0.1 * i + 0.16, 0.124], [0.1 * i, 0.124]], 'x', z + n * 2.004, (a + b) / 2 + e * 1.62 - 0.45, (a + b) / 2 + e * 1.62 + 0.45, 2.98, 3.6, n, [0.7, 0.68, 0.6]); const kl = hsh(a, z, 244) < 0.3; pic2(w, kl ? 'mlLamp' : 'mlPlas', a + 0.3, Math.min(z + n * 0.6, z + n * 1.4), b - 0.3, Math.max(z + n * 0.6, z + n * 1.4), 2.745, kl ? [0.8, 0.68, 0.5] : [0.09, 0.085, 0.07]);
      for (const xx of [a, b - 0.1]) q('mlPaint', 0.12, 2.0, 0, 2.75, xx, xx + 0.1, mul(c, 0.7)); bx(w, 'mlPlas', a + 0.5, 1.05, Math.min(z + n * 1.6, z + n * 1.95), a + 0.85, 1.35, Math.max(z + n * 1.6, z + n * 1.95), [0.13, 0.13, 0.14]); for (let j = 0; j < 3; j++) bx(w, 'mlPlas', b - 1.6 + j * 0.45, 1.05, Math.min(z + n * 1.65, z + n * 1.95), b - 1.25 + j * 0.45, 1.07 + j * 0.02, Math.max(z + n * 1.65, z + n * 1.95), [0.5, 0.28, 0.2]);
      const [p, r] = zz(0, 2.28); stop(w, a - 0.1, 0, p, b + 0.1, 1.05, r, 'wood', 'mlPaint'); const [p2, r2] = zz(0, 2.0); stop(w, a - 0.1, 2.75, p2, b + 0.1, 3.85, r2, 'wood', 'mlPaint').navIgnore = true; for (const xx of [a, b - 0.1]) stop(w, xx, 1.05, p2, xx + 0.1, 2.75, r2, 'wood', 'mlPaint'); const [p3, r3] = zz(0, 0.12); stop(w, a, 1.05, p3, b, 4.2, r3, 'wood', 'mlPaint');
      const [p4, r4] = zz(0, 2.3); each(S, a, p4, b, r4, (j) => { S.busy[0][j] = 1; S.wl[0][j] = 1; });
    }
    const [p5, r5] = n > 0 ? [z, z + 4.5] : [z - 4.5, z]; take(S, 0, x0, p5, x1, r5);
  }

  // ---------------------------------------------------------------- the ways out, and in
  // fn with nothing drawn (as the backrooms do it): the shared gate builder lays its boxes and its rules, and draws into nothing
  const SILENT = new Proxy({}, { get: () => noop });
  function silent(w, fn) {
    const b = w.batch, df = w.deferred, vb = w.visBoxes.length, pv = w.paved ? w.paved.length : 0, ind = w.indoor, nd = LG._noDress; w.batch = SILENT; w.deferred = []; w.indoor = true; LG._noDress = true;
    try { fn(); return w.deferred; } finally { w.batch = b; w.deferred = df; w.visBoxes.length = vb; if (w.paved) w.paved.length = pv; if (ind === undefined) delete w.indoor; else w.indoor = ind; LG._noDress = nd; delete w._mason; }
  }
  // a way through a wall: a deep portal of steel, a line of light round its mouth, a lit board over it
  function portal(w, x, z, hw, h, n, o) {
    const B = w.batch, c = [0.9, 0.92, 0.95], q = (mk, a, y0, b, y1, d0, d1, t, e) => bx(w, mk, x + a, y0, Math.min(z + n * d0, z + n * d1), x + b, y1, Math.max(z + n * d0, z + n * d1), t, e);
    for (const s of [-1, 1]) { q('mlSteel', Math.min(s * hw, s * (hw + 0.55)), 0, Math.max(s * hw, s * (hw + 0.55)), h + 0.55, 0, 0.35, c, { uv: 1.2, g: 0.5 }); q('mlLamp', Math.min(s * (hw + 0.02), s * (hw + 0.09)), 0.1, Math.max(s * (hw + 0.02), s * (hw + 0.09)), h + 0.02, 0.35, 0.36, o.lit); }
    q('mlSteel', -hw, h, hw, h + 0.55, 0, 0.35, c, { uv: 1.2 }); q('mlLamp', -hw - 0.09, h + 0.02, hw + 0.09, h + 0.09, 0.35, 0.36, o.lit); void B;
  }
  function gates(S, rng, h, o) {
    const w = S.w, { W, D } = S, n0 = w.colliders.length, got = silent(w, () => H.perimeter(w, rng, W, D, Object.assign({ beams: 0, walls: false, stub: 0, h: Math.max(8, h + 1) }, o)));
    const cx = W / 2, ex = w.exits.slice(), keep = [];
    // (the shared frame is stone of 1.6 m either side, up to 8.9 m: here a steel portal; its boxes of the front are set to what is drawn)
    for (let i = n0; i < w.colliders.length; i++) { const c = w.colliders[i]; c.vis = true; c.noFire = true; if (c.surf === 'stone') c.mk = 'mlWall'; keep.push(c); }
    const drop = (g, z0, z1) => { for (const c of keep) if (c.alive && c.tag === undefined && c.surf === 'stone' && c.x1 > g - 4.8 && c.x0 < g + 4.8 && c.z0 > z0 && c.z1 < z1) c.alive = false; };
    for (const e of ex) { drop(e.x, -0.2, 1.6); for (const s of [-1, 1]) stop(w, Math.min(e.x + s * 2.5, e.x + s * 3.05), 0, 0, Math.max(e.x + s * 2.5, e.x + s * 3.05), DOOR + 0.55, 0.35, 'metal', 'mlSteel'); stop(w, e.x - 2.5, DOOR, 0, e.x + 2.5, DOOR + 0.55, 0.35, 'metal', 'mlSteel').navIgnore = true; stop(w, e.x - 2.5, DOOR, -12, e.x + 2.5, Math.max(h, DOOR + 0.6) + 1, 0).navIgnore = true; }
    drop(cx, D - 1.6, D + 0.3); if (!w.arrCove) { for (const s of [-1, 1]) stop(w, Math.min(cx + s * 2.5, cx + s * 3.05), 0, D - 0.35, Math.max(cx + s * 2.5, cx + s * 3.05), DOOR + 0.55, D, 'metal', 'mlSteel'); stop(w, cx - 2.5, DOOR, D - 0.35, cx + 2.5, DOOR + 0.55, D, 'metal', 'mlSteel').navIgnore = true; stop(w, cx - 2.5, 0, D - 0.06, cx + 2.5, DOOR, D + 3, 'metal', 'brSteel'); }
    // (the lift's gate is taller, and its veil stands a little way out of the wall: a deep portal of steel holds it)
    else { for (const s of [-1, 1]) stop(w, Math.min(cx + s * 2.6, cx + s * 3.3), 0, D - 0.75, Math.max(cx + s * 2.6, cx + s * 3.3), 7.85, D, 'metal', 'mlSteel'); stop(w, cx - 2.6, 7.2, D - 0.75, cx + 2.6, 7.85, D, 'metal', 'mlSteel').navIgnore = true; }
    S.shut = () => {
      for (const e of ex) {
        portal(w, e.x, 0, 2.5, DOOR, 1, { lit: [0.35, 1, 0.62] });
        // (the lane behind it)
        const g = [e.x - 2.5, e.x + 2.5]; quad(w.batch._grp('mlTile'), [[g[0], 0, 0], [g[1], 0, 0], [g[1], 0, -12], [g[0], 0, -12]], [0, 1, 0], [[0, 0], [2, 0], [2, 5], [0, 5]], [0.8, 0.8, 0.8]); quad(w.batch._grp('mlCeil'), [[g[0], DOOR, 0], [g[1], DOOR, 0], [g[1], DOOR, -12], [g[0], DOOR, -12]], [0, -1, 0], [[0, 0], [2, 0], [2, 5], [0, 5]], [0.8, 0.8, 0.8]);
        face(w, 'mlWall', 'z', g[0], -12, 0, 0, DOOR, 1, 2.4, [0.82, 0.82, 0.82]); face(w, 'mlWall', 'z', g[1], -12, 0, 0, DOOR, -1, 2.4, [0.82, 0.82, 0.82]); face(w, 'mlWall', 'x', -12, g[0], g[1], 0, DOOR, 1, 2.4, [0.6, 0.6, 0.6]); for (const z of [-3, -8]) pic2(w, z < -5 ? 'mlFlick' : 'mlLamp', e.x - 1, z - 0.2, e.x + 1, z + 0.2, DOOR - 0.01, [1, 0.96, 0.88]);
      }
      if (!w.arrCove) { portal(w, cx, D, 2.5, DOOR, -1, { lit: [1, 0.94, 0.82] }); roller(w.batch, MM(cx, 0, D - 0.07, 0, Math.PI, 0), 5.0, DOOR, [1.5, 1.5, 1.5], 0.6); }
      else { for (const s of [-1, 1]) { bx(w, 'mlSteel', Math.min(cx + s * 2.6, cx + s * 3.3), 0, D - 0.75, Math.max(cx + s * 2.6, cx + s * 3.3), 7.85, D, [0.9, 0.92, 0.96]); bx(w, 'mlLamp', Math.min(cx + s * 2.64, cx + s * 2.7), 0.3, D - 0.765, Math.max(cx + s * 2.64, cx + s * 2.7), 7.1, D - 0.75, [1, 0.94, 0.82]); } bx(w, 'mlSteel', cx - 2.6, 7.2, D - 0.75, cx + 2.6, 7.85, D, [0.9, 0.92, 0.96]); }
      w.deferred.push((grp) => {
        const tmp = new THREE.Group(); for (const f of got) f(tmp);
        ex.forEach((e) => { const pc = e.portcullis; if (!pc) return; while (pc.children.length) pc.remove(pc.children[0]); const B = new G.Batch(); BF.shutter(B, MM(0, 0, 0), 5.0, DOOR + 0.02, [1.15, 1.2, 1.28]); B.build(w.mats, pc, true, null); grp.add(pc); if (e.glow) { e.glow.scale.y = DOOR / 6; e.glow.position.y = DOOR / 2; grp.add(e.glow); } });
      });
    };
    return ex;
  }
  // the walls that close a place of W by D: 3 m of them, the gates left open (and the south's where the way in is); drawn from inside
  function bounds(S, h, gxs, o) {
    const { w, W, D } = S, t = 3, y1 = h + 1; o = o || {}; stop(w, -t, -1, -t, 0, y1, D + t); stop(w, W, -1, -t, W + t, y1, D + t);
    let x = 0; for (const g of gxs) { stop(w, x, -1, -t, g - 2.5, y1, 0); x = g + 2.5; } stop(w, x, -1, -t, W, y1, 0); const cut = w.arrCove ? 2.6 : 2.5; stop(w, 0, -1, D, W / 2 - (w.arrCove ? 4.6 : 2.5), y1, D + t); stop(w, W / 2 + (w.arrCove ? 4.6 : 2.5), -1, D, W, y1, D + t);
    // (tiles as high as the shops, a line of light, warm paint over it)
    const c = [1, 1, 1], M = 5, tan = [0.56, 0.585, 0.68], skin = (ax, at, a, b, y0, y1, n, ft) => {
      const o = ft === 0 ? { foot: 0 } : null; if (y0 < M) face(w, 'mlWall', ax, at, a, b, y0, Math.min(M, y1), n, 2.4, c, o); if (y1 <= M) return; face(w, 'mlPaint', ax, at, a, b, Math.max(M, y0), y1, n, 2, tan, { foot: 0 });
      if (y0 < M) { strip(w, ax, at + n * 0.006, a, b, M - 0.05, M + 0.05, n, [1, 0.9, 0.72], 0.12); if (ft !== 0) { scars(w, ax, at, a, b, 0, M - 0.1, n, 0.8); if (y1 > 9) scars(w, ax, at, a, b, M + 0.1, Math.min(y1 - 0.4, M + 5), n, 0.6); } }
    };
    skin('z', 0, 0, D, 0, h, 1); skin('z', W, 0, D, 0, h, -1);
    x = 0; for (const g of gxs) { skin('x', 0, x, g - 2.5, 0, h, 1); skin('x', 0, g - 2.5, g + 2.5, DOOR, h, 1, 0); x = g + 2.5; } skin('x', 0, x, W, 0, h, 1);
    if (!o.noSouth) { skin('x', D, 0, W / 2 - cut, 0, h, -1); skin('x', D, W / 2 + cut, W, 0, h, -1); skin('x', D, W / 2 - cut, W / 2 + cut, w.arrCove ? 7.2 : DOOR, h, -1, 0); }
    // (sheets a storey tall over the ways out, where no floor runs up to the wall)
    if (h > 11) highSheets(w, 'x', 0, 0, W, 6.5, 1, (u) => { for (let L = 1; L < S.fl.length; L++) for (let q = Math.floor(u) - 2; q < u + 2; q++) if (q >= 0 && q < W && S.fl[L][q]) return false; return true; });
  }

  // the glass roof: the night over it, steel ribs, a deep frame every eighth metre
  function glassRoof(w, x0, z0, x1, z1, y, okAt) {
    const g = w.batch._grp('mlSky'), W = x1 - x0, D = z1 - z0; quad(g, [[x0, y + 1.0, z0], [x1, y + 1.0, z0], [x1, y + 1.0, z1], [x0, y + 1.0, z1]], [0, -1, 0], [[0, 0], [W / 40, 0], [W / 40, D / 40], [0, D / 40]], [1, 1, 1]);
    const st = [0.52, 0.49, 0.45], o = { uv: 1.2, skip: 't' }; for (let x = Math.ceil(x0 / 2) * 2; x < x1; x += 2) { const big = x % 8 === 0; bx(w, 'mlSteel', x - (big ? 0.14 : 0.04), y + (big ? 0 : 0.7), z0, x + (big ? 0.14 : 0.04), y + 0.98, z1, st, o); } for (let z = Math.ceil(z0 / 2) * 2; z < z1; z += 2) { const big = z % 8 === 0; bx(w, 'mlSteel', x0, y + (big ? 0.1 : 0.72), z - (big ? 0.12 : 0.035), x1, y + 0.97, z + (big ? 0.12 : 0.035), st, o); }
    panes(w, x0, z0, x1, z1, y + 0.69, 2, okAt);
  }
  // sheets of cloth that hang in the wells, printed on both sides (cloth: shots and bodies pass)
  // (of some the rod alone is left; some have come off it at one end and hang by the other)
  function cloth(w, x, z, y, ax, k) {
    const a = 0.9, h = 2.7, q = hsh(x, z, 245), s = hsh(z, x, 246) < 0.5 ? 1 : -1, P3 = (u, v, n) => (ax === 'x' ? [x + u, v, z + n] : [x + n, v, z + u]); tube(w.batch, ID, 'mlSteel', P3(-a - 0.05, y, 0), P3(a + 0.05, y, 0), 0.025, [0.5, 0.46, 0.4], 7); for (const e of [-1, 1]) tube(w.batch, ID, 'mlPlas', P3(e * a * 0.9, y, 0), P3(e * a * 0.9, y + 0.6, 0), 0.008, [0.06, 0.06, 0.06], 4);
    if (q < 0.2) return; const g = w.batch._grp('mlCloth'), fell = q < 0.52, d = POST_UV(k), U0 = d[0][0], V0 = d[0][1], dU = d[1][0] - U0, dV = d[2][1] - V0, A = 4, C = 5, at = (i, j) => { const t = i / A, v = j / C; return fell ? P3(s * (-a + 2 * a * t * (0.34 + 0.12 * v)), y - 0.03 - 1.35 * Math.pow(t, 1.3) - h * v * (1 - 0.1 * t), 0.13 * Math.sin(t * 7 + v * 2)) : P3(-a + 2 * a * t, y - h * v, 0.09 * Math.sin(v * 3.4 + t * 2.2 + k) * v); };
    for (let i = 0; i < A; i++) for (let j = 0; j < C; j++) { const uv = (p, r) => [U0 + dU * (fell && s < 0 ? 1 - p / A : p / A), V0 + dV * (1 - r / C)]; quad(g, [at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j)], ax === 'x' ? [0, 0, 1] : [1, 0, 0], [uv(i, j + 1), uv(i + 1, j + 1), uv(i + 1, j), uv(i, j)], [1, 1, 1]); }
  }

  // ================================================================ the area
  function genMall(area, seed, extraChests, gateN, kind) {
    hooks();
    const rng = new G.RNG(seed), elite = kind === 'elite', layout = F.pickLayout(rng, 'mall', ML.LAYOUTS), nf = rng.chance(elite ? 0.4 : 0.65) ? 3 : 2, W = 72 + 4 * rng.int(0, 3), D = 76 + 4 * rng.int(0, 4), gxs = LG.gateXs(W, gateN || 1);
    const w = new G.World(W, D, 'mall'); mats(w); w.indoor = true;
    w._fmask = new Uint8Array(W * D).fill(1); w._floorDone = {}; w.platTops = []; w._dressed = true; w.fields = w.fields || []; w.belts = []; w.movers = []; w.fireRects = [];
    const S = sheet(w, W, D, nf), cx = W / 2, SD = W < 76 ? 9 : 10, GA = 5, Z0 = 16, Z1 = D - 14, zc = Math.floor((Z0 + Z1) / 2), RF = S.RF; S.ml = { ways: [] }; S.lit = []; S.shops = [];
    // ---- the floors of the upper storeys: the shops' columns and their galleries either side, what stands in the middle, the decks across
    const v0 = SD + GA, v1 = W - SD - GA, ups = []; for (let L = 1; L < nf; L++) ups.push(L);
    const slab = (L, x0, z0, x1, z1, roof) => { setFl(S, L, x0, z0, x1, z1, 1); if (roof) each(S, x0, z0, x1, z1, (i) => { S.roof[i] = 1; }); };
    for (const L of ups) { slab(L, 0, Z0, v0, Z1, true); slab(L, v1, Z0, W, Z1, true); }
    const rows = [], esc = [], wk = [], decks = []; let wells;
    const shutP = (L) => (elite ? 0.4 : 0.2 + L * 0.08);
    if (layout === 'court') {
      const zA = zc - 12, zB = zc + 12, i0 = cx - 12, i1 = cx + 12;
      for (const L of ups) { slab(L, i0, Z0, i1, zA, true); slab(L, i0, zB, i1, Z1, true); slab(L, v0, zA - 6, i0, zA); slab(L, i1, zA - 6, v1, zA); slab(L, v0, zB, i0, zB + 6); slab(L, i1, zB, v1, zB + 6); decks.push([L, zA - 6, zA], [L, zB, zB + 6]); }
      if (nf > 2) { slab(2, v0, zc - 2, v1, zc + 2); decks.push([2, zc - 2, zc + 2]); }
      for (let L = 0; L < nf; L++) for (const s of [-1, 1]) { const f = s, xf = cx + s * 8; rows.push([L, xf, f, 8, Z0 + 1, zA - (L ? 4 : 2), s < 0], [L, xf, f, 8, zB + (L ? 4 : 2), Z1 - 1, s < 0]); }
      const xw = Math.floor((v0 + i0) / 2) - 2, xe = W - xw - 4; esc.push([0, xw, zA + 10, -1], [0, xe, zB - 10, 1]); if (nf > 2) esc.push([1, xw, zB, -1], [1, xe, zA, 1]);
      if (!elite) wk.push([xw, zc + 3, zc + 16], [xe, zc - 16, zc - 3]); wells = [[v0, Z0, i0, zA], [i1, Z0, v1, zA], [v0, zB, i0, Z1], [i1, zB, v1, Z1], [v0, zA, v1, zB]]; S.court = [cx, zc, zA, zB];
    } else {
      const m0 = zc - 3, m1 = zc + 4; let xw, xe;
      if (layout === 'twin') {
        const i0 = cx - 12, i1 = cx + 12; for (const L of ups) slab(L, i0, Z0, i1, Z1, true); xw = Math.floor((v0 + i0) / 2) - 2; xe = W - xw - 4; wells = [[v0, Z0, i0, Z1], [i1, Z0, v1, Z1]];
        for (let L = 0; L < nf; L++) { const cuts = [[m0, m1]].concat(L === 2 ? [[m0 - 17, m0 - 10], [m1 + 10, m1 + 17]] : []).sort((a, b) => a[0] - b[0]); let z = Z0 + 1; for (const [a, b] of cuts.concat([[Z1 - 1, 0]])) { for (const s of [-1, 1]) rows.push([L, cx + s * 8, s, 8, z, a, s < 0]); z = b; } }
      } else {
        // (one wide well; behind the shops that line it a second row on a back lane)
        const LN = 4, c0 = SD + LN, c1 = c0 + 9, u0 = c1 + GA, u1 = W - u0; for (const L of ups) { slab(L, v0, Z0, u0, Z1, true); slab(L, u1, Z0, v1, Z1, true); } S.u0 = u0; xw = u0 + 1; xe = u1 - 5; wells = [[u0, Z0, u1, Z1]]; S.lane = [SD, c0];
        for (let L = 0; L < nf; L++) for (const [a, b] of [[Z0 + 1, m0], [m1, Z1 - 1]]) { rows.push([L, c1, 1, 9, a, b, true], [L, W - c1, -1, 9, a, b, true]); }
        for (let L = 0; L < nf; L++) for (const x of [SD, W - c0]) light(S, L, x, Z0, x + LN, Z1, 0.72);
      }
      const a = wells[0][0], b = wells[wells.length - 1][2]; for (const L of ups) { slab(L, a, L === 1 ? m0 : m0 - 17, b, L === 1 ? m1 : m0 - 10); decks.push([L, L === 1 ? m0 : m0 - 17, L === 1 ? m1 : m0 - 10]); if (L === 2) { slab(L, a, m1 + 10, b, m1 + 17); decks.push([2, m1 + 10, m1 + 17]); } }
      esc.push([0, xw, m1 + 10, -1], [0, xe, m0 - 10, 1]); if (nf > 2) esc.push([1, xw, m0, -1], [1, xe, m1, 1]);
      if (!elite) wk.push([xw, m0 - 11, m0 + 3], [xe, m1 - 3, m1 + 11]);
    }
    // ---- the fixed stairs: from the hall by the way in, and through the shops' columns to the third storey
    for (let L = 1; L < nf; L++) for (const s of [0, 1]) take(S, L, s ? W - SD : 0, Z1 - 3, s ? W : SD, Z1);
    const outer = (L, s) => { let a = Z0 + 1, b = L ? Z1 - 3 : Z1 - 1; if (nf > 2 && L) { if (s < 0) b = Z1 - 16; else a = Z0 + 16; if (L === 2 && s > 0) b = Z1 - 1; } return [a, b]; };
    if (nf > 2) { setFl(S, 2, 0, Z1 - 13, 4, Z1 - 3, 0); setFl(S, 2, W - 4, Z0 + 3, W, Z0 + 13, 0); }
    for (const [x, sd] of [[4, [-1, 1]], [W - 8, [-1, 1]]]) stair(S, 0, x, 4, D - 4, -1, sd);
    if (nf > 2) { stair(S, 1, 0, 4, Z1 - 3, -1, [1]); stair(S, 1, W - 4, 4, Z0 + 3, 1, [-1]); }
    for (const e of esc) escalator(S, ...e);
    for (const e of wk) walks(S, ...e);
    // ---- how light it is: bays with their lamps out; under the night sky of the wells a little darker than under lamps
    for (let L = 0; L < nf; L++) each(S, 0, Z0 - 1, W, D, (i, x, z) => { S.lum[L][i] *= bayAt(S, L, x + 0.5, z + 0.5, Z0); });
    for (const [x0, z0, x1, z1] of wells) each(S, x0 + 1, z0 + 1, x1 - 1, z1 - 1, (i) => { S.lum[0][i] *= 0.86; });
    // ---- the shops
    for (let L = 0; L < nf; L++) for (const s of [-1, 1]) { const [a, b] = outer(L, s); rows.push([L, s < 0 ? SD : W - SD, -s, SD, a, b, false]); }
    for (const [L, xf, f, d, a, b, back] of rows) row(S, rng, L, xf, f, d, a, b, back, shutP(L));
    // ---- the square
    if (S.court) { const [x, z, zA, zB] = S.court; kitchens(S, rng, x - 8, x + 8, zA - 1.65, 1); kitchens(S, rng, x - 8, x + 8, zB + 1.65, -1); fountain(S, x, z); if (!elite) for (const e of [-1, 1]) for (const [a, b] of [[-3, 7.2], [0.4, 6.8], [3.8, 7.3], [-7.6, 1.2], [7.6, -1.2], [-7.4, 5.2], [7.2, 4.6]]) { const px = x + a * e, pz = z + e * b; if (freeAt(S, 0, px - 1.2, pz - 1.2, px + 1.2, pz + 1.2)) table(S, 0, px, pz, Math.floor(hsh(px, pz, 71) * 12), 4); } }
    // ---- what holds the galleries up, a pier under each: at the wells' long edges
    const edgeX = layout === 'galleria' ? [S.u0 - 1, W - S.u0] : [v0 - 1, v1].concat(layout === 'twin' ? [cx - 12, cx + 11] : []);
    for (const x of edgeX) for (let z = Z0 + 5; z < Z1 - 2; z += 9) for (let L = 0; L < nf; L++) { const mid = x + 0.5, y = L * FH; if (S.busy[L][z * W + x] || S.busy[L][z * W + W + x] || decks.some(([, a, b]) => z >= a - 2 && z <= b + 1)) continue; const c = [0.95, 0.94, 0.90], qk = hsh(x, z + L * 5, 247); wall(S, L, mid - 0.32, y, z + 0.18, mid + 0.32, y + CLR, z + 0.82, c); bx(w, 'mlSteel', mid - 0.34, y, z + 0.16, mid + 0.34, y + 0.35, z + 0.84, [0.55, 0.56, 0.6], { uv: 1.2 }); S.busy[L][z * W + x] = 1; if (hsh(x, z, 81) < 0.5) for (const n of [-1, 1]) pic(w, 'mlPost', POST_UV(Math.floor(hsh(x, z + L, 82) * 8)), 'x', z + 0.5 + n * 0.325, mid - 0.27, mid + 0.27, y + 1.1, y + 1.91, n, [0.85, 0.85, 0.85]); if (qk < 0.2) { const n = qk < 0.1 ? -1 : 1; if (qk * 8 % 1 < 0.2) climb(w, 'z', mid + n * 0.32, z + 0.5, y, 0.72, 2.2 + qk * 3, n, qk); else stick(w, qk * 8 % 1 < 0.75 ? DEC.spall : DEC.crack, 'z', mid + n * 0.326, z + 0.5, y + 1 + qk * 2, 0.62, 0.9, 0, n); } }
    // ---- the street: stalls, boards, seats and green
    take(S, 0, cx - 13, 7, cx + 13, 16); take(S, 0, cx - 6, D - 10, cx + 6, D); for (const g of gxs) take(S, 0, g - 6, 0, g + 6, 9); for (const g of gxs) take(S, 0, g - 3.5, 9, g + 3.5, 13);
    const mids = (layout === 'galleria' ? [cx - 6, cx, cx + 6] : layout === 'twin' ? [(v0 + cx - 12) / 2, (v1 + cx + 12) / 2] : [(v0 + cx - 12) / 2, (v1 + cx + 12) / 2]).map((x) => Math.floor(x));
    { let n = elite ? 1 : rng.int(3, 5); for (let t = 0; t < 60 && n > 0; t++) { const x = rng.pick(mids) + rng.int(-2, 2), z = rng.int(Z0 + 2, D - 16); if (z < 34 && gxs.some((g) => Math.abs(g - x) < 5)) continue; if (freeAt(S, 0, x - 3.4, z - 3.4, x + 3.4, z + 3.4)) { kiosk(S, 0, x, z, rng.int(0, 99)); take(S, 0, x - 3, z - 3, x + 3, z + 3); n--; } } }
    board(S, 0, cx - 7.5, D - 9, 'x'); board(S, 0, cx + 7.5, 17.5, 'x');
    { let n = elite ? 6 : 12; for (let t = 0; t < 120 && n > 0; t++) { const x = rng.int(SD + 2, W - SD - 2), z = rng.int(Z0 - 5, D - 6), ax = rng.chance(0.5) ? 'x' : 'z', a = ax === 'x' ? 2.4 : 0.6, b = ax === 'x' ? 0.6 : 2.4; if ((z < 15 && gxs.some((g) => Math.abs(g - x) < 6)) || (z < 27 && gxs.some((g) => Math.abs(g - x) < 4)) || !freeAt(S, 0, x - a - 1.6, z - b - 1.6, x + a + 1.6, z + b + 1.6)) continue; bench(S, 0, x, z, 1.8, ax); for (const s of [-1, 1]) if (rng.chance(0.75)) plant(S, 0, ax === 'x' ? x + s * 1.45 : x, ax === 'x' ? z : z + s * 1.45, 0.9, rng.chance(0.5)); take(S, 0, x - a - 0.6, z - b - 0.6, x + a + 0.6, z + b + 0.6); n--; } }
    for (const L of ups) { let n = 5; for (let t = 0; t < 80 && n > 0; t++) { const x = rng.int(SD + 1, W - SD - 2), z = rng.int(Z0 + 2, Z1 - 3); if (!freeAt(S, L, x - 1.6, z - 1.9, x + 1.6, z + 1.9)) continue; if (rng.chance(0.5)) bench(S, L, x, z, 1.8, 'z'); else plant(S, L, x, z, 0.8, false); n--; } }
    // ---- floors, their edges, rails, ceilings, walls
    const FC = { 1: [1, 1, 1], 2: [1, 1, 1], 3: [1, 1, 1], 4: [1, 1, 1] };
    for (const [x0, z0, x1, z1] of wells) for (const [a, b, c, d] of [[x0, z0, x0 + 1, z1], [x1 - 1, z0, x1, z1]]) each(S, a, b, c, d, (i) => { if (S.fl[0][i] === 1) S.fl[0][i] = 2; });
    each(S, 0, 9, W, 10, (i) => { S.fl[0][i] = 2; }); each(S, 0, D - 12, W, D - 11, (i) => { if (!S.wl[0][i]) S.fl[0][i] = 2; });
    for (let L = 0; L < nf; L++) {
      flatCells(S, L, L * FH, false, (i) => S.fl[L][i], (k, x, z) => { const q = FM[k], t = S.tint[L].get(z * W + x); return [q[0], q[1], k === 4 ? mul(t || [0.6, 0.6, 0.6], 1.25) : t || FC[k]]; });
      if (!L) boxesOf(S, S.fl[0], (x0, z0, x1, z1, k) => stop(w, x0, -3, z0, x1, 0, z1, FM[k][2], FM[k][0]));
      else {
        const y = L * FH; boxesOf(S, S.fl[L], (x0, z0, x1, z1, k) => stop(w, x0, y - SLAB, z0, x1, y, z1, FM[k][2], FM[k][0])); flatCells(S, L - 1, y - SLAB, true, (i) => (S.fl[L][i] ? 1 : 0), () => ['mlCeil', 2.4, [1, 1, 1]]);
        edgesOf(S, S.fl[L], (x, z) => true, (ax, at, a, b, n) => { face(w, 'mlPaint', ax, at, a, b, y - SLAB, y, n, 2, [0.72, 0.75, 0.88], { foot: 0 }); strip(w, ax, at + n * 0.004, a, b, y - 0.5, y - 0.43, n, [1, 0.93, 0.8], 0.14); edge(w, ax, at, a, b, y, n); });
        edgesOf(S, S.fl[L], (x, z, p, q) => !S.wl[L][z * W + x] && !S.open[L].some((r) => (x + p + 1) / 2 > r[0] && (x + p + 1) / 2 < r[2] && (z + q + 1) / 2 > r[1] && (z + q + 1) / 2 < r[3]), (ax, at, a, b, n) => rail(w, y, ax, at, a, b, n, 1));
      }
    }
    { const y = S.top - SLAB, y1 = RF + 1.3; boxesOf(S, S.roof, (x0, z0, x1, z1) => { const c = stop(w, x0, y, z0, x1, y1, z1, 'stone', 'mlCeil'); c.vault = true; }); flatCells(S, nf - 1, y, true, (i) => S.roof[i], () => ['mlCeil', 2.4, [1, 1, 1]]); edgesOf(S, S.roof, () => true, (ax, at, a, b, n) => { face(w, 'mlWall', ax, at, a, b, y, RF + 1, n, 2.4, [0.95, 0.95, 0.95], { foot: 0 }); strip(w, ax, at + n * 0.004, a, b, y + 0.12, y + 0.2, n, [1, 0.93, 0.8], 0.1); edge(w, ax, at, a, b, y + 0.9, n); });
      const inv = new Uint8Array(W * D); for (let i = 0; i < inv.length; i++) inv[i] = S.roof[i] ? 0 : 1; boxesOf(S, inv, (x0, z0, x1, z1) => { const c = stop(w, x0, RF, z0, x1, y1, z1, 'metal', 'mlSteel'); c.vault = true; }); }
    glassRoof(w, 0, 0, W, D, RF, (x, z) => !S.roof[Math.floor(z) * W + Math.floor(x)]); w.ceilingY = RF; w.navLayers = nf + 1; w.navHazard = (x, y, z) => y > S.top - 1;
    const ex = gates(S, rng, RF, { gates: gateN }); bounds(S, RF, ex.map((e) => e.x)); S.shut();
    // (over the doors: the board that says it is a way out; big sheets between them; the hall's name over the way in)
    for (const e of ex) sign(w, 16, 'x', 0.37, e.x, DOOR + 1.35, 3.1, 1, 1.05);
    { const xs = [0].concat(ex.map((e) => e.x), [W]); for (let i = 0; i < xs.length - 1; i++) wallBits(S, 'x', 0, xs[i] + (i ? 3.4 : 0.4), xs[i + 1] - (i < xs.length - 2 ? 3.4 : 0.4), 1); for (const s of [-1, 1]) wallBits(S, 'z', s < 0 ? 0 : W, 1.5, 15, -s); sign(w, 17, 'x', D - 0.37, cx, DOOR + 1.4, 3.1, -1, 1); for (const s of [-1, 1]) wallBits(S, 'x', D, s < 0 ? 9.2 : cx + 9, s < 0 ? cx - 9 : W - 9.2, -1); }
    fallen(S, 0, 1, 1, W - 1, D - 1, 330, seed % 997); for (const L of ups) fallen(S, L, 1, Z0, W - 1, Z1, 140, seed % 991 + L);
    // ---- lamps: along the galleries and the ways under them; light for what moves; cloths in the wells
    for (let L = 0; L < nf; L++) { const y = L * FH + CLR, up = L + 1 < nf ? S.fl[L + 1] : S.roof; for (let z = Z0 + 2; z < Z1; z += 3) for (let x = SD + 1; x < W - SD; x += 3) { const i = z * W + x; if (!up[i] || S.wl[L][i] || !S.fl[L][i] && L || S.shops.some((q) => q.L === L && x > q.x0 - 2 && x < q.x1 + 2 && z > q.z0 - 1 && z < q.z1 + 1) || rows.some((r) => r[0] === L && x + 0.5 > Math.min(r[1], r[1] - r[2] * r[3]) && x + 0.5 < Math.max(r[1], r[1] - r[2] * r[3]) && z > r[4] - 1 && z < r[5])) continue; lamp(w, x + 0.5, z + 0.5, y, 0.45, 0.09, null, bayAt(S, L, x + 0.5, z + 0.5, Z0) < 0.9 ? (hsh(x, z + L * 7, 142) < 0.90 ? 0 : 0.8) : hsh(x, z + L * 7, 143) < 0.45 ? 0 : 1); } }
    const sky = (L, x, z) => { const i = z * W + x; if (S.roof[i]) return false; for (let k = L + 1; k < nf; k++) if (S.fl[k][i]) return false; return true; };
    lampMap(w, W, D, [0, 1, 2].slice(0, nf).map((L) => L * FH + CLR), false, (L, x, z) => S.wl[L][z * W + x], sky);
    for (const [x, y, z, c, k] of S.lit) w.addLight(x, y, z, { flame: 0, emit: false, steady: true, intensity: 5 * k, range: 9, color: '#' + new THREE.Color(c[0], c[1], c[2]).getHexString(), prio: 0.6 });
    for (const g of gxs) w.addLight(g, 5.2, 3, { flame: 0, emit: false, steady: true, intensity: 7, range: 11, color: '#9affc0', prio: 1.3 }); w.addLight(cx, 5, D - 5, { flame: 0, emit: false, steady: true, intensity: 4, range: 12, color: '#ffe6bc', prio: 1.1 });
    for (const [x0, z0, x1, z1] of wells) for (let z = z0 + 5; z < z1 - 3; z += 9) if (!decks.some(([L, a, b]) => z > a - 2 && z < b + 2)) { const x = (x0 + x1) / 2; if (x1 - x0 > 30) continue; if (hsh(x, z, 92) < 0.75) cloth(w, x, z, S.top - 0.6, 'x', Math.floor(hsh(x, z, 93) * 8)); }
    // ---- what every area has: things to break, graves, chests
    litter(S, rng, area, elite);
    const occ = H.Occ(W, D); FB.reserve(occ, W, D, gateN); for (let i = 0; i < W * D; i++) if (S.busy[0][i] || S.wl[0][i]) occ.a[i] = occ.a[i] || 2;
    for (const q of S.shops) if (q.L) { const p = clearSpot(S, q); if (p) w.platTops.push({ x0: p[0] - 0.95, z0: p[1] - 0.95, x1: p[0] + 0.95, z1: p[1] + 0.95, y: q.y, cx: p[0], cz: p[1] }); }
    if (G.Graves) G.Graves.scatter(w, rng, occ, W, D, 2);
    H.placeChests(w, rng, occ, LG.chestCount(rng, area, kind, extraChests), area);
    w.miniSlots = [-6, -2, 2].map((dx) => ({ x: cx + dx, y: 1.15, z: 12, face: 1 })); w.miniHeal = V(cx + 6, 0, 12);
    w.spawn = { x: cx, y: 0, z: D - 4.5, yaw: 0 };
    ruin(S, occ, sky, wells, decks);
    works(w, S.ml); inHere(w, S);
    airways(w); noLeap(w); w.mallInfo = { layout, nf, W, D, shops: S.shops.length, esc: esc.length, walks: wk.length }; // (for the tools)
    return w;
  }
  // along an edge of a floor or of a roof: water that ran over it, green let down from it
  function edge(w, ax, at, a, b, y, n) { for (let u = a + 1; u < b - 1; u += 2.6) { const q = hsh(u, at + y, 248); if (q < 0.05) strand(w, ax, at, u + q * 2, y, 0.8 + q * 5, n, q * 3.3); else if (q < 0.3) stick(w, DEC.run, ax, at + n * 0.007, u, y - 0.3, 1.8, 0.6, 0, n); } }
  // what came down, and what came in: holes in the ceilings with their boards under them, never by a lamp that burns nor on anything; under the open roof
  // grass between the slabs, moss, glass and a few shafts of moonlight
  function ruin(S, occ, sky, wells, decks) {
    const w = S.w, { W, D, nf } = S, free = (L, x, z, r) => { let ok = true; each(S, x - r, z - r, x + r, z + r, (i) => { if (S.busy[L][i] || S.wl[L][i] || !S.fl[L][i] || (!L && occ.a[i])) ok = false; }); return ok && w.boxFree(x - r, L * FH + 0.05, z - r, x + r, L * FH + 2, z + r); };
    for (let L = 0; L < nf; L++) {
      const up = L + 1 < nf ? S.fl[L + 1] : S.roof, y = L * FH, got = []; for (let i = 0; i < 260 && got.length < 15; i++) {
        const x = 2 + hsh(i, L, 250) * (W - 6), z = 2 + hsh(i, L, 251) * (D - 6); let ok = free(L, x + 1.2, z + 0.9, 1.1); if (!ok || got.some(([a, b]) => Math.hypot(a - x, b - z) < 6)) continue; each(S, x - 1.3, z - 1.3, x + 3.7, z + 3, (c) => { if (!up[c] || S.wl[L][c]) ok = false; });
        if (!ok || lampsOf(w).some((q) => Math.abs(q[2] - y - CLR) < 0.1 && q[0] > x - 1.4 && q[0] < x + 3.6 && q[1] > z - 1 && q[1] < z + 2.9)) continue; got.push([x, z]); torn(w, x, z, y + CLR - 0.002, L, y);
      }
    }
    for (let i = 0; i < 420; i++) { const x = 1 + hsh(i, 1, 252) * (W - 2), z = 1 + hsh(i, 2, 252) * (D - 2), X = Math.floor(x), Z = Math.floor(z), q = hsh(i, 3, 252); const g9 = hsh(i, 9, 252); if (g9 > 0.36 || !sky(0, X, Z) || S.busy[0][Z * W + X] || S.wl[0][Z * W + X] || occ.a[Z * W + X]) continue; if (g9 > 0.18) { if (free(0, x, z, 1)) lay(w, g9 < 0.28 ? DEC.paper : DEC.dust, x, 0.013 + (i % 7) * 0.0006, z, 1.6 + q * 0.6, 1.6 + q * 0.6, q * 60); continue; } if (q < 0.55) { for (let k = 0; k < 3; k++) tuft(w, x + (hsh(i, k, 253) - 0.5) * 0.9, 0, z + (hsh(i, k, 254) - 0.5) * 0.9, 0.22 + hsh(i, k, 255) * 0.42, hsh(i, k, 256)); } else if (free(0, x, z, 1)) lay(w, q < 0.75 ? DEC.moss : q < 0.88 ? DEC.leaves : DEC.shards, x, 0.013 + (i % 7) * 0.0006, z, 1.9, 1.9, q * 60); }
    for (const [x0, z0, x1, z1] of wells) for (let z = z0 + 6; z < z1 - 4; z += 7) { const x = (x0 + x1) / 2 + (hsh(z, x0, 257) - 0.5) * 2, k = hsh(x0, z, 258), dz = S.RF * 0.07; if (k < 0.35 || decks.some(([, a, b]) => z + dz > a - 2.5 && z < b + 2.5)) continue; beam(w, x - S.RF * 0.1, S.RF + 0.6, z, 2.4 + k * 1.2, k); }
  }
  // a clear 2 m square inside a shop
  function clearSpot(S, q) { const c = []; for (let z = Math.ceil(q.z0); z <= q.z1 - 2; z++) for (let x = Math.ceil(q.x0); x <= q.x1 - 2; x++) if (freeAt(S, q.L, x, z, x + 2, z + 2)) c.push([x + 1, z + 1]); return c.length ? c[Math.floor(hsh(q.x0, q.z0, 95) * c.length)] : null; }
  // things to break: by walls, on every storey, never in the only way past
  function litter(S, rng, area, elite) {
    const w = S.w, { W, D, nf } = S, n = Math.round((10 + W * D / 600) * (elite ? 0.7 : 1)); let hot = rng.int(3, 5), left = n;
    for (let t = 0; t < 900 && left > 0; t++) {
      const L = rng.weighted([0, 1, 2].slice(0, nf), (k) => [5, 3, 2][k]), x = rng.int(1, W - 2), z = rng.int(9, D - 3), i = z * W + x; if (S.busy[L][i] || S.wl[L][i] || !S.fl[L][i]) continue;
      const wl = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => S.wl[L][i + a + b * W]); if (wl.length !== 1) continue; const [a, b] = wl[0]; let ok = true; for (let k = 1; k <= 3; k++) for (const s of [-1, 0, 1]) { const q = (z - b * k + a * s) * W + x - a * k + b * s; if (S.wl[L][q] || !S.fl[L][q]) ok = false; } if (!ok) continue;
      const y = L * FH, px = x + 0.5 + a * 0.12, pz = z + 0.5 + b * 0.12, q = rng.next(); if (!w.boxFree(px - 0.55, y + 0.05, pz - 0.55, px + 0.55, y + 1.2, pz + 0.55)) continue;
      if (hot > 0 && q < 0.3) { G.Props.barrel(w, px, pz, y, null, true); hot--; } else if (q < 0.62) G.Props.crate(w, px, pz, y, null, rng.range(0.7, 0.95)); else if (q < 0.85) G.Props.barrel(w, px, pz, y, null, false); else G.Props.urn(w, px, pz, y, rng);
      take(S, L, x, z, x + 1, z + 1); left--;
    }
  }
  // foes come in on a floor, clear of what stands on it, never on a moving tread
  function inHere(ww, S) {
    const R = 0.5, onWay = (x, y, z) => ww.mall.ways.some((q) => x > q.x0 - 0.6 && x < q.x1 + 0.6 && z > q.z0 - 0.6 && z < q.z1 + 0.6 && y > q.y0 - 0.5 && y < q.y0 + FH + 0.5), ok = (w, x, y, z) => w.boxFree(x - R, y + 0.05, z - R, x + R, y + 1.9, z + R) && Math.abs(w.floorBelow(x, y + 0.3, z) - y) < 0.06 && !onWay(x, y, z), base = ww.randomOpenCell; void S;
    ww.randomOpenCell = function (rng, filter) { return base.call(this, rng, (x, z, i) => (!filter || filter(x, z, i)) && this.nf[i] > -0.3 && Math.abs(this.nf[i] / FH - Math.round(this.nf[i] / FH)) < 0.02 && ok(this, x, this.nf[i], z)); };
    ww.spawnClear = (x, y, z) => ok(ww, x, y, z);
  }

  // ================================================================ the device: treads and walks that never stop
  // Where a rider is on one of them (the height of its ground at z), or null
  const under = (q, p, tol) => { if (!(p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1)) return null; const h = q.k === 'walk' ? 0 : prof(1 + (p.z - q.e) * q.s); return Math.abs(p.y - q.y0 - h) < tol ? h : null; };
  // the treads, drawn: one shape for all the steps, one for all the pallets, where the shared clock (GM.time) has them
  const STEP = 0.5;
  function works(w, M) {
    Object.defineProperty(w, 'mall', { value: M, enumerable: false, configurable: true, writable: true });
    w.deferred.push((grp) => {
      const n = M.ways.reduce((s, q) => s + Math.floor((q.k === 'walk' ? q.z1 - q.z0 - 0.7 : 11.3) / STEP), 0); if (!n) return;
      const B = new G.Batch(); bxm(B, ID, 'mlTread', -0.83, -0.24, -0.248, 0.83, 0, 0.248, { uv: 1.6, g: 0, skip: 'b' }); for (const s of [-1, 1]) bxm(B, ID, 'mlKeep', -0.83, 0, Math.min(s * 0.225, s * 0.248), 0.83, 0.003, Math.max(s * 0.225, s * 0.248), { tint: [0.80, 0.58, 0.08], g: 0, skip: 'b' });
      const tmp = new THREE.Group(); B.build(w.mats, tmp, true, null); M.meshes = tmp.children.filter((m) => m.isMesh).map((m) => { const q = new THREE.InstancedMesh(m.geometry, m.material, n); q.name = 'mlSteps'; q.castShadow = false; q.receiveShadow = true; q.frustumCulled = false; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); grp.add(q); return q; }); roll(w, 0);
    });
  }
  const _m = new THREE.Matrix4();
  function roll(w, t) {
    const M = w.mall; if (!M.meshes) return; let i = 0;
    for (const q of M.ways) {
      const walk = q.k === 'walk', len = walk ? q.z1 - q.z0 - 0.7 : 11.3, n = Math.floor(len / STEP), L = n * STEP, up = walk ? 1 : q.up ? 1 : -1, off = walk ? ((t * q.sp * q.dz) % STEP + STEP) % STEP : ((t * q.sp * up) % STEP + STEP) % STEP, x = (q.x0 + q.x1) / 2, a = walk ? (len - L) / 2 + 0.35 : 0.35 + (len - L) / 2;
      for (let k = 0; k < n; k++) { const u = a + k * STEP + off, y = walk ? 0 : prof(u), z = walk ? q.z0 + u : q.e + q.s * (u - 1); _m.makeTranslation(x, q.y0 + y + 0.012, z); for (const m of M.meshes) m.setMatrixAt(i, _m); i++; }
    }
    for (const m of M.meshes) m.instanceMatrix.needsUpdate = true;
  }
  const _v = new THREE.Vector3();
  // the ways of what flies, in halls this low (world.js airDir). It is a body's width off the cell's middle that it catches on: beside a wall
  // the cell is the wall's own, of no use to it, so it makes for the open cell next to it; and where it has to rise or sink first, it does so
  // from the middle of its cell, not with a wing under the slab's edge
  function noLeap(w) {
    // (the ground plan takes a drop of up to 2.6 m for a way down, whatever stands at its rim: off an escalator's low half that is over its
    // own side wall, and foes pushed against that for good. Where a wall or a rail stands between the two cells it is no way)
    const own = w.navEdges, D8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
    w.navEdges = function (ax, az, bx, bz) {
      own.call(this, ax, az, bx, bz); const W = this.Wn, N = this.N, tmp = [];
      for (let z = Math.max(0, az); z <= Math.min(this.Dn - 1, bz); z++) for (let x = Math.max(0, ax); x <= Math.min(W - 1, bx); x++) for (let k = 0; k < this.L; k++) {
        const i = k * N + z * W + x, f = this.nf[i]; if (f === -Infinity) break; if (this.nb[i]) continue; const cx = x - this.xo + 0.5, cz = z - this.zo + 0.5;
        for (let d = 0; d < 8; d++) {
          const X = x + D8[d][0], Z = z + D8[d][1]; if (X < 0 || Z < 0 || X >= W || Z >= this.Dn) continue; const b = this.land(i, Z * W + X); if (b < 0 || this.nb[b] || !(this.nf[b] < f - 0.8) || this.nf[b] < f - 2.7) continue;
          let shut = false; for (let s = 1; s < 10 && !shut; s++) { const px = cx + D8[d][0] * s / 10, pz = cz + D8[d][1] * s / 10; tmp.length = 0; this.query(px - 0.06, f + 0.5, pz - 0.06, px + 0.06, f + 0.8, pz + 0.06, tmp); shut = tmp.some((c) => !c.navIgnore && !c.dest); }
          if (shut) this.nfe[i] |= 1 << d;
        }
      }
    };
  }
  function airways(w) {
    const own = w.airDir;
    w.airDir = function (x, z, y, out) {
      const i = this.navIdx(x, z, y);
      if (i >= 0 && this.ndistA && this.nc && (this.nb[i] || this.nf[i] > y + 0.6)) {
        let b = -1, bd = 9; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const cx = Math.floor(x) + dx + 0.5, cz = Math.floor(z) + dz + 0.5, n = this.navIdx(cx, cz, y), d = Math.hypot(cx - x, cz - z); if (n >= 0 && !this.nb[n] && this.nf[n] <= y + 0.6 && this.nc[n] > y && this.ndistA[n] < Infinity && d < bd) { bd = d; b = n; out.x = (cx - x) / (d || 1); out.z = (cz - z) / (d || 1); } }
        if (b >= 0) { out.lo = this.nf[b] + 0.4; out.hi = this.nc[b] - 0.3; return out; }
      }
      const r = own.call(this, x, z, y, out); if (!r) return r;
      if (y > r.hi + 0.2 || y < r.lo - 0.6) { const dx = Math.floor(x) + 0.5 - x, dz = Math.floor(z) + 0.5 - z, d = Math.hypot(dx, dz), k = d > 0.1 ? 5 / d : 0; r.x = dx * k; r.z = dz * k; }
      return r;
    };
  }
  const _f = { x: 0, z: 0 };
  function carry(w, dt) {
    const M = w.mall, Pl = G.player, GM = G.game; if (!M || !(dt > 0)) return; roll(w, (GM && GM.time) || 0);
    if (Pl && !Pl.dead && Pl.grounded) for (const q of M.ways) { const h = under(q, Pl.pos, 0.3); if (h === null) continue; const dz = q.dz * q.sp, h1 = q.k === 'walk' ? h : prof(1 + (Pl.pos.z + dz * dt - q.e) * q.s), dn = h1 < h ? (h1 - h) / dt : 0; w.pp = true; try { w.moveBox(Pl.pos, _v.set(0, dn, dz), dt, Pl.hw, Pl.height, { canStep: true }); } finally { w.pp = false; } break; }
    // foes, and those who fight for you: as fast as they can still walk against it; a figure that has stopped dead (nf.halt) goes with it
    const ride = (e, r, h0) => { const p = e.pos, lz = e._mlZ; for (const q of M.ways) { const h = under(q, p, 0.35); if (h === null) continue; const still = !!(e.model && e.model.nf && e.model.nf.halt), v = lz === undefined || still ? 0 : (p.z - lz) / dt * q.dz, on = w.flowDir && e.def ? w.flowDir(p.x, p.z, _f, p.y) : null, up = !still && !!on && on.z * q.dz < -0.2, sp = up || v < -0.2 ? Math.min(q.sp, Math.max(0, -v) * 0.4) : q.sp, nz = p.z + q.dz * sp * dt; if (w.boxFree(p.x - r, p.y + 0.6, nz - r, p.x + r, p.y + h0, nz + r)) { p.z = nz; if (q.k !== 'walk') { const g = q.y0 + prof(1 + (nz - q.e) * q.s); if (Math.abs(g - p.y) < 0.4) p.y = g; } } break; } e._mlZ = p.z; };
    for (const e of (G.enemies && G.enemies.list) || []) { if (!e.alive || e._rep || e.boss || e.custom || !e.def || e.def.flyer || e.def.hover || e.grounded === false) { if (e._mlZ !== undefined) e._mlZ = undefined; continue; } ride(e, Math.min(0.6, e.r || (e.def && e.def.r) || 0.4), Math.min(1.8, e.height || 1.6)); }
    for (const a of (G.combat && G.combat.allies) || []) if (a.up && a.pos && !a.dead) ride(a, 0.35, 1.7);
  }
  { const t0 = F.tickMovers; F.tickMovers = function (w, dt) { if (w && w.mall) return carry(w, dt); return t0.apply(this, arguments); }; }

  // ================================================================ in place of what the other fields have (props.js), for the time a place of this
  // field is made: a crate is cartons, a barrel a litter bin or (it bursts) a gas bottle for balloons, an urn a pot with a plant
  const PR0 = {}, one = (w, x, y, z, ry, fn) => { const B = new G.Batch(); fn(B, ID); const g = new THREE.Group(); for (const m of B.build(w.mats, g, true, null)) m.receiveShadow = true; g.position.set(x, y, z); g.rotation.y = ry || 0; return g; };
  const own = (d, w0, n0, draw) => { w0.deferred.splice(n0); hookBreak(); d.mlThing = true; w0.deferred.push((grp) => { const g = draw(); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); grp.add(g); d.mesh = g; }); return d; };
  function mlCrate(w0, x, z, y, rng, s) { s = s || (rng ? rng.range(0.8, 1.05) : 0.92); const n0 = w0.deferred.length, d = PR0.crate(w0, x, z, y, null, s), k = hsh(x, z, 80); d.shards = 'brCard'; return own(d, w0, n0, () => one(w0, x, y || 0, z, 0, (B, m) => BF.cartons(B, m, s, [1, 1, 1], k))); }
  function mlBarrel(w0, x, z, y, rng, explosive) {
    const n0 = w0.deferred.length, d = PR0.barrel(w0, x, z, y, null, explosive), k = hsh(x, z, 81), r = (d.col.x1 - d.col.x0) / 2; d.shards = 'mlPlas'; d.mat = 'wood'; d.surf = d.col.surf = 'metal'; if (!explosive) d.col.y1 = (y || 0) + 0.94; else d.col.y1 = (y || 0) + 1.3;
    return own(d, w0, n0, () => one(w0, x, y || 0, z, k * 6, (B, m) => {
      if (explosive) { const R = r * 0.98, c = [0.62, 0.085, 0.06]; B.geo('mlKeep', lathe('mlGas' + R.toFixed(2), [[0, 0], [R * 0.94, 0], [R, 0.04], [R, 0.86], [R * 0.93, 0.98], [R * 0.7, 1.08], [R * 0.3, 1.13], [0, 1.13]], 24), m, { tint: c }); for (const h of [0.2, 0.74]) B.geo('mlKeep', lathe('mlGh' + h + R.toFixed(2), [[R * 1.004, h], [R * 1.012, h + 0.01], [R * 1.012, h + 0.05], [R * 1.004, h + 0.06]], 24), m, { tint: [0.93, 0.9, 0.85] }); tube(B, m, 'mlSteel', [0, 1.12, 0], [0, 1.26, 0], 0.035, [0.8, 0.7, 0.4], 10); tube(B, m, 'mlSteel', [-0.09, 1.24, 0], [0.09, 1.24, 0], 0.022, [0.7, 0.7, 0.72], 8); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = a + Math.PI / 4; tube(B, m, 'mlSteel', [Math.cos(a) * 0.13, 1.28, Math.sin(a) * 0.13], [Math.cos(b) * 0.13, 1.28, Math.sin(b) * 0.13], 0.014, [0.6, 0.6, 0.62], 6); if (i % 2) tube(B, m, 'mlSteel', [Math.cos(a) * 0.13, 1.08, Math.sin(a) * 0.13], [Math.cos(a) * 0.13, 1.28, Math.sin(a) * 0.13], 0.012, [0.6, 0.6, 0.62], 6); } for (const s of [-1, 1]) { const g = B._grp('mlKeep'), z1 = s * (R + 0.004), T3 = [[-0.12, 0.38], [0.12, 0.38], [0, 0.6]].map(([a, b]) => [a, b, z1 * Math.sqrt(1 - Math.min(0.9, (a / R) ** 2)) + s * 0.006]); quad(g, [T3[0], T3[1], T3[2], T3[2]], [0, 0, s], UV4, [1, 0.8, 0.1]); } }
      else { const R = r * 0.94; B.geo('mlSteel', lathe('mlBin' + R.toFixed(2), [[R * 0.94, 0.0], [R, 0.03], [R, 0.86], [R * 1.05, 0.88], [R * 1.05, 0.93], [R * 0.72, 0.94], [R * 0.7, 0.86]], 24), m, { tint: [0.62, 0.63, 0.66] }); B.geo('mlPlas', lathe('mlBinT' + R.toFixed(2), [[0, 0.87], [R * 0.72, 0.87]], 24), m, { tint: [0.03, 0.03, 0.03] }); B.geo('mlPlas', lathe('mlBinB' + R.toFixed(2), [[R * 1.006, 0.62], [R * 1.012, 0.63], [R * 1.012, 0.74], [R * 1.006, 0.75]], 24), m, { tint: mul(PAL[Math.floor(k * 10)], 1) }); }
    }));
  }
  function mlUrn(w0, x, z, y, rng) {
    const n0 = w0.deferred.length, d = PR0.urn(w0, x, z, y, rng), s = (d.col.y1 - d.col.y0) / 0.85, k = hsh(x, z, 82); d.shards = 'mlPlas'; d.col.y1 = (y || 0) + 0.5 * s;
    return own(d, w0, n0, () => one(w0, x, y || 0, z, k * 6, (B, m0) => { const m = m0.clone().scale(V(s, s, s)); B.geo('mlPaint', lathe('mlPot', [[0, 0], [0.2, 0], [0.29, 0.42], [0.31, 0.43], [0.31, 0.5], [0.27, 0.5], [0.26, 0.44], [0, 0.44]], 20), m, { tint: mul(PAL[4 + Math.floor(k * 5)], 0.95) }); const g = B._grp('mlLeaf'); for (let i = 0; i < 11; i++) { const a = i * 2.4, e = 0.9 - i / 18 * 0.7, dx = Math.cos(a), dz = Math.sin(a), L = 0.5, p = [dx * 0.06, 0.43, dz * 0.06], q = [p[0] + dx * Math.cos(e) * L * 0.6, 0.43 + Math.sin(e) * L * 0.6, p[2] + dz * Math.cos(e) * L * 0.6], t = [q[0] + dx * L * 0.4, q[1] + 0.02, q[2] + dz * L * 0.4], W = 0.05, S2 = (v, j) => [(v[0] + -dz * W * j) * s, v[1] * s, (v[2] + dx * W * j) * s], c = [0.20 + 0.09 * hsh(i, k * 50, 83), 0.145, 0.06]; quad(g, [S2(p, -0.4), S2(p, 0.4), S2(q, 1), S2(q, -1)], [-dx * Math.sin(e), Math.cos(e), -dz * Math.sin(e)], UV4, mul(c, 0.8)); quad(g, [S2(q, -1), S2(q, 1), S2(t, 0.1), S2(t, -0.1)], [0, 1, 0], UV4, c); } }));
  }
  const hookBreak = () => {
    const C = G.combat; if (!C || !C.breakDestructible || C.breakDestructible._ml) return; const b0 = C.breakDestructible;
    const fn = function (d) { if (!d || !d.mlThing || !d.alive || !G.world) return b0.apply(this, arguments); const M = G.world.mats, has = Object.prototype.hasOwnProperty.call(M, 'wood'), wd = M.wood; M.wood = M[d.shards] || wd; try { b0.apply(this, arguments); } finally { if (has) M.wood = wd; else delete M.wood; } };
    for (const k in b0) fn[k] = b0[k]; fn._ml = true; C.breakDestructible = fn;
  };
  // (a column: square, clad in steel at its foot)
  function mlPillar(w0, x, z, y0, h, r) { const s = Math.max(0.3, (r || 0.4) * 1.05), top = Math.min(y0 + h, w0.ceilingY ?? 99); bx(w0, 'mlWall', x - s, y0, z - s, x + s, top, z + s); if (top - y0 > 2) for (const n of [-1, 1]) if (hsh(z + n, x, 272) < 0.25) stick(w0, hsh(x + n, z, 259) < 0.5 ? DEC.spall : DEC.crack, 'z', x + n * (s + 0.007), z, y0 + 0.9 + hsh(z, x + n, 259) * 1.2, s * 1.5, s * 1.7, 0, n); bx(w0, 'mlSteel', x - s - 0.015, y0, z - s - 0.015, x + s + 0.015, y0 + 0.4, z + s + 0.015, [0.6, 0.61, 0.65], { uv: 1.2 }); stop(w0, x - s, y0, z - s, x + s, top, z + s, 'stone', 'mlWall'); }
  const SWAP = { torch: noop, pillarRound: mlPillar, pillarSquare: (w0, x, z, y0, h, s) => mlPillar(w0, x, z, y0, h, (s || 0.9) / 2), brazier: noop, candles: noop, chandelier: noop, chain: noop, banner: noop, web: noop, vines: noop, bones: noop, skull: noop, rug: noop, rubble: noop, crate: mlCrate, barrel: mlBarrel, urn: mlUrn };
  let busy = false;
  const within = (fn) => { if (busy) return fn(); const PR = G.Props, was = {}; for (const k in SWAP) { was[k] = PR[k]; PR[k] = SWAP[k]; } PR0.crate = was.crate; PR0.barrel = was.barrel; PR0.urn = was.urn; busy = true; try { return fn(); } finally { busy = false; for (const k in was) PR[k] = was[k]; } };
  F.gen.mall = (...a) => { if (G.Run && G.Run.NO_BLUE) G.Run.NO_BLUE.add('mall'); return within(() => genMall(...a)); };

  // ---------------------------------------------------------------- what climbs out of the ground (graves.js): here a place where the floor's slabs have sunk and
  // stand up round a black hole. The same rules
  const hookGraves = () => {
    const Gr = G.Graves; if (!Gr || !Gr.build || Gr.build._ml) return; const b0 = Gr.build;
    const fn = function (w) {
      const r = b0.apply(this, arguments); if (!w || w.biome !== 'mall') return r;
      for (const o of Gr.list || []) {
        for (const m of o.g.children) if (m !== o.ring && m !== o.glow) m.visible = false; Gr.bare(o);
        const hg = one(w, 0, 0, 0, 0, (B, m) => { quad(B._grp('mlPlas'), [[-0.62, 0.012, 0.62], [0.62, 0.012, 0.62], [0.62, 0.012, -0.62], [-0.62, 0.012, -0.62]], [0, 1, 0], UV4, [0.012, 0.012, 0.014]); for (let i = 0; i < 12; i++) { const a = i * 0.5236 + (hsh(i, o.x, 90) - 0.5) * 0.3, rr = 0.62 + hsh(i, o.z, 91) * 0.16, q = m.clone().multiply(MM(Math.cos(a) * rr, 0.03 + hsh(i, o.x, 92) * 0.05, Math.sin(a) * rr, 0.25 + hsh(i, o.z, 93) * 0.5, -a + Math.PI / 2, (hsh(i, 3, 94) - 0.5) * 0.4)), s = 0.13 + hsh(i, 5, 95) * 0.1; bxm(B, q, 'mlTile', -s, -0.03, -s * 0.8, s, 0.012, s * 0.8, { uv: 2.4, g: 0 }); } });
        hg.scale.setScalar(1 / 1.3); hg.position.set(0, 0, 0.15); o.g.add(hg); o.glow.visible = false; o.ring.position.z = 0.15; o.say = '🕳️ 床の穴で何かがうごめいている… 範囲にとどまると敵が湧く';
      }
      return r;
    };
    for (const k in b0) fn[k] = b0[k]; fn._ml = true; Gr.build = fn;
  };

  // ================================================================ the other places of a run through this field
  // the front of a shop that is shut, drawn flat on a wall (nothing to bump into, no more than a hand deep): the shutter, its board, its sign
  function front(w, ax, at, mid, n, y, wd, i, on) {
    const ry = ax === 'x' ? (n > 0 ? 0 : Math.PI) : n * Math.PI / 2, m = ax === 'x' ? MM(mid, y, at + n * 0.03, 0, ry, 0) : MM(at + n * 0.03, y, mid, 0, ry, 0), B = w.batch, h = wd / 2, st = [0.55, 0.52, 0.47];
    // (one in three has no shutter down: what was left on its shelves, behind a pane or the teeth of one)
    if (hsh(mid, at + y, 77) < 0.36) {
      const l = on ? 0.95 : 0.8, z = at + n * 0.045, pq = hsh(at + y, mid, 260); bxm(B, m, 'mlPaint', -h, 0, -0.02, h, 0.35, 0.07, { uv: 2, tint: [0.5, 0.48, 0.43], g: 0 }); bxm(B, m, 'mlPaint', -h, 0.35, -0.02, h, 3.1, 0.004, { uv: 2, tint: mul(PAL[(i * 3 + 4) % 10], 0.8 * l), g: 0 });
      for (let r = 0; r < 4; r++) { const yy = y + 0.45 + r * 0.64; for (let c = 0; c < 3; c++) { const a0 = mid - h + 0.2 + c * (wd - 0.4) / 3; goods(w, (i + r + c) % 8, ax, z, a0 + 0.05, a0 + (wd - 0.4) / 3 - 0.05, yy, yy + 0.46, n, [l, l, l], hsh(mid + c, r, 78)); } bxm(B, m, 'mlSteel', -h + 0.16, 0.41 + r * 0.64, 0, h - 0.16, 0.45 + r * 0.64, 0.05, { uv: 1.2, tint: st, g: 0 }); }
      { const o = ax === 'x' ? [mid - h, y + 0.35, at + n * 0.105] : [at + n * 0.105, y + 0.35, mid - h]; if (pane(w, o, ax === 'x' ? [1, 0, 0] : [0, 0, 1], [0, 1, 0], ax === 'x' ? [0, 0, n] : [n, 0, 0], wd, 2.75, pq) === 2 && y < 0.1) { if (ax === 'x') lay(w, DEC.shards, mid, 0.012, at + n * 0.7, 1.9, 1.2, 0); else lay(w, DEC.shards, at + n * 0.7, 0.012, mid, 1.2, 1.9, 0); } } for (const x of [-wd / 6, wd / 6]) bxm(B, m, 'mlSteel', x - 0.03, 0.35, 0, x + 0.03, 3.1, 0.085, { uv: 1.2, tint: st, g: 0 }); bxm(B, m, on ? 'mlLamp' : 'mlPlas', -h + 0.2, 3.02, 0.02, h - 0.2, 3.07, 0.07, { tint: on ? [0.8, 0.72, 0.58] : [0.1, 0.095, 0.08], g: 0 }); if (on) { const t = at + n * 0.5; lampsOf(w).push(ax === 'x' ? [mid, t, y + 3.1, h - 0.2, 0.15, 0.7, false] : [t, mid, y + 3.1, 0.15, h - 0.2, 0.7, false]); }
    } else { roller(B, m, wd - 0.3, 3.1, mul([1.15, 1.15, 1.15], 0.8 + 0.4 * hsh(mid, y + at, 261)), hsh(mid + 2, at + y, 262)); if (hsh(mid, at + y, 263) < 0.42) stick(w, hsh(mid, at + y, 264) < 0.3 ? DEC.tag : DEC.run, ax, at + n * 0.062, mid, y + 1.6, 2, 2, 0, n); }
    for (const s of [-1, 1]) bxm(B, m, 'mlSteel', Math.min(s * h, s * (h - 0.16)), 0, -0.02, Math.max(s * h, s * (h - 0.16)), 4.2, 0.06, { uv: 1.2, tint: st, g: 0.4 }); bxm(B, m, 'mlPaint', -h, 3.1, -0.02, h, 4.2, 0.08, { uv: 2, tint: mul(PAL[(i * 3 + 1) % 10], 0.85), g: 0 }); const o = at + n * 0.15; sign(w, i, ax, o, mid, y + 3.65, 1.75, n, on ? 1 : 0.35, 0.036);
  }
  // fronts all along a wall from a to b, wd apart, leaving out what skip says
  function fronts(w, ax, at, a, b, n, y, wd, k, skip) { const c = Math.floor((b - a) / wd), s = (b - a) / Math.max(1, c); for (let i = 0; i < c; i++) { const mid = a + (i + 0.5) * s; if (skip && skip(mid - s / 2, mid + s / 2)) continue; front(w, ax, at, mid, n, y, s - 0.3, Math.floor(hsh(mid, at + y, 60 + k) * 12), hsh(at + y, mid, 61 + k) < 0.16); } }
  const lampRows = (w, x0, z0, x1, z1, y, sx, sz) => { const nx = Math.max(1, Math.round((x1 - x0) / sx)), nz = Math.max(1, Math.round((z1 - z0) / sz)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = x0 + (i + 0.5) * (x1 - x0) / nx, z = z0 + (j + 0.5) * (z1 - z0) / nz; lamp(w, x, z, y, 0.7, 0.1, null, hsh(x, z, 141) < 0.66 ? 0 : 1); } };
  const roofAt = (w, x0, z0, x1, z1, y, main, mk) => { const c = stop(w, x0, y, z0, x1, y + 1.2, z1, 'stone', mk || 'mlCeil'); c.vault = true; const a = stop(w, x0, y + 2.04, z0, x1, y + 3.2, z1, 'stone', 'mlCeil'); a.vault = true; if (main) w.ceilingY = y; return c; };

  // ---- the merchant's hall and the rooms: a small square of the mall, shut shops round it under a high ceiling
  const RH = 9.4;
  // ceilings high over a room come open here and there, with a little of it on the floor by the walls
  function holes(S, x0, z0, x1, z1, y, n) { const w = S.w; for (let i = 0, k = 0; i < 60 && k < n; i++) { const x = x0 + hsh(i, x1, 266) * (x1 - x0 - 2.6), z = z0 + hsh(i, z1, 267) * (z1 - z0 - 2); if (lampsOf(w).some((q) => Math.abs(q[2] - y) < 0.1 && q[0] > x - 1.5 && q[0] < x + 3.7 && q[1] > z - 1 && q[1] < z + 2.9) || hsh(i, 5, 268) < 0.2) continue; torn(w, x, z, y - 0.002, i, null); k++; if (freeAt(S, 0, x - 0.3, z - 0.3, x + 2.4, z + 2)) lay(w, DEC.dust, x + 1, 0.014, z + 0.9, 2.3, 2.1, i); } }
  // the storey over: a gallery down either side on its piers, shut shops along it too; under it what stood in the way of the crowd - tubs of green,
  // benches, a stall, tables, a plan of the place - all well clear of the middle, where the room's own things are
  function galleries(S, rng, RW, RD, GW, h) {
    const w = S.w, y = FH, d0 = 5;
    for (const s of [0, 1]) {
      const at = s ? RW - GW : GW, n = s ? -1 : 1, xa = s ? at : 0, xb = s ? RW : GW, X = (v) => (s ? RW - v : v), y0 = y - SLAB, c = [0.8, 0.8, 0.8];
      stop(w, xa, y0, d0, xb, y, RD, 'stone', 'mlTile'); quad(w.batch._grp('mlCeil'), [[xa, y0, d0], [xb, y0, d0], [xb, y0, RD], [xa, y0, RD]], [0, -1, 0], [[xa / 2.4, d0 / 2.4], [xb / 2.4, d0 / 2.4], [xb / 2.4, RD / 2.4], [xa / 2.4, RD / 2.4]], c); quad(w.batch._grp('mlTile'), [[xa, y, RD], [xb, y, RD], [xb, y, d0], [xa, y, d0]], [0, 1, 0], [[xa / 2.4, RD / 2.4], [xb / 2.4, RD / 2.4], [xb / 2.4, d0 / 2.4], [xa / 2.4, d0 / 2.4]], c);
      face(w, 'mlPaint', 'z', at, d0, RD, y0, y, n, 2, [0.85, 0.83, 0.78], { foot: 0 }); face(w, 'mlPaint', 'x', d0, xa, xb, y0, y, -1, 2, [0.85, 0.83, 0.78], { foot: 0 }); strip(w, 'z', at + n * 0.004, d0, RD, y - 0.5, y - 0.43, n, [1, 0.93, 0.8], 0.2); edge(w, 'z', at, d0, RD, y, n); rail(w, y, 'z', at, d0, RD, n, 1); rail(w, y, 'x', d0, xa, xb, -1, 1);
      for (let z = d0 + 2; z < RD - 1; z += 3.2) lamp(w, X(GW / 2), z, y0, 0.16, 0.16, [1, 0.9, 0.72], hsh(z, at, 265) < 0.45 ? 1 : 0);
      for (const z of [d0 + 1, 13.5, 21.5, RD - 3.5]) { const x = X(GW - 0.5); wall(S, 0, x - 0.32, 0, z - 0.32, x + 0.32, y0, z + 0.32, [0.92, 0.91, 0.89]); bx(w, 'mlSteel', x - 0.34, 0, z - 0.34, x + 0.34, 0.35, z + 0.34, [0.55, 0.56, 0.6], { uv: 1.2 }); pic(w, 'mlPost', POST_UV(Math.floor(hsh(x, z, 98) * 8)), 'z', x + n * 0.325, z - 0.27, z + 0.27, 1.1, 1.91, n, [0.9, 0.9, 0.9]); }
      w.addLight(X(GW / 2), 3.4, RD / 2, { flame: 0, emit: false, steady: true, intensity: 3, range: 11, color: '#ffd39a', prio: 0.8 });
      // (between the piers, and by the wall)
      const x = X(GW - 0.6); plant(S, 0, x, 8.6, 1.0, false); bench(S, 0, x, 10.2, 1.6, 'z'); plant(S, 0, x, 11.8, 1.0, false); plant(S, 0, x, 23.6, 1.0, false); bench(S, 0, x, 25.2, 1.6, 'z'); plant(S, 0, x, 26.8, 1.0, false);
      if (s) { kiosk(S, 0, X(2.3), 10.2, Math.floor(rng.next() * 10)); table(S, 0, X(2.2), 24.4, 1, 4); table(S, 0, X(2.2), 28.2, 2, 4); } else { table(S, 0, X(2.2), 9, 0, 4); table(S, 0, X(2.2), 12.6, 3, 4); kiosk(S, 0, X(2.3), 25.6, Math.floor(rng.next() * 10)); }
    }
    board(S, 0, RW / 2 - 5.2, RD - 3.2, 'x'); for (const e of [-1, 1]) plant(S, 0, RW / 2 + e * 9.6, RD - 2, 1.1, true);
  }
  function roomShell(w0, rng, RW, RD, o) {
    mats(w0); w0._dressed = true; w0.indoor = w0.indoor || true; const S = sheet(w0, RW, RD, 1), cx = RW / 2, cz = RD / 2 + 1, shop = o.kind === undefined || RW > 42, GW = shop ? 0 : 6; S.fl[0].fill(1);
    // the floor: boards under the galleries, a dark border, and about the middle a square of dark and pale in turn, a ring round it
    each(S, 0, 0, RW, RD, (i, x, z) => {
      const dx = Math.abs(x + 0.5 - cx), dz = Math.abs(z + 0.5 - cz), m = Math.max(dx, dz), wd = shop ? 17 : 12.5;
      if (GW && (x < GW || x >= RW - GW)) S.fl[0][i] = 3; else if (z === 5 || z === RD - 4 || x === GW || x === RW - GW - 1) S.fl[0][i] = 2; else if (m < wd - 5) S.fl[0][i] = ((x >> 1) + (z >> 1)) % 2 ? 2 : 1; else if (m > wd - 4 && m < wd - 2) S.fl[0][i] = 2;
      // (pools of light down the middle, dimmer towards the walls)
      S.lum[0][i] = GW && (x < GW || x >= RW - GW) ? 0.74 : Math.max(0.68, 1.04 - 0.024 * Math.max(0, m - 5));
    });
    stop(w0, 0, -3, 0, RW, 0, RD, 'stone', 'mlTile'); flatCells(S, 0, 0, false, (i) => S.fl[0][i], (k) => [FM[k][0], FM[k][1], k === 1 ? [0.88, 0.83, 0.76] : k === 2 ? [2.0, 1.75, 1.45] : [1, 1, 1]]);
    const ex = gates(S, rng, RH, { gates: o.gates }); bounds(S, RH, ex.map((e) => e.x)); S.shut(); for (const e of ex) sign(w0, 16, 'x', 0.37, e.x, DOOR + 1.35, 3.1, 1, 1.05);
    flatCells(S, 0, RH, true, () => 1, () => ['mlCeil', 2.4, [1, 1, 1]]); roofAt(w0, 0, 0, RW, w0.arrCove ? RD - 0.1 : RD + 1, RH, true); lampRows(w0, 3, 3, RW - 3, RD - 3, RH, 5, 5);
    for (const s of [0, 1]) { fronts(w0, 'z', s ? RW : 0, 1, RD - 1, s ? -1 : 1, 0, 6.4, s); fronts(w0, 'z', s ? RW : 0, 1, RD - 1, s ? -1 : 1, GW ? FH : 4.8, 6.4, s + 5); }
    for (const s of [-1, 1]) { const m = s < 0 ? (1 + cx - 4) / 2 : (cx + 4 + RW - 1) / 2; fronts(w0, 'x', RD, s < 0 ? 1 : cx + 4, s < 0 ? cx - 4 : RW - 1, -1, 0, 6.4, 7 + s); poster(S, 0, 'x', RD, m - 2.2, -1, null, 5.3); poster(S, 0, 'x', RD, m + 2.2, -1, null, 5.3); }
    // (sheets on the wall of the ways out, clear of them and of what is hung over them)
    { const g = [0.6 - 3.4].concat(ex.map((e) => e.x), [RW - 0.6 + 3.4]).sort((p, q) => p - q); for (let i = 0; i < g.length - 1; i++) { const a = g[i] + 3.4, b = g[i + 1] - 3.4; if (b - a > 2.3) wallBits(S, 'x', 0, a - 0.3, b + 0.3, 1); } }
    for (const [x, z] of [[cx, RD * 0.3], [cx, RD * 0.72]]) w0.addLight(x, 4.6, z, { flame: 0, emit: false, steady: true, intensity: 5, range: 17, color: '#ffdcae', prio: 1 });
    // (beams across the ceiling, cloths hung from the outer ones)
    for (let z = 6; z < RD - 2; z += 7) { bx(w0, 'mlSteel', 0, RH - 0.5, z - 0.16, RW, RH, z + 0.16, [0.48, 0.45, 0.41]); stop(w0, 0, RH - 0.5, z - 0.16, RW, RH, z + 0.16, 'metal', 'mlSteel').navIgnore = true; for (const s of [-1, 1]) cloth(w0, cx + s * (shop ? 17.5 : 11), z, RH - 0.55, 'x', Math.floor(hsh(z, s, 97) * 8)); }
    if (GW) galleries(S, rng, RW, RD, GW, RH); fallen(S, 0, 1, 1, RW - 1, RD - 1, 130, Math.round(RW * 7 + RD)); holes(S, GW + 1, 2, RW - GW - 1, RD - 2, RH, 7); lampMap(w0, RW, RD, [CLR, RH], true, (L, x, z) => (L ? GW && (x < GW || x >= RW - GW) : S.wl[0][z * RW + x]));
  }

  // ---- the way to the guardian: a passage of shut shops, the stall's bay half way down, a pair of steel doors that slide aside; the guardian's hall: the
  // mall's event square, as wide as every field's, 15 m high, two storeys of fronts round it, eight square piers with lit sheets, a glass roof over its middle
  const GATE = 3.2, RHW = 5.5, BH = 15, RDH = 6.6;
  F.SHELL.mall = Object.assign({}, F.SHELL.hall, {
    outdoor: false, shafts: false, perim: () => ({}),
    ring(w0, rng, RW, AD) { roofAt(w0, 0, 0, RW, AD, BH, true); },
    road(w0, rng, RW, AD, RD) {
      const cx = RW / 2, gz0 = AD, gz1 = AD + 3, h = RDH, HC = BH + 1, nz = gz1 + (RD - gz1) * 0.5, Q = w0._mlB; Q.nz = nz; Q.RD = RD;
      stop(w0, 0, -3, gz1, RW, 0, RD, 'stone', 'mlTile'); stop(w0, 0, 0, gz1, cx - RHW, HC, nz - 5); stop(w0, 0, 0, nz + 5, cx - RHW, HC, RD); stop(w0, 0, 0, nz - 5, cx - RHW - 6, HC, nz + 5); stop(w0, cx + RHW, 0, gz1, RW, HC, RD);
      { const c = stop(w0, cx - RHW - 7, h, gz1, cx + RHW + 1, h + 1.2, w0.arrCove ? RD - 0.1 : RD + 1, 'stone', 'mlCeil'); c.vault = true; } w0.ceilingRoad = h; { const c = stop(w0, 0, HC + 0.84, gz0, RW, HC + 2, RD + 1); c.vault = true; }
      const dh = 3.6; stop(w0, 0, 0, gz0, cx - GATE, HC, gz1); stop(w0, cx + GATE, 0, gz0, RW, HC, gz1); stop(w0, cx - GATE, dh, gz0, cx + GATE, HC, gz1).navIgnore = true;
      const col = w0.addCollider(cx - GATE, 0, gz0 + 1.2, cx + GATE, dh, gz1 - 0.6, { surf: 'metal' }); col.vis = true; col.noFire = true;
      const door = { x: cx, gate: GATE, dh, z: (gz0 + gz1) / 2 + 0.3, col, k: 0, mesh: null, state: 'closed' }; col.follow = () => door.mesh; w0.slideDoor = door; w0.bossGate = { x: cx, z0: gz0, z1: gz1, w: GATE * 2, pc: null, slide: door };
      const S = Q.S; for (let z = RD - 14, s = 1; z > gz1 + 8; z -= 8, s = -s) { if (Math.abs(z - nz) < 7.5) continue; bench(S, 0, cx + s * (RHW - 0.5), z, 1.8, 'z'); for (const q of [-1.6, 1.6]) plant(S, 0, cx + s * (RHW - 0.55), z + q, 0.85, q > 0); }
      const bxx = cx - RHW - 6 + 0.95; return { nz, side: -1, stands: [-3.2, -1.2, 0.8].map((dz) => [bxx, nz + dz]), heal: [bxx, nz + 3.6] };
    },
    dress(w0, rng, RW, AD) {
      const Q = w0._mlB, S = Q.S, cx = RW / 2, gz1 = AD + 3, { RD, nz } = Q, c = [1, 1, 1], xl = cx - RHW, xr = cx + RHW, dh = 3.6; delete w0._mlB;
      // the hall
      each(S, 0, 0, RW, AD, (i, x, z) => { const d = Math.max(Math.abs(x + 0.5 - cx), Math.abs(z + 0.5 - (AD / 2 - 2))); S.fl[0][i] = (d > 10 && d < 12) || x < 2 || x >= RW - 2 || z < 1 || z >= AD - 2 ? 2 : 1; }); each(S, 0, AD, RW, RD, (i, x, z) => { S.fl[0][i] = (x + 1 > xl - 6 && x < xl && z + 1 > nz - 5 && z < nz + 5) || (x + 1 > xl && x < xr) ? (x < xl + 0.9 && x > xl - 1.1 ? 2 : 1) : 0; });   // (every cell the way touches: its walls stand in the middle of cells)
      flatCells(S, 0, 0, false, (i) => S.fl[0][i], (k, x, z) => [z < AD ? (k === 2 ? 'mlHallD' : 'mlHall') : FM[k][0], FM[k][1], [1, 1, 1]]);
      face(w0, 'mlWall', 'z', 0, 0, AD, 0, BH + 1.2, 1, 2.4, c); face(w0, 'mlWall', 'z', RW, 0, AD, 0, BH + 1.2, -1, 2.4, c); let x = 0; const ex = Q.ex; for (const e of ex) { face(w0, 'mlWall', 'x', 0, x, e.x - 2.5, 0, BH + 1.2, 1, 2.4, c); face(w0, 'mlWall', 'x', 0, e.x - 2.5, e.x + 2.5, DOOR, BH + 1.2, 1, 2.4, c, { foot: 0 }); x = e.x + 2.5; } face(w0, 'mlWall', 'x', 0, x, RW, 0, BH + 1.2, 1, 2.4, c); for (const [a, b] of [[0, cx - GATE], [cx + GATE, RW]]) face(w0, 'mlWall', 'x', AD, a, b, 0, BH + 1.2, -1, 2.4, c); face(w0, 'mlWall', 'x', AD, cx - GATE, cx + GATE, dh, BH + 1.2, -1, 2.4, c, { foot: 0 });
      const near = (a, b) => ex.some((e) => b > e.x - 3.4 && a < e.x + 3.4), door = (a, b) => b > cx - GATE - 0.6 && a < cx + GATE + 0.6; for (const y of [0, 5]) { for (const s of [0, 1]) fronts(w0, 'z', s ? RW : 0, 1, AD - 1, s ? -1 : 1, y, 7.4, s + y); fronts(w0, 'x', 0, 1, RW - 1, 1, y, 7.4, 11 + y, near); fronts(w0, 'x', AD, 1, RW - 1, -1, y, 7.4, 13 + y, door); }
      for (const [ax, at, a, b, n] of [['z', 0, 0, AD, 1], ['z', RW, 0, AD, -1], ['x', 0, 0, RW, 1], ['x', AD, 0, RW, -1]]) { for (const y of [4.62, 9.62]) strip(w0, ax, at + n * 0.012, a, b, y, y + 0.09, n, [1, 0.9, 0.72], 0.16); scars(w0, ax, at, a, b, 9.8, 14.6, n, 0.9); }
      // (sheets as tall as a storey on the bare wall over the shops)
      for (const [ax, at, len, n] of [['z', 0, AD, 1], ['z', RW, AD, -1], ['x', 0, RW, 1], ['x', AD, RW, -1]]) highSheets(w0, ax, at, 1, len - 1, 10.05, n, (u) => ax !== 'x' || at !== 0 || !ex.some((e) => Math.abs(e.x - u) < 2));
      hallFloor(S, cx, AD / 2 - 2, RW, AD); lampMap(w0, RW, w0.D, [RDH, BH], true, (L, x, z) => !S.fl[0][z * RW + x] || S.wl[0][z * RW + x] || (z >= AD && z < AD + 3 && Math.abs(x + 0.5 - cx) > GATE), (L, x, z) => L === 1 && x >= 16 && x < RW - 16 && z >= 14 && z < AD - 18);
      // (its ceiling: a wide border of panels, the glass roof let into the middle)
      const B1 = w0.batch, RB = new G.Batch(); const m0 = 16, m1 = RW - 16, n0 = 14, n1 = AD - 18; flatCells(S, 0, BH, true, (i) => { const xx = i % RW, zz = (i / RW) | 0; return zz < AD && !(xx >= m0 && xx < m1 && zz >= n0 && zz < n1) ? 1 : 0; }, () => ['mlCeil', 2.4, c]); for (const [ax, at, a, b, n] of [['z', m0, n0, n1, 1], ['z', m1, n0, n1, -1], ['x', n0, m0, m1, 1], ['x', n1, m0, m1, -1]]) { face({ batch: RB }, 'mlWall', ax, at, a, b, BH, BH + 1.1, n, 2.4, c, { foot: 0 }); }
      { const g = w0.batch._grp('mlSky'), y = BH + 1.1; quad(g, [[m0, y, n0], [m1, y, n0], [m1, y, n1], [m0, y, n1]], [0, -1, 0], [[0, 0], [1.1, 0], [1.1, 1.1], [0, 1.1]], c); w0.batch = RB; for (let q = m0; q <= m1; q += 4) bx(w0, 'mlSteel', q - 0.07, BH + 0.02, n0, q + 0.07, BH + 0.6, n1, [0.52, 0.49, 0.45], { uv: 1.2 }); for (let q = n0; q <= n1; q += 4) bx(w0, 'mlSteel', m0, BH + 0.05, q - 0.07, m1, BH + 0.55, q + 0.07, [0.52, 0.49, 0.45], { uv: 1.2 }); w0.batch = B1; panes(w0, m0, n0, m1, n1, BH + 0.62, 4); for (const [bx0, bz0, bk] of [[cx - 7, n0 + 7, 0.9], [cx + 5, n0 + 17, 0.5], [cx - 4, n1 - 7, 0.7]]) beam(w0, bx0, BH + 0.6, bz0, 3.4, bk); w0.deferred.push((grp) => { RB.build(w0.mats, grp, false, null); }); }   // (the ribs throw no shadow: the floor would be a net of them)
      lampRows(w0, 2, 2, RW - 2, n0 - 1, BH, 6, 5); lampRows(w0, 2, n1 + 1, RW - 2, AD - 2, BH, 6, 5); for (const a of [2, m1 + 1]) lampRows(w0, a, n0, a + 13, n1, BH, 6, 6); holes(S, 2, 2, RW - 2, n0 - 1, BH, 5); holes(S, 2, n1 + 1, RW - 2, AD - 2, BH, 6); sign(w0, 18, 'x', AD - 0.05, cx, dh + 3.2, 5, -1, 1, 0.045); for (const e of ex) sign(w0, 16, 'x', 0.37, e.x, DOOR + 1.35, 3.1, 1, 1.05);
      // the way there
      const cut = [[gz1, nz - 5], [nz + 5, RD]]; for (const [a, b] of cut) { face(w0, 'mlWall', 'z', xl, a, b, 0, RDH, 1, 2.4, c); fronts(w0, 'z', xl, a + 0.5, b - 0.5, 1, 0, 6.8, 21); } face(w0, 'mlWall', 'z', xr, gz1, RD, 0, RDH, -1, 2.4, c); fronts(w0, 'z', xr, gz1 + 0.5, RD - 0.5, -1, 0, 6.8, 22); face(w0, 'mlWall', 'z', xl - 6, nz - 5, nz + 5, 0, RDH, 1, 2.4, c); face(w0, 'mlWall', 'x', nz - 5, xl - 6, xl, 0, RDH, 1, 2.4, c); face(w0, 'mlWall', 'x', nz + 5, xl - 6, xl, 0, RDH, -1, 2.4, c);
      for (const [a, b] of [[xl, cx - GATE], [cx + GATE, xr]]) face(w0, 'mlWall', 'x', gz1, a, b, 0, RDH, 1, 2.4, c); face(w0, 'mlWall', 'x', gz1, cx - GATE, cx + GATE, dh, RDH, 1, 2.4, c, { foot: 0 }); const cv = w0.arrCove ? 2.6 : 2.5; for (const [a, b] of [[xl, cx - cv], [cx + cv, xr]]) face(w0, 'mlWall', 'x', RD, a, b, 0, RDH, -1, 2.4, c); face(w0, 'mlWall', 'x', RD, cx - cv, cx + cv, w0.arrCove ? 6 : DOOR, RDH, -1, 2.4, c, { foot: 0 });
      flatCells(S, 0, RDH, true, (i) => { const zz = (i / RW) | 0; return zz >= gz1 && S.fl[0][i] ? 1 : 0; }, () => ['mlCeil', 2.4, c]); lampRows(w0, cx - 2.6, gz1 + 1, cx + 2.6, RD - 1, RDH, 2.6, 5); lampRows(w0, xl - 5, nz - 4, xl - 1, nz + 4, RDH, 4, 4); sign(w0, 18, 'x', gz1 + 0.05, cx, dh + 1.5, 4.2, 1, 1, 0.045); holes(S, xl + 0.4, gz1 + 1, xr - 0.4, RD - 2, RDH, 5); fallen(S, 0, xl - 5, gz1, xr, RD, 60, 41);
      // (the doorway between, and its two leaves)
      face(w0, 'mlWall', 'z', cx - GATE, AD, gz1, 0, dh, 1, 2.4, [0.85, 0.85, 0.85]); face(w0, 'mlWall', 'z', cx + GATE, AD, gz1, 0, dh, -1, 2.4, [0.85, 0.85, 0.85]); quad(w0.batch._grp('mlCeil'), [[cx - GATE, dh, AD], [cx + GATE, dh, AD], [cx + GATE, dh, gz1], [cx - GATE, dh, gz1]], [0, -1, 0], [[0, 0], [2.6, 0], [2.6, 1.2], [0, 1.2]], [0.8, 0.8, 0.8]); quad(w0.batch._grp('mlDark'), [[cx - GATE, 0.004, gz1], [cx + GATE, 0.004, gz1], [cx + GATE, 0.004, AD], [cx - GATE, 0.004, AD]], [0, 1, 0], [[0, 0], [2.6, 0], [2.6, 1.2], [0, 1.2]], c);
      for (const [z, n] of [[AD, -1], [gz1, 1]]) { for (const s of [-1, 1]) bx(w0, 'mlSteel', cx + Math.min(s * GATE, s * (GATE + 0.3)), 0, Math.min(z, z + n * 0.1), cx + Math.max(s * GATE, s * (GATE + 0.3)), dh + 0.3, Math.max(z, z + n * 0.1), [0.68, 0.65, 0.6], { uv: 1.2 }); bx(w0, 'mlSteel', cx - GATE, dh, Math.min(z, z + n * 0.1), cx + GATE, dh + 0.3, Math.max(z, z + n * 0.1), [0.68, 0.65, 0.6], { uv: 1.2 }); }
      const D3 = w0.slideDoor; w0.deferred.push((grp) => { const g = one(w0, cx, 0, D3.z, 0, (B, m) => { bxm(B, m, 'mlSteel', -GATE, 0, -0.5, GATE, dh, 0.5, { uv: 1.2, tint: [0.72, 0.69, 0.64], g: 0.6 }); for (const s of [-1, 1]) { const f = (a, b, d, e, z, col, mk) => bxm(B, m, mk || 'mlPlas', a, b, Math.min(s * 0.5, s * z), d, e, Math.max(s * 0.5, s * z), { tint: col, g: 0, uv: 1.2 }); f(-0.012, 0, 0.012, dh, 0.503, [0.05, 0.05, 0.06]); for (const q of [-1, 1]) { f(q * 1.6 - 1.2, 1.1, q * 1.6 + 1.2, 1.9, 0.506, [0.44, 0.13, 0.11]); f(q * 1.6 - 1.2, 1.94, q * 1.6 + 1.2, 2.0, 0.506, [0.5, 0.47, 0.4]); f(q * 0.2 - 0.05, 0.9, q * 0.2 + 0.05, 2.1, 0.56, [0.2, 0.2, 0.22], 'mlSteel'); } } }); grp.add(g); D3.mesh = g; });
      S.shut(); w0.ceilingY = BH;
      for (const z of [RD - 6, nz, gz1 + 6]) w0.addLight(cx, 5, z, { flame: 0, emit: false, steady: true, intensity: 4.5, range: 13, color: '#ffe2b6', prio: 0.9 }); for (const [a, b] of [[16, 16], [RW - 16, 16], [16, AD - 16], [RW - 16, AD - 16], [cx, AD / 2]]) w0.addLight(a, 9, b, { flame: 0, emit: false, steady: true, intensity: 8, range: 24, color: '#e6e6e0', prio: 1.1 });
    },
    text: { sub: '— 催事広場へ —', icon: '🎪', obj: '通路の奥の催事広場へ進め' },
  });
  // the floor of the event square: a great star in a ring let into the stone, small squares on their corners between, a walk of two dark lines from the
  // doors; over it what the last show left behind - scraps of paper, balloons gone flat, ribbons. All of
  // it drawn only, in the floor's own stone where it is the floor (it takes the same shadow)
  function hallFloor(S, cx, cz, RW, AD) {
    const w = S.w, D0 = w.batch._grp('mlHallD'), H0 = w.batch._grp('mlHall'), uv = (q) => q.map((p) => [p[0] / 2.4, -p[2] / 2.4]), put = (g, q, c) => quad(g, q, [0, 1, 0], uv(q), c), y = 0.004, at = (r, a, h) => [cx + Math.cos(a) * r, h, cz + Math.sin(a) * r], dk = [0.9, 0.9, 0.95], red = [0.62, 0.30, 0.26], gold = [0.80, 0.66, 0.42];
    const ring = (g, r0, r1, c, n) => { for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n, b = (i + 1) * 2 * Math.PI / n; put(g, [at(r0, b, y), at(r1, b, y), at(r1, a, y), at(r0, a, y)], c); } };
    ring(D0, 8.3, 8.9, dk, 64); ring(H0, 7.9, 8.12, gold, 64); ring(D0, 15.2, 15.5, dk, 80); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 3.0 : 7.4, r1 = i % 2 ? 7.4 : 3.0, b = a + Math.PI / 5, h = y + 0.003; put(H0, [at(0, a, h), at(r1, b, h), at((r + r1) / 2 * 0.955, (a + b) / 2, h), at(r, a, h)], i % 2 ? red : mul(red, 0.78)); }
    const dia = (x, z, r, c, g) => put(g, [[x - r, y, z], [x, y, z + r], [x + r, y, z], [x, y, z - r]], c);
    for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10; dia(cx + Math.cos(a) * 12.1, cz + Math.sin(a) * 12.1, i % 2 ? 0.34 : 0.55, i % 2 ? gold : dk, i % 2 ? H0 : D0); }
    for (let z = 5; z < AD - 3; z += 6) for (let x = 4; x < RW - 2; x += 6) if (Math.hypot(x - cx, z - cz) > 17 && Math.abs(x - cx) > 3.6) dia(x, z, 0.5, dk, D0);
    for (const s of [-1, 1]) { const a = cx + s * 2.7, b = a + 0.36; for (let z = cz + 15.6; z < AD - 2; z += 4) { const e = Math.min(AD - 2, z + 4); put(D0, [[a, y, e], [b, y, e], [b, y, z], [a, y, z]], dk); } }
    fallen(S, 0, 2, 2, RW - 2, AD - 2, 300, 31, true); fallen(S, 0, cx - 9, cz - 9, cx + 9, cz + 9, 60, 37, true);
    // (by the walls, where nobody fights: heaps of what fell off them, and under the glass grass in the joints)
    for (let i = 0; i < 14; i++) { const e = i % 2 ? RW - 1.5 : 1.5, z = 5 + hsh(i, 3, 180) * (AD - 12); heap(w, e, 0, z, 0.9 + hsh(i, 4, 180) * 0.4, hsh(i, 5, 180)); } for (let i = 0; i < 18; i++) { const x = 17 + hsh(i, 1, 269) * (RW - 34), z = 15 + hsh(i, 2, 269) * (AD - 34); tuft(w, x, 0, z, 0.2 + hsh(i, 3, 269) * 0.3, hsh(i, 4, 269)); }
  }
  H.ARENA.mall = function (w0, rng, RW, AD, cx) {
    const s = 1.0, S = w0._mlB.S; for (const z of [15, 29, 43, 57]) for (const q of [-1, 1]) { const x = cx + q * 15; bx(w0, 'mlWall', x - s, 0, z - s, x + s, BH, z + s, [0.95, 0.94, 0.90]); for (const [ax, at, mid, n] of [['x', z, x, -1], ['x', z, x, 1], ['z', x, z, -1], ['z', x, z, 1]]) { const q = hsh(at + n, mid, 270), o = at + n * (s + 0.008); stick(w0, q < 0.12 ? DEC.spall : q < 0.22 ? DEC.crack : DEC.run, ax, o, mid, 4.4 + q * 7, 1.9, 2.4, 0, n); stick(w0, DEC.run, ax, o + n * 0.002, mid, BH - 1.7, 1.98, 3.3, 0, n); if (q > 0.9) climb(w0, ax, at + n * s, mid, 0, 1.9, 2.6 + q * 2, n, q); } bx(w0, 'mlSteel', x - s - 0.03, 0, z - s - 0.03, x + s + 0.03, 0.5, z + s + 0.03, [0.55, 0.56, 0.6], { uv: 1.2 }); stop(w0, x - s, 0, z - s, x + s, BH, z + s, 'stone', 'mlWall'); each(S, x - s, z - s, x + s, z + s, (i) => { S.wl[0][i] = 1; }); w0.bossPillars.push(V(x, 0, z)); const k = Math.floor(hsh(x, z, 66) * 8); [['x', z, x, -1], ['z', x, z, 1], ['x', z, x, 1], ['z', x, z, -1]].forEach(([ax, at, mid, n], i) => { if (hsh(x + i, z, 67) < 0.62) poster2(w0, ax, at + n * s, mid, n, (k + i * 3) % 8, 1.0 + hsh(x + i, z, 68) * 0.9); }); }
  };
  const poster2 = (w0, ax, at, mid, n, k, y) => { const a = mid - 0.8, b = mid + 0.8; pic(w0, 'mlPlas', UV4, ax, at + n * 0.012, a - 0.06, b + 0.06, y - 0.06, y + 2.46, n, [0.2, 0.19, 0.17]); pic(w0, postK(hsh(mid, at, 271)), POST_UV(k), ax, at + n * 0.024, a, b, y, y + 2.4, n, [0.9, 0.9, 0.9]); };
  // (LG.boss in this field: the shared floor, walls, gates and dressing put aside for the time it is built)
  function bossHall(f0, self, args) {
    const fl = H.floors, pe = H.perimeter, ad = H.arenaDressing, st = LG.bossStyle; let Q = null;
    H.floors = (w0, W0, D0) => { mats(w0); w0.indoor = true; w0._dressed = true; w0._fmask.fill(1); stop(w0, 0, -3, 0, W0, 0, D0, 'stone', 'mlTile'); Q = w0._mlB = { S: sheet(w0, W0, w0.D, 1) }; };
    const mine = function (w0, rng, W0, D0, o) { H.perimeter = pe; let ex; try { ex = gates(Q.S, rng, BH, { gates: o.gates, noExits: o.noExits }); } finally { H.perimeter = mine; } Q.ex = ex; let x = 0; const HC = BH + 1; for (const e of ex) { stop(w0, x, -1, -3, e.x - 2.5, HC, 0); x = e.x + 2.5; } stop(w0, x, -1, -3, W0, HC, 0); stop(w0, -3, -1, -3, 0, HC, D0 + 3); stop(w0, W0, -1, -3, W0 + 3, HC, D0 + 3); const cut = w0.arrCove ? 4.6 : 2.5; stop(w0, 0, -1, D0, W0 / 2 - cut, HC, D0 + 3); stop(w0, W0 / 2 + cut, -1, D0, W0, HC, D0 + 3); };
    H.perimeter = mine; H.arenaDressing = noop; LG.bossStyle = function () { return Object.assign({}, st.apply(this, arguments), { arena: 'mall' }); };
    try { return f0.apply(self, args); } finally { H.floors = fl; H.perimeter = pe; H.arenaDressing = ad; LG.bossStyle = st; }
  }

  // ---------------------------------------------------------------- into the shared code (once, when the first place of this field is made)
  let hooked = false;
  // the anomaly that takes the light (depth.js): the lamps, the signs and the lit sheets go out with it
  function lampsOut(on) { const M = G.Tex.materials('mall'), w = G.world; if (!M.mlLamp) return; on = on && !!w && w.biome === 'mall'; for (const k of ['mlLamp', 'mlSign', 'mlPostLit']) for (const m of [M[k], M.vc[k]]) m.color.setScalar(on ? 0.05 : 1); LU.mlO.value = on ? 0.05 : 1; }
  function hooks() {
    if (hooked) return; hooked = true; hookBreak(); hookGraves();
    const GM = G.game; if (GM && GM.setDarkness && !GM.setDarkness._ml) { const d0 = GM.setDarkness, fn = function (on) { const r = d0.apply(this, arguments); lampsOut(!!on); return r; }; for (const k in d0) fn[k] = d0[k]; fn._ml = true; GM.setDarkness = fn; }
  }
  for (const k of ['shop', 'room', 'boss']) { const f0 = LG[k]; if (!f0) continue; LG[k] = function (area, ...r) { if (!(G.Tex && G.Tex.biomeFor && G.Tex.biomeFor(area) === 'mall') || r[1] === 'casino' || [].concat(r[1])[0] === 'sovereign') return f0.call(this, area, ...r);
    hooks(); return within(() => (k === 'boss' ? bossHall(f0, this, [area, ...r]) : f0.call(this, area, ...r))); }; }
  { const base = LG.shellFor; LG.shellFor = (w0) => (w0 && w0.biome === 'mall' ? roomShell : base ? base(w0) : null); }
  ML.T = { mats, bx, shelf, rack, stand, kiosk, bench, plant, board, sign, goods, figure, sheet, SHOPS };
  F._mall = { mats, within, sheet, carry, prof, roll };
})();
