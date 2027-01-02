'use strict';
// 宇宙ステーション (station, the deep): a station gone quiet over a blue planet. White passages, rooms where the light has failed, windows
// with the stars in them; a laboratory, a glasshouse, a hangar, the crew's quarters, stores, the plant that feeds it all.
// Its one thing: everything weighs less (w.gravK, world.js G.gravK) - you leap high and far, and so does whatever else is here.
// The plan (ST.plan) is numbers only, from the area's own dice: rooms and the tubes between them, whole metres, never touching but where one
// opens on another. Every wall of every room is then a row of bays (panel, locker, rack, screen, window) laid along what the plan left
// of it: the boxes that stop you are the same planes the bays are drawn on. A window is let in only where nothing stands outside of it.
// Nothing leads out: outside of the walls there is no ground, and no way to it.
// Nobody has kept it for ten or fifteen years (fieldage.js has the dirt): the white is still white, but half of the lamps are out, most of the
// screens are dead, boards have come off walls and ceilings and lie where they fell, the glasshouse has dried up in parts. What light is left
// where is one thing for all that is drawn in a room (lightsOf): the lamps that burn, the light they give and the tint of what stands under them.
// Also here: the merchant's hall, the rooms, the way to the guardian and its hall, the lift, all of the same make; the sky and the planet.
(function () {
  const ST = (G.Station = {});
  const LG = G.LevelGen, H = LG._, F = G.FieldGen, FB = F._, U = G.U, V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
  const noop = () => {};
  ST.GRAV = 0.42;
  // a number from 0 to 1 by place (the field's dice are not thrown for looks)
  const hsh = (x, z, k) => { let h = Math.imul(Math.round(x * 97) | 0, 374761393) ^ Math.imul(Math.round(z * 89) | 0, 668265263) ^ Math.imul((k | 0) + 1, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

  G.Tex.BIOMES.station = {
    name: '宇宙ステーション', stone: '#c9ced4', stone2: '#8d959e', floor: '#5a626b', trim: '#dfe3e7', rock: '#767e87', wood: '#8b939c', fog: '#0a0f17', fogD: 0.0035, hemiS: '#dfeaf6', hemiG: '#4c5561', amb: 0.42, hemiI: 0.64,
    moon: '#fff4e2', moonI: 1.5, sunDir: [0.92, 0.5, -0.36], torch: '#cfe6ff', flame: '#9fd0ff', cloth: '#2c5f8c', accent: 'bones', floorTex: 'earth', mood: { c: '#a8c8e8', vig: 0.3, p: 0, dread: 0.05, moon: 0.2, edge: '#0b1624' },
  };
  if (G.Run && G.Run.NO_BLUE) G.Run.NO_BLUE.add('station');   // (white light and a blue world outside of it: neither is turned)

  // ================================================================ the surfaces (gfx.js bakes them; one tile's size in metres is given where it is drawn)
  const GL = `
float seam(float u, float n, float w){ return 1. - smoothstep(w * .45, w, abs(fract(u * n + .5) - .5) / n); }
float rb(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float dotg(vec2 uv, vec2 n, float r){ vec2 q = (fract(uv * n) - .5) / n; return 1. - smoothstep(r * .8, r, length(q)); }
`;
  const SURF = {
    // painted panels, 2.4 m a tile: two wide, joints with a shadow in them, a shallow field pressed into each, a screw at every corner
    stPanel: [1024, 1.1, GL + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 p = vec2(fract(uv.x * 2.) - .5, uv.y - .5), id = vec2(floor(uv.x * 2.), 0.);
  float s = max(seam(uv.x, 2., .0042), seam(uv.y, 1., .0042));
  vec2 q = vec2(p.x * .5, p.y); float d = rb(q, vec2(.222, .468), .018), fld = smoothstep(.0035, -.0035, d);
  vec2 c = abs(q) - vec2(.236, .484); float scr = 1. - smoothstep(.0034, .0044, length(c));
  float n = fbm(uv, 4., 1.), sc = smoothstep(.62, .8, fbmA(uv, vec2(3., 40.), 5.)) * smoothstep(.5, .75, fbm(uv, 6., 7.)), dirt = smoothstep(.45, 0., uv.y) * fbm(uv, 7., 9.);
  h = .7 - s * .5 - fld * .10 + scr * .12 + (vnoise(uv * 300., 300., 3.) - .5) * .012 - sc * .02;
  col = S(vec3(.865, .875, .885)) * (.95 + .08 * n) * (1. - .55 * s) * (1. - .12 * fld * step(id.x, .5)) * (1. - .10 * dirt) * (1. - .12 * sc);
  col = mix(col, S(vec3(.55, .57, .6)), scr * .7);
  rough = .42 + .14 * n + .2 * sc + .3 * s; metal = scr * .7;
}`],
    // the same paint with no joints (chamfered pieces, frames): the least of an orange peel in it, and where hands and crates have been
    stPlain: [512, 0.5, GL + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n = fbm(uv, 3., 1.), sc = smoothstep(.64, .82, fbmA(uv, vec2(4., 60.), 5.)) * smoothstep(.45, .7, fbm(uv, 5., 7.));
  h = .5 + (vnoise(uv * 160., 160., 3.) - .5) * .05 - sc * .06;
  col = S(vec3(.88, .89, .9)) * (.95 + .09 * n) * (1. - .16 * sc); rough = .4 + .16 * n + .2 * sc; metal = 0.;
}`],
    // the deck, 2 m a tile: four plates, a coarse grip in the middle of each, worn smooth where it is walked
    stDeck: [1024, 1.2, GL + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float s = max(seam(uv.x, 2., .0045), seam(uv.y, 2., .0045)); vec2 q = (fract(uv * 2.) - .5) * .5;
  float d = rb(q, vec2(.226), .016), fld = smoothstep(.003, -.003, d);
  float g = max(dotg(uv + vec2(0., 0.), vec2(40., 40.), .0065), dotg(uv + vec2(.0125), vec2(40., 40.), .0065)) * smoothstep(-.012, -.018, d);
  float n = fbm(uv, 4., 2.), wr = smoothstep(.42, .68, fbm(uv, 3., 11.)), st = smoothstep(.6, .78, fbm(uv, 6., 13.));
  float id = hash12(floor(mod(uv * 2., 2.)) + 3.);
  h = .6 - s * .5 - (1. - fld) * .03 + g * .16 * (1. - .6 * wr) + n * .02;
  col = S(vec3(.40, .425, .455)) * (.88 + .18 * n + .10 * id) * (1. - .6 * s) * (1. + .12 * g * wr) * (1. - .09 * st);
  rough = .56 - .16 * wr + .16 * st + .2 * s; metal = .25;
}`],
    // machine plate, 2 m: dark, ribbed fields and slotted ones by turns, bolts round the edges
    stDark: [1024, 1.5, GL + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 c = floor(mod(uv * vec2(4., 2.), vec2(4., 2.))), f = fract(uv * vec2(4., 2.)) - .5, q = f * vec2(.25, .5); float id = hash12(c + 7.);
  float s = max(seam(uv.x, 4., .0045), seam(uv.y, 2., .0045)), d = rb(q, vec2(.105, .228), .01), in_ = smoothstep(.003, -.003, d);
  float rib = abs(fract(uv.x * 48.) - .5) * 2., slot = smoothstep(.35, .5, abs(fract(uv.y * 36.) - .5)) * step(abs(q.x), .082);
  float k = id < .4 ? smoothstep(.2, .8, rib) : id < .7 ? 1. - slot : 1.;
  vec2 b = abs(q) - vec2(.114, .238); float bolt = 1. - smoothstep(.0032, .0042, length(b));
  float n = fbm(uv, 5., 2.), w = smoothstep(.55, .78, fbm(uv, 9., 5.));
  h = .5 - s * .4 + bolt * .2 + in_ * (.12 * k - .12) + n * .02;
  col = S(vec3(.215, .235, .26)) * (.82 + .3 * n) * (1. - .5 * s) * mix(1., .45 + .55 * k, in_) * (1. + .5 * w);
  rough = .48 + .2 * n - .1 * w; metal = .55;
}`],
    // the ceiling, 2.4 m: board with fine holes, in frames
    stCeil: [1024, 0.8, GL + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float s = max(seam(uv.x, 2., .008), seam(uv.y, 4., .008)); vec2 q = (fract(uv * vec2(2., 4.)) - .5) * vec2(.5, .25);
  float d = rb(q, vec2(.2, .085), .008), ho = dotg(uv, vec2(80., 80.), .0032) * step(d, 0.), n = fbm(uv, 4., 3.);
  h = .6 - s * .3 - ho * .3 + (1. - smoothstep(-.002, .002, d)) * -.04;
  col = S(vec3(.72, .735, .75)) * (.94 + .1 * n) * (1. - .65 * s) * (1. - .55 * ho); rough = .72; metal = 0.;
}`],
    // open grating laid over the dark, 1 m
    stGrate: [512, 1.6, GL + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float a = abs(fract(uv.x * 24.) - .5) * 2., b = abs(fract(uv.y * 6.) - .5) * 2., bar = max(smoothstep(.42, .56, a), smoothstep(.86, .93, b)), n = fbm(uv, 5., 2.), w = smoothstep(.5, .75, fbm(uv, 3., 9.));
  h = bar * .8; col = mix(S(vec3(.035, .04, .05)), S(vec3(.36, .385, .41)) * (.8 + .3 * n + .3 * w), bar); rough = .45 + .2 * n; metal = bar * .7;
}`],
    // brushed steel, 1 m
    stSteel: [512, 0.5, GL + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float b = fbmA(uv, vec2(3., 180.), 2.), n = fbm(uv, 4., 5.); h = .5 + (b - .5) * .12; col = S(vec3(.62, .645, .67)) * (.86 + .2 * b + .08 * n); rough = .3 + .2 * b + .1 * n; metal = .85;
}`],
    // the foil round what must keep its heat, 1 m: crumpled
    stFoil: [512, 2.2, GL + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float r1 = ridge(uv, 4., 3.), r2 = ridge(uv + .3, 9., 8.); vec3 v = voro(uv, 7., 4.); h = r1 * .5 + r2 * .22 + v.x * .4; col = S(vec3(.86, .62, .24)) * (.72 + .5 * h); rough = .26 + .15 * r2; metal = .95;
}`],
    // quilted cloth on the walls of the quarters, 1.2 m
    stPad: [512, 1.8, GL + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 f = fract(uv * vec2(3., 3.)) - .5; float e = max(abs(f.x), abs(f.y)), puff = 1. - pow(e * 2., 3.), w = vnoise(uv * 240., 240., 2.), n = fbm(uv, 5., 3.);
  float st = smoothstep(.485, .495, e); h = puff * .55 + (w - .5) * .03 + n * .08 - st * .1; col = S(vec3(.80, .79, .755)) * (.8 + .2 * puff) * (.93 + .12 * n) * (.96 + .07 * w); rough = .92; metal = 0.;
}`],
    // the outside of the hull, 3 m: broad plates set square to one another, a narrow one between them, screws along their edges
    stHull: [1024, 1.0, GL + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n = 2., r = floor(mod(uv.y * 2., 2.)), x = uv.x * n; float id = hash12(vec2(floor(mod(x, n)), r) + 5.);
  float s = max(max(1. - smoothstep(.0015, .003, abs(fract(x + .5) - .5) / n), seam(uv.y, 2., .003)), .5 * (1. - smoothstep(.001, .002, abs(fract(uv.y * 2.) - .16) / 2.))), nn = fbm(uv, 4., 2.), k = fbmA(uv, vec2(30., 3.), 8.);
  h = .5 - s * .3 + id * .05; col = S(mix(vec3(.70, .715, .735), vec3(.80, .81, .82), id)) * (.86 + .22 * nn) * (1. - .55 * s) * (.88 + .2 * k); rough = .6; metal = .1;
}`],
    // a wing of cells, 1 m
    stSolar: [512, 0.5, GL + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float g = max(seam(uv.x, 4., .012), seam(uv.y, 4., .012)), f = max(seam(uv.x, 32., .003), 0.), id = hash12(floor(mod(uv * 4., 4.)) + 2.);
  h = .5 + g * .2; col = mix(S(vec3(.05, .085, .2)) * (.7 + .7 * id) + f * .02, S(vec3(.62, .6, .55)), g); rough = mix(.16, .5, g); metal = .5;
}`],
    // earth in the beds, 1 m
    stSoil: [512, 1.6, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){ float n = fbm(uv, 7., 2.), m = fbm(uv, 28., 5.); vec3 v = voro(uv, 18., 3.); h = n * .5 + m * .4 - v.x * .3; col = S(vec3(.24, .17, .12)) * (.6 + .7 * m) * (.8 + .4 * n); rough = .96; metal = 0.; }`],
  };
  const regSurf = () => { const X = G.GFX; if (X && X.EXSRC) for (const k in SURF) if (!X.EXSRC[k]) X.EXSRC[k] = SURF[k]; };
  regSurf();

  // ---- what is written on the walls and what the screens show: two sheets, four by eight
  const cell = (i) => { const c = i % 4, r = (i / 4) | 0; return [c / 4 + 0.002, 1 - (r + 1) / 8 + 0.004, (c + 1) / 4 - 0.002, 1 - r / 8 - 0.004]; };
  const sheet = (draw, srgb) => { const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d'); try { draw(g); } catch (e) { /* (no page to draw on: the checks) */ } const t = new THREE.CanvasTexture(c); if (srgb !== false) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const SIGN = { lab: 0, green: 1, hangar: 2, live: 3, store: 4, power: 5, hub: 6, dock: 7, gate: 8, ring: 9, spine: 10, shop: 11, n1: 12, n2: 13, n3: 14, n4: 15, left: 16, right: 17, up: 18, air: 19, volt: 20, water: 21, low: 22, eye: 23 };
  const ACC = { lab: '#3fb8e8', green: '#58c878', hangar: '#ff9a3c', live: '#e8c25a', store: '#8fa6c0', power: '#ff5a44', hub: '#5aa2ff', dock: '#5aa2ff', gate: '#5aa2ff', ring: '#5aa2ff', spine: '#5aa2ff', shop: '#e8c25a' };
  function signSheet(g) {
    const rs = (() => { let q = 77; return () => ((q = (q * 16807) % 2147483647) / 2147483647); })();
    g.fillStyle = '#10161e'; g.fillRect(0, 0, 1024, 1024);
    const at = (i, fn) => { g.save(); g.translate((i % 4) * 256, ((i / 4) | 0) * 128); g.beginPath(); g.rect(0, 0, 256, 128); g.clip(); fn(); g.restore(); };
    const bg = (c, a) => { g.fillStyle = c; g.fillRect(0, 0, 256, 128); if (a) { g.fillStyle = a; g.fillRect(0, 0, 14, 128); } };
    // (a picture of what the place is, and its name: oddscript.js)
    const odd = (t, x, y, s, c, max, n) => G.Odd.text(g, 'st' + t, x, y, s, { col: c, max, n });
    const ln = (...ls) => { for (const l of ls) { g.beginPath(); l.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0], q[1])); g.stroke(); } }, ci = (x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, 7); g[fill ? 'fill' : 'stroke'](); };
    const PIC = {
      lab: () => { ln([[-9, -34], [-9, -8], [-30, 30], [30, 30], [9, -8], [9, -34]], [[-15, -34], [15, -34]], [[-19, 12], [19, 12]]); ci(-4, 21, 3, true); ci(8, 20, 4, true); },
      green: () => { g.beginPath(); g.moveTo(0, 32); g.quadraticCurveTo(-40, 4, 0, -36); g.quadraticCurveTo(40, 4, 0, 32); g.stroke(); ln([[0, 36], [0, -14]], [[0, 14], [14, 0]], [[0, 4], [-13, -9]]); },
      hangar: () => { ln([[0, -36], [11, -14], [11, 8], [34, 26], [11, 22], [8, 32], [-8, 32], [-11, 22], [-34, 26], [-11, 8], [-11, -14], [0, -36]]); },
      live: () => { ln([[-34, -22], [-34, 28]], [[-34, 14], [34, 14], [34, 28]], [[-10, 14], [-10, -4], [26, -4], [34, 6], [34, 14]]); ci(-22, 0, 7); },
      store: () => { ln([[-28, -18], [0, -33], [28, -18], [28, 18], [0, 33], [-28, 18], [-28, -18], [0, -3], [28, -18]], [[0, -3], [0, 33]]); },
      power: () => { ln([[8, -36], [-20, 6], [0, 6], [-8, 36], [20, -8], [0, -8], [8, -36]]); },
      hub: () => { ci(0, 0, 13); for (let q = 0; q < 4; q++) { const c = Math.cos(q * PI / 2), z = Math.sin(q * PI / 2); ln([[c * 13, z * 13], [c * 35, z * 35]]); } ci(0, 0, 4, true); },
      dock: () => { ln([[-30, -30], [-30, 30]], [[30, -30], [30, 30]], [[-24, 0], [-5, 0]], [[24, 0], [5, 0]], [[-13, -9], [-4, 0], [-13, 9]], [[13, -9], [4, 0], [13, 9]]); },
      gate: () => { ln([[-26, 34], [-26, -32], [26, -32], [26, 34]], [[0, 30], [0, -14]], [[-13, -2], [0, -16], [13, -2]]); },
      ring: () => { ci(0, 0, 32); ci(0, 0, 17); },
      spine: () => { ln([[-20, 34], [-7, -34]], [[20, 34], [7, -34]], [[0, 28], [0, 14]], [[0, 4], [0, -6]], [[0, -14], [0, -20]]); },
      shop: () => { ln([[-28, -8], [28, -8], [22, 32], [-22, 32], [-28, -8]]); g.beginPath(); g.arc(0, -8, 17, PI, 0); g.stroke(); },
    };
    Object.keys(PIC).forEach((k, i) => at(i, () => { bg('#18202a', ACC[k]); g.save(); g.translate(66, 64); g.strokeStyle = g.fillStyle = '#eef4fa'; g.lineWidth = 6; g.lineJoin = g.lineCap = 'round'; PIC[k](); g.restore(); odd(k, 178, 50, 42, '#eef4fa', 126, 4); odd(k + 'b', 178, 96, 17, '#8fa2b6', 120, 7); }));
    for (let i = 0; i < 4; i++) at(12 + i, () => { bg('#e9edf1'); g.fillStyle = '#28323d'; for (let q = 0; q <= i; q++) g.fillRect(128 + (q - i / 2) * 34 - 10, 24, 20, 80); });
    const tri = (cx, cy, r, a) => { g.beginPath(); for (let q = 0; q < 3; q++) { const t = a + q * 2.0944; g.lineTo(cx + Math.cos(t) * r, cy + Math.sin(t) * r); } g.closePath(); g.fill(); };
    [[16, PI], [17, 0], [18, -PI / 2]].forEach(([i, a]) => at(i, () => { bg('#18202a'); g.fillStyle = '#eef4fa'; tri(128, a === -PI / 2 ? 72 : 64, 44, a); }));
    at(19, () => { bg('#dfe6ec'); g.fillStyle = '#2b6fa8'; g.fillRect(0, 0, 256, 34); g.strokeStyle = '#22303c'; g.lineWidth = 7; g.lineCap = 'round'; for (const [y, e] of [[60, 0], [82, 26], [104, -14]]) { g.beginPath(); g.moveTo(62, y); g.bezierCurveTo(100, y - 14, 130, y + 14, 178 + e, y); g.stroke(); } });
    at(20, () => { bg('#e9c64a'); g.fillStyle = '#1c1c1c'; tri(66, 72, 48, -PI / 2); g.fillStyle = '#e9c64a'; g.beginPath(); g.moveTo(70, 42); g.lineTo(54, 76); g.lineTo(65, 76); g.lineTo(60, 98); g.lineTo(80, 66); g.lineTo(68, 66); g.closePath(); g.fill(); odd('volt', 184, 66, 44, '#1c1c1c', 112, 4); });
    at(21, () => { bg('#dfe6ec'); g.fillStyle = '#38a08c'; g.fillRect(0, 0, 256, 34); g.fillStyle = '#22303c'; for (const x of [92, 128, 164]) { g.beginPath(); g.moveTo(x, 48); g.quadraticCurveTo(x + 22, 84, x, 108); g.quadraticCurveTo(x - 22, 84, x, 48); g.fill(); } });
    at(22, () => { bg('#18202a', '#ff9a3c'); g.strokeStyle = g.fillStyle = '#eef4fa'; g.lineWidth = 6; g.lineCap = g.lineJoin = 'round'; ln([[36, 106], [104, 106]], [[70, 92], [70, 58]], [[58, 70], [70, 57], [82, 70]]); ci(70, 32, 12, true); odd('low', 180, 50, 40, '#eef4fa', 118, 4); odd('lowb', 180, 96, 17, '#8fa2b6', 112, 6); });
    at(23, () => { bg('#18202a'); g.strokeStyle = '#ff5a44'; g.lineWidth = 7; g.beginPath(); g.arc(128, 64, 40, 0, 7); g.stroke(); g.fillStyle = '#ff5a44'; g.beginPath(); g.arc(128, 64, 15, 0, 7); g.fill(); });
    // (24 .. 31: the letters stencilled on containers and tanks)
    for (let i = 0; i < 4; i++) at(24 + i, () => { bg('#f2f4f6'); odd('crate' + i, 128, 64, 66, '#3a4652', 210, 3 + i % 2); });
    if (G.Aged) for (let i = 0; i < 28; i++) at(i, () => G.Aged.worn(g, 0, 0, 256, 128, rs, i < 12 ? 0.9 : 1.15));
  }
  function screenSheet(g) {
    g.fillStyle = '#02060a'; g.fillRect(0, 0, 1024, 1024); let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const C = ['#58d0ff', '#6affb0', '#ffb45a', '#ff6a5a'];
    for (let i = 0; i < 32; i++) { g.save(); g.translate((i % 4) * 256, ((i / 4) | 0) * 128); g.beginPath(); g.rect(0, 0, 256, 128); g.clip(); const c = C[i % 7 === 6 ? 3 : i % 3], k = i % 8; g.strokeStyle = g.fillStyle = c; g.lineWidth = 2; g.globalAlpha = 0.9;
      g.fillRect(10, 8, 90, 5); g.globalAlpha = 0.35; g.fillRect(10, 18, 50, 3); g.fillRect(200, 8, 44, 10); g.globalAlpha = 0.9;
      if (k === 0) { for (let q = 0; q < 3; q++) { g.globalAlpha = 0.9 - q * 0.25; g.beginPath(); for (let x = 0; x < 236; x += 4) g.lineTo(10 + x, 72 + q * 8 - Math.sin(x * 0.05 + q) * 20 - R() * 8); g.stroke(); } }
      else if (k === 1) { for (let q = 0; q < 14; q++) { const v = 12 + R() * 66; g.globalAlpha = q === 9 ? 1 : 0.6; g.fillRect(12 + q * 17, 118 - v, 11, v); } }
      else if (k === 2) { g.beginPath(); g.arc(70, 72, 40, 0, 7); g.stroke(); g.globalAlpha = 0.4; g.beginPath(); g.arc(70, 72, 26, 0, 7); g.moveTo(24, 72); g.lineTo(116, 72); g.moveTo(70, 26); g.lineTo(70, 118); g.stroke(); g.globalAlpha = 0.9; for (let q = 0; q < 5; q++) g.fillRect(134, 34 + q * 17, 30 + R() * 80, 7); }
      else if (k === 3) { for (let y = 0; y < 9; y++) { let x = 10; while (x < 226) { const w = 5 + R() * 26; g.globalAlpha = 0.3 + R() * 0.6; g.fillRect(x, 32 + y * 10, w, 4); x += w + 6; } } }
      else if (k === 4) { g.beginPath(); for (let x = 0; x < 236; x += 2) { const q = x % 60; g.lineTo(10 + x, 74 - (q > 26 && q < 30 ? 34 : q >= 30 && q < 34 ? -20 : q > 40 && q < 50 ? 6 : 0)); } g.stroke(); g.globalAlpha = 0.25; for (let y = 34; y < 120; y += 16) g.fillRect(10, y, 236, 1); }
      else if (k === 5) { for (let y = 0; y < 4; y++) for (let x = 0; x < 9; x++) { g.globalAlpha = R() < 0.7 ? 0.8 : 0.2; g.fillRect(12 + x * 26, 32 + y * 23, 20, 16); } }
      else if (k === 6) { g.lineWidth = 6; g.beginPath(); g.moveTo(128, 34); g.lineTo(174, 112); g.lineTo(82, 112); g.closePath(); g.stroke(); g.fillRect(124, 60, 8, 28); g.fillRect(124, 94, 8, 8); }
      else { g.beginPath(); g.moveTo(20, 100); g.lineTo(70, 60); g.lineTo(120, 84); g.lineTo(180, 44); g.lineTo(236, 58); g.stroke(); for (const [x, y] of [[20, 100], [70, 60], [120, 84], [180, 44], [236, 58]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); } }
      g.restore(); }
  }

  // ================================================================ the materials
  const MK = ['stPanel', 'stPlain', 'stDeck', 'stDark', 'stCeil', 'stGrate', 'stSteel', 'stFoil', 'stPad', 'stHull', 'stSolar', 'stSoil', 'stLeaf', 'stBlack', 'stLamp', 'stSign', 'stScreen', 'stGlassy', 'stDec'];
  // what the years did to each (fieldage.js); the hull and the cells are outside, where there is no dust
  const AGED = { stPanel: 'wall', stPlain: 'wall', stDeck: 'floor', stDark: 'metal', stCeil: 'ceil', stGrate: 'metal', stSteel: 'metal', stFoil: 'metal', stPad: 'cloth', stBlack: 'wall', wall: 'wall', block: 'wall', trim: 'wall', rock: 'metal', floor: 'floor', cobble: 'floor', wood: 'wall', woodDark: 'wall', iron: 'metal', cloth2: 'wall' };
  function mats(w) {
    const M = G.Tex.materials('station');
    if (!M.stPanel) {
      regSurf();
      const X = G.GFX, t = G.Tex.tex || {}, tx = (n, fb) => { let r = null; try { r = X && X.tex ? X.tex(n) : null; } catch (e) { r = null; } return r || fb || {}; };
      const mat = (tex, color, ns, env, extra) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: tex.map || null, normalMap: tex.normalMap || null, color: new THREE.Color(color), roughness: 1, metalness: tex.orm ? 1 : 0 }, tex.orm ? { roughnessMap: tex.orm, aoMap: tex.orm, metalnessMap: tex.orm } : null, extra || {})); m.normalScale.set(ns, ns); m.envMapIntensity = env; return m; };
      const L = {
        stPanel: mat(tx('stPanel', t.smooth), '#ffffff', 0.8, 0.4), stPlain: mat(tx('stPlain', t.smooth), '#ffffff', 0.5, 0.45), stDeck: mat(tx('stDeck', t.smooth), '#ffffff', 0.9, 0.45), stDark: mat(tx('stDark', t.metal), '#ffffff', 1, 0.5),
        stCeil: mat(tx('stCeil', t.smooth), '#ffffff', 0.8, 0.3), stGrate: mat(tx('stGrate', t.metal), '#ffffff', 1, 0.5), stSteel: mat(tx('stSteel', t.metal), '#ffffff', 0.5, 0.7), stFoil: mat(tx('stFoil', t.metal), '#ffffff', 1, 0.9),
        stPad: mat(tx('stPad', t.cloth), '#ffffff', 1, 0.25), stHull: mat(tx('stHull', t.smooth), '#ffffff', 0.8, 0.35), stSolar: mat(tx('stSolar', t.metal), '#ffffff', 0.5, 0.8), stSoil: mat(tx('stSoil', t.earth), '#ffffff', 1, 0.2),
        stLeaf: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0, side: THREE.DoubleSide }),
        stBlack: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.1 }),
        stGlassy: new THREE.MeshStandardMaterial({ color: 0xbfe0f4, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.28, depthWrite: false }),
        stLamp: new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }),
        stSign: new THREE.MeshStandardMaterial({ map: sheet(signSheet), roughness: 0.55, metalness: 0 }),
        stScreen: new THREE.MeshBasicMaterial({ map: sheet(screenSheet), fog: false }),
        stDec: G.Aged.decal(),
      };
      for (const k of MK) { const m = L[k]; m.name = k; if (k === 'stLeaf' || k === 'stBlack') m.envMapIntensity = 0.35; M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; }
      // the stone, the flags and the timber of what every field shares (the merchant's stalls, an altar, the forge), in what this place is made of
      const as = (k, from, color) => { const m = L[from].clone(); if (color) m.color.set(color); M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; };
      as('wall', 'stPanel'); as('block', 'stPlain', '#cfd6dd'); as('trim', 'stPlain'); as('rock', 'stDark', '#c8d0d8'); as('floor', 'stDeck'); as('cobble', 'stDeck'); as('wood', 'stPlain', '#aab6c2'); as('woodDark', 'stPlain', '#69747f'); for (const m of [M.woodDark, M.vc.woodDark]) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }   // (a stall's posts lie in one plane with the ends of its walls: levelgen.js LG.shop)
      as('iron', 'stSteel', '#c4ccd4'); as('cloth2', 'stPlain', '#8c9196'); for (const m of [M.cloth2, M.vc.cloth2]) m.side = THREE.DoubleSide;
      for (const k in AGED) for (const m of [M[k], M.vc[k]]) if (m && m.isMeshStandardMaterial) G.Aged.age(m, AGED[k]);
    }
    if (w && w.mats && w.mats.vc && w.mats.vc !== M.vc) for (const k of MK) if (!w.mats.vc[k]) w.mats.vc[k] = M.vc[k];
    return M;
  }

  // ================================================================ the sky: stars, the blue planet under the station's north side, the sun
  // One dome drawn at infinity, by direction alone. The planet's middle lies under the horizon to the north: its edge stands over the north
  // windows' sills, and a floor of glass looks down on it. The sun stands where the field's own light comes from (sunDir)
  const PLANET = { c: [0.12, -0.64, -0.76], r: 0.845 };
  const DOME_FS = `precision highp float; varying vec3 vD; uniform vec3 uC; uniform float uR; uniform vec3 uS; uniform float uK;
float h3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p, int o){ float a = .5, s = 0.; for (int i = 0; i < 6; i++) { if (i >= o) break; s += a * n3(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
float star(vec3 d, float n, float th){ vec3 p = d * n, i = floor(p + .5); float h = h3(i + n); if (h < th) return 0.; vec3 o = (vec3(h3(i + 1.7), h3(i + 5.3), h3(i + 9.1)) - .5) * .5; float r = length(p - i - o); return smoothstep(.22, .0, r) * (h - th) / (1. - th); }
// the other worlds of this sky, far off: a giant with a ring, a grey moon, a small rust-red world. C: where it stands, R: how wide
float pit(vec3 p, float n){ p *= n; vec3 i = floor(p); float s = 0.; for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 g = i + vec3(float(x), float(y), float(z)); float h = h3(g + n); if (h < .55) continue; float q = length(g + .2 + .6 * vec3(h3(g + 1.7), h3(g + 5.3), h3(g + 9.1)) - p) / (.18 + .5 * (h - .55)); s += smoothstep(.75, 1., q) * smoothstep(1.35, 1., q) - .8 * smoothstep(1., .5, q); } return s; }
vec4 ball(vec3 d, vec3 C, float R, out vec3 n){ float b = dot(d, C); vec3 q = (d - C * b) / R; float r = length(q); n = q - C * sqrt(max(0., 1. - r * r)); return vec4(r, b > 0. ? smoothstep(1., 1. - .0016 / R, r) : 0., max(0., dot(n, uS)), b); }
vec3 worlds(vec3 d, vec3 c){
  vec3 n; vec3 C = normalize(vec3(-.93, .19, -.30)); float R = .15; vec4 k = ball(d, C, R, n);
  vec3 N = normalize(vec3(.24, .93, .30)); float den = dot(d, N), t = abs(den) < 1e-4 ? -1. : dot(C, N) / den; vec3 p = d * t - C; float rr = length(p) / R, ring = 0.; vec3 rc = vec3(0.);
  if (t > 0. && rr > 1.3 && rr < 2.45) { float g = n3(vec3(rr * 26., 3., 1.)) * .6 + n3(vec3(rr * 90., 7., 2.)) * .4; ring = smoothstep(1.3, 1.42, rr) * smoothstep(2.45, 2.36, rr) * (.25 + .75 * g) * (1. - .9 * smoothstep(.035, .012, abs(rr - 1.98))); float l = dot(p, uS); vec3 o = p - uS * l; float sh = l < 0. ? smoothstep(.97, 1.03, length(o) / R) : 1.; rc = mix(vec3(.34, .28, .21), vec3(.50, .45, .38), g) * (.03 + .97 * sh) * .8; }
  if (k.y > 0.) { float la = dot(n, N), w = fb(n * vec3(3., 3., 3.) + vec3(0., la * 9., 0.), 4) - .45, y = la * 8. + w * .9; float b1 = n3(vec3(y, 2., 5.)), b2 = n3(vec3(y * 3.1 + w * 2., 8., 1.)); vec3 g = mix(vec3(.30, .18, .10), vec3(.62, .50, .36), b1); g = mix(g, vec3(.42, .25, .14), b2 * .55); vec3 a = n - N * la; float u = atan(a.x, a.z); g = mix(g, vec3(.44, .17, .08), smoothstep(1., .5, length(vec2((u + 1.9) * 2.6, (la + .28) * 8.)))); float l = k.z * (.35 + .65 * sqrt(max(0., 1. - k.x * k.x))); c = mix(c, g * l * .95, k.y); }
  if (ring > 0. && (k.y <= 0. || t < k.w)) c = mix(c, rc, ring * .92);
  C = normalize(vec3(-.42, .47, -.78)); k = ball(d, C, .052, n);
  if (k.y > 0.) { float h = fb(n * 4., 5), e = pit(n + 3., 3.) * .6 + pit(n + 9., 8.) * .4; c = mix(c, vec3(.36, .35, .335) * (.35 + 1.1 * h) * (1. + .5 * e) * mix(1., .55, smoothstep(.46, .6, fb(n * 1.7 + 4., 3))) * smoothstep(-.02, .5, k.z) * .8, k.y); }
  C = normalize(vec3(.34, .23, .91)); k = ball(d, C, .034, n);
  if (k.y > 0.) { float h = fb(n * 3.3 + 2., 5); vec3 g = mix(vec3(.20, .075, .04), vec3(.52, .25, .13), smoothstep(.3, .65, h)); g = mix(g, vec3(.75, .72, .70), smoothstep(.86, .93, n.y + h * .1)); c = mix(c, g * smoothstep(-.02, .6, k.z) * .9, k.y); }
  return c;
}
void main(){
  vec3 d = normalize(vD), c = vec3(0.);
  float b = dot(d, uC), q = b * b - (1. - uR * uR);
  float mu = sqrt(max(0., 1. - uR * uR)), lim = b - mu;   // (over 0: the disc; just under it: the air at its edge)
  if (q > 0. && b > 0.) {
    float t = b - sqrt(q); vec3 n = (d * t - uC) / uR, v = -d; float nl = dot(n, uS), day = smoothstep(-.08, .3, nl), nv = max(dot(n, v), 0.);
    vec3 p = n * 3.1 + vec3(4., 1., 2.); float land = smoothstep(.585, .612, fb(p * .8, 6) + .05 * (fb(p * 9., 4) - .45)), alt = fb(p * 3.2, 4) * .7 + fb(p * 17., 4) * .3;
    vec3 sea = mix(vec3(.008, .030, .078), vec3(.020, .085, .14), smoothstep(.40, .56, fb(p * .8, 3))), gr = mix(vec3(.045, .075, .028), vec3(.21, .165, .095), smoothstep(.35, .62, alt)); gr = mix(gr, vec3(.5), smoothstep(.72, .9, abs(n.y)));
    vec3 s = mix(sea, gr, land);
    vec3 w = vec3(fb(p * 1.3, 3), fb(p * 1.3 + 9., 3), fb(p * 1.3 + 17., 3)) - .45; float cl = smoothstep(.47, .72, fb(p * vec3(1.7, 3.0, 1.7) + w * 3.4, 6)); cl = max(cl, .6 * smoothstep(.5, .72, fb(p * 7. + w * 5., 5))); cl *= .72 + .5 * fb(p * 26. + w * 9., 3); cl = min(cl, 1.);
    float sp = pow(max(dot(reflect(-uS, n), v), 0.), 40.) * (1. - land) * (1. - cl);
    s = mix(s, vec3(.86, .9, .95), cl * .93); c = s * day * 1.55 * max(.06, nl) + vec3(1., .85, .6) * sp * .7 * day;
    c += vec3(.95, .6, .25) * step(.62, n3(p * 60.)) * n3(p * 21.) * land * (1. - cl) * smoothstep(.02, -.12, nl) * .5;
    float air = pow(1. - nv, 5.); c = mix(c, vec3(.20, .40, .74) * (day * .95 + .004), air * .8); c += vec3(.05, .10, .19) * day * (.06 + .4 * pow(1. - nv, 2.2));
  } else {
    float k = star(d, 90., .968) * 3.4 + star(d, 190., .958) * 1.5 + star(d, 41., .988) * 8.; vec3 tn = mix(vec3(.88, .93, 1.08), vec3(1.12, .97, .84), h3(floor(d * 60.)));
    float band = exp(-pow(dot(d, normalize(vec3(.5, .62, -.6))) * 3.2, 2.)), m = fb(d * 5., 5); c = tn * k * (.8 + band) + vec3(.0062, .0057, .0054) * band * smoothstep(.42, .8, m);
    float ha = exp(lim * 150.) * step(lim, 0.); vec3 e = normalize(d - uC * b); float l = smoothstep(-.35, .7, dot(normalize(e * .9 - uC * .25), uS)); c += vec3(.16, .36, .72) * ha * (.02 + .85 * l);
    float sd = dot(d, uS); c += vec3(1., .93, .8) * (smoothstep(.99955, .9998, sd) * 30. + pow(max(sd, 0.), 900.) * 1.6 + pow(max(sd, 0.), 60.) * .03);
    c = worlds(d, c);
  }
  gl_FragColor = vec4(c * uK, 1.);
  #include <colorspace_fragment>
}`;
  // Stones adrift outside: a belt of them past the windows, each turning slowly. Nothing of the station is ever behind one, so they are written
  // just before the sky in depth (the picture's own steps take them for sky), lit by the sun alone and black on the far side
  const ROCK_VS = 'attribute vec4 aS; uniform float uT; varying vec3 vN; varying vec3 vL; varying vec3 vO; vec3 tn(vec3 v, vec3 a, float r){ float c = cos(r), s = sin(r); return v * c + cross(a, v) * s + a * dot(a, v) * (1. - c); } void main(){ float r = aS.w + uT * aS.z; vec3 a = normalize(vec3(sin(aS.w * 7.), cos(aS.w * 5.), sin(aS.w * 3.) + .2)); mat3 m = mat3(instanceMatrix); vO = position + aS.w; vN = m * normal; vN = tn(normalize(vN), a, r); vL = vec3(aS.x, aS.y, 0.); vec3 p = tn(m * position, a, r) + instanceMatrix[3].xyz; p.y += sin(uT * .05 + aS.w) * .8; vec4 q = projectionMatrix * viewMatrix * vec4(p, 1.); float z = clamp(q.w / 600., 0., 1.); q.z = (1. - 2. * (1. - z) * 7e-6) * q.w; gl_Position = q; }';
  const ROCK_FS = `precision highp float; varying vec3 vN; varying vec3 vL; varying vec3 vO; uniform vec3 uS;
float h3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float f3(vec3 p){ return n3(p * 3.) * .5 + n3(p * 7.) * .3 + n3(p * 17.) * .2; }
void main(){ float h = f3(vO), e = .03; vec3 g = vec3(f3(vO + vec3(e, 0., 0.)), f3(vO + vec3(0., e, 0.)), f3(vO + vec3(0., 0., e))) - h; vec3 n = normalize(normalize(vN) - g * 5.); float l = max(0., dot(n, uS)) * smoothstep(-.12, .15, dot(normalize(vN), uS));
  vec3 c = mix(vec3(.10, .088, .078), vec3(.30, .268, .235), smoothstep(.3, .7, h)) * mix(.75, 1.2, vL.x); gl_FragColor = vec4(c * (l * 1.15 + .004), 1.);
  #include <colorspace_fragment>
}`;
  let rockMat = null; const rockGeo = [];
  function rocks(w) {
    w.deferred.push((grp) => {
      if (!rockMat) rockMat = new THREE.ShaderMaterial({ name: 'station-rocks', uniforms: { uT: { value: 0 }, uS: { value: V(...G.Tex.BIOMES.station.sunDir).normalize() } }, vertexShader: ROCK_VS, fragmentShader: ROCK_FS, fog: false });
      // three makes of stone: a ball knocked out of round, with flats struck off it
      if (!rockGeo.length) for (let k = 0; k < 3; k++) { const g = new THREE.IcosahedronGeometry(1, k ? 3 : 7), P = g.attributes.position, v = new THREE.Vector3(), cuts = []; for (let i = 0; i < 9; i++) cuts.push([V(hsh(i, k, 1) - 0.5, hsh(i, k, 2) - 0.5, hsh(i, k, 3) - 0.5).normalize(), 0.56 + 0.3 * hsh(i, k, 4)]);
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).normalize(); let m = 1 + 0.1 * Math.sin(v.x * 4.1 + k) * Math.cos(v.y * 3.7 + k * 2) + 0.06 * Math.sin(v.z * 9 + v.x * 7); for (const [n, d] of cuts) { const q = v.dot(n); if (q > 0.05) m = Math.min(m, d / q + 0.05 * (1 - q)); } v.multiplyScalar(m); P.setXYZ(i, v.x, v.y, v.z); }
        const key = new Map(); g.deleteAttribute('uv'); g.computeVertexNormals(); const N = g.attributes.normal; for (let i = 0; i < P.count; i++) { const id = [P.getX(i), P.getY(i), P.getZ(i)].map((q) => Math.round(q * 1e4)).join(), s = key.get(id) || [0, 0, 0]; s[0] += N.getX(i); s[1] += N.getY(i); s[2] += N.getZ(i); key.set(id, s); }
        for (let i = 0; i < P.count; i++) { const s = key.get([P.getX(i), P.getY(i), P.getZ(i)].map((q) => Math.round(q * 1e4)).join()), l = Math.hypot(...s) || 1; N.setXYZ(i, s[0] / l, s[1] / l, s[2] / l); } rockGeo.push(g); }
      const cx = w.W / 2, cz = w.D / 2, L = [[], [], []], q = new THREE.Quaternion(), e = new THREE.Euler();
      for (let i = 0; i < 96; i++) {
        const big = i < 9, a = (big ? (i + 0.6 * hsh(i, 1, 51)) / 9 : hsh(i, 2, 51)) * PI * 2, c = Math.cos(a), s = Math.sin(a), edge = Math.min(Math.abs(c) < 1e-3 ? 1e9 : (cx + 6) / Math.abs(c), Math.abs(s) < 1e-3 ? 1e9 : (cz + 20) / Math.abs(s));
        const far = big ? 45 + 90 * hsh(i, 3, 51) : 26 + 200 * Math.pow(hsh(i, 3, 51), 1.3), D = edge + far, size = big ? 5 + 9 * hsh(i, 4, 51) : 0.35 + 3.2 * Math.pow(hsh(i, 4, 51), 3) * (1 + far / 120), y = 3 + far * (0.16 + 0.13 * Math.sin(a * 2 + 1) + (hsh(i, 5, 51) - 0.5) * 0.34);
        L[big ? 0 : 1 + (i & 1)].push([cx + c * D, y, cz + s * D, size, i]);
      }
      L.forEach((l, k) => { const g = rockGeo[k].clone(), A = new Float32Array(l.length * 4), m = new THREE.InstancedMesh(g, rockMat, l.length), M = new THREE.Matrix4();
        l.forEach(([x, y, z, s, i], j) => { e.set(i * 1.7, i * 2.3, i * 0.9); q.setFromEuler(e); M.compose(V(x, y, z), q, V(s * (0.8 + 0.7 * hsh(i, 6, 51)), s * (0.6 + 0.4 * hsh(i, 7, 51)), s)); m.setMatrixAt(j, M); A.set([hsh(i, 8, 51), 0, (hsh(i, 9, 51) - 0.5) * (k ? 0.24 : 0.05), i * 1.13], j * 4); });
        g.setAttribute('aS', new THREE.InstancedBufferAttribute(A, 4)); m.name = 'stRocks'; m.userData.noAudit = true; m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.onBeforeRender = () => { rockMat.uniforms.uT.value = performance.now() / 1000; }; grp.add(m); });
    });
  }

  let domeMat = null;
  function dome(w) {
    rocks(w);
    w.deferred.push((grp) => {
      if (!domeMat) { const s = G.Tex.BIOMES.station.sunDir; domeMat = new THREE.ShaderMaterial({ name: 'station-sky', uniforms: { uC: { value: V(...PLANET.c).normalize() }, uR: { value: PLANET.r }, uS: { value: V(...s).normalize() }, uK: { value: 1 } }, vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }', fragmentShader: DOME_FS, side: THREE.BackSide, depthWrite: false, fog: false }); }
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), domeMat); m.name = 'stSky'; m.userData.noAudit = true; m.frustumCulled = false; m.renderOrder = 50; m.castShadow = m.receiveShadow = false; grp.add(m);
    });
  }

  // ================================================================ drawing (into the world's batch; LUM: the light of the room being drawn, in its colours)
  let B = null, LUM = [1, 1, 1], LITE = null;
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k], tm = (c) => (c ? [c[0] * LUM[0], c[1] * LUM[1], c[2] * LUM[2]] : LUM), tl = (c, x, z) => (LITE ? mul(tm(c), LITE(x, z)) : tm(c));
  // which of a room's lamps still burn: a grid over it, the same the lights themselves are set by (ceilOf). In it a place is as light as what
  // burns near it. (A dark room's few lamps are its own affair: R.lum)
  const LT = new WeakMap();
  function lightsOf(R) {
    let q = LT.get(R); if (q) return q; const W = R.x1 - R.x0, D = R.z1 - R.z0, lx = W >= D, L = lx ? W : D, X = lx ? D : W, g = R.h > 9 ? 11 : 8, nu = Math.max(1, Math.round(L / g)), nv = Math.max(1, Math.round(X / g)), n = nu * nv, on = [], k = [];
    const share = R.kind === 'boss' ? 0.72 : R.kind === 'shop' ? 0.66 : 0.52; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const v = hsh(R.x0 + i * 7 + L, R.z0 + j * 5 + X, 211); k.push(v); on.push(v < share); }
    { const need = Math.ceil(n * (share - 0.06)); while (on.filter(Boolean).length < need) { let b = -1; for (let i = 0; i < n; i++) if (!on[i] && (b < 0 || k[i] < k[b])) b = i; on[b] = true; } }
    const lo = R.lum > 0.7 ? (R.kind === 'boss' ? 0.74 : 0.56) : 0.9, hi = R.lum > 0.7 ? 0.95 : 1;
    q = { nu, nv, on, lx, cell: (x, z) => { const u = Math.min(nu - 1, Math.max(0, Math.floor((lx ? x - R.x0 : z - R.z0) / L * nu))), v = Math.min(nv - 1, Math.max(0, Math.floor((lx ? z - R.z0 : x - R.x0) / X * nv))); return on[u * nv + v]; },
      at: (x, z) => { const u = Math.min(nu - 1, Math.max(0, (lx ? x - R.x0 : z - R.z0) / L * nu - 0.5)), v = Math.min(nv - 1, Math.max(0, (lx ? z - R.z0 : x - R.x0) / X * nv - 0.5)), i = Math.min(nu - 1, Math.floor(u)), j = Math.min(nv - 1, Math.floor(v)), i1 = Math.min(nu - 1, i + 1), j1 = Math.min(nv - 1, j + 1), a = u - i, b = v - j, f = (p, r) => (on[p * nv + r] ? hi : lo); return (f(i, j) * (1 - a) + f(i1, j) * a) * (1 - b) + (f(i, j1) * (1 - a) + f(i1, j1) * a) * b; } };
    LT.set(R, q); return q;
  }
  const liteOf = (w) => { let last = null; return (x, z) => { const P = w._stP; if (!P) return 1; const inn = (r, m) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m; if (!last || !inn(last, 1.1)) { last = P.rooms.find((r) => inn(r, 0)) || P.rooms.find((r) => inn(r, 1.1)) || null; if (!last) return 1; } return lightsOf(last).at(x, z); }; };
  const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
  const WHITE = [1, 1, 1], GREY = [0.62, 0.65, 0.69], DIM = [0.34, 0.37, 0.41], LAMP = [2.1, 2.35, 2.7];
  // a face of four corners, turned to n; t: one tint or four; its uv four pairs
  function quad(mk, p, n, uv, t, glow) {
    const G0 = B._grp(mk), b = G0.p.length / 3, a = p[0], c = p[1], d = p[2], ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const flip = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0, many = Array.isArray(t[0]);
    for (let i = 0; i < 4; i++) { const k = glow ? (many ? t[i] : t) : tl(many ? t[i] : t, p[i][0], p[i][2]); G0.p.push(p[i][0], p[i][1], p[i][2]); G0.n.push(n[0], n[1], n[2]); G0.u.push(uv[i][0], uv[i][1]); G0.c.push(k[0], k[1], k[2]); }
    if (flip) G0.i.push(b, b + 2, b + 1, b, b + 3, b + 2); else G0.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const cellUV = (i) => { const [a, b, c, d] = cell(i); return [[a, b], [c, b], [c, d], [a, d]]; };
  const box = (mk, x0, y0, z0, x1, y1, z1, t, o) => { if (x1 < x0) [x0, x1] = [x1, x0]; if (z1 < z0) [z0, z1] = [z1, z0]; B.flat(mk, x0, y0, z0, x1, y1, z1, Object.assign({ uv: 2, grad: false, tint: o && o.glow ? t : tl(t, (x0 + x1) / 2, (z0 + z1) / 2) }, o)); };
  // a box with its edges taken off (c: how much), so that its corners catch the light; s: metres a tile
  function cham(mk, x0, y0, z0, x1, y1, z1, c, t, s) {
    if (x1 < x0) [x0, x1] = [x1, x0]; if (z1 < z0) [z0, z1] = [z1, z0]; c = Math.min(c, (x1 - x0) * 0.45, (y1 - y0) * 0.45, (z1 - z0) * 0.45);
    const k = 1 / (s || 2), T = t || WHITE, X = [x0, x1], Y = [y0, y1], Z = [z0, z1], P = (i, j, l, a) => [X[i] + (a === 0 ? 0 : i ? -c : c), Y[j] + (a === 1 ? 0 : j ? -c : c), Z[l] + (a === 2 ? 0 : l ? -c : c)];
    const uvx = (p) => [p[2] * k, p[1] * k], uvy = (p) => [p[0] * k, p[2] * k], uvz = (p) => [p[0] * k, p[1] * k], q = (p, n, f) => quad(mk, p, n, p.map(f), T), R2 = Math.SQRT1_2, R3 = 0.57735;
    for (const i of [0, 1]) { const s1 = i ? 1 : -1; q([P(i, 0, 0, 0), P(i, 0, 1, 0), P(i, 1, 1, 0), P(i, 1, 0, 0)], [s1, 0, 0], uvx); q([P(0, i, 0, 1), P(1, i, 0, 1), P(1, i, 1, 1), P(0, i, 1, 1)], [0, s1, 0], uvy); q([P(0, 0, i, 2), P(1, 0, i, 2), P(1, 1, i, 2), P(0, 1, i, 2)], [0, 0, s1], uvz); }
    for (const i of [0, 1]) for (const j of [0, 1]) { const a = i ? R2 : -R2, b = j ? R2 : -R2; q([P(i, j, 0, 0), P(i, j, 1, 0), P(i, j, 1, 1), P(i, j, 0, 1)], [a, b, 0], uvx); q([P(i, 0, j, 0), P(i, 1, j, 0), P(i, 1, j, 2), P(i, 0, j, 2)], [a, 0, b], uvz); q([P(0, i, j, 1), P(1, i, j, 1), P(1, i, j, 2), P(0, i, j, 2)], [0, a, b], uvz); }
    for (const i of [0, 1]) for (const j of [0, 1]) for (const l of [0, 1]) { const p = [P(i, j, l, 0), P(i, j, l, 1), P(i, j, l, 2)]; quad(mk, [p[0], p[1], p[2], p[2]], [i ? R3 : -R3, j ? R3 : -R3, l ? R3 : -R3], [p[0], p[1], p[2], p[2]].map(uvz), T); }
  }
  const GEO = {}, gk = (k, f) => GEO[k] || (GEO[k] = f());
  const cylG = (n) => gk('cyl' + n, () => new THREE.CylinderGeometry(1, 1, 1, n, 1)), tubG = (n) => gk('tub' + n, () => new THREE.CylinderGeometry(1, 1, 1, n, 1, true)), sphG = (n) => gk('sph' + n, () => new THREE.SphereGeometry(1, n, Math.round(n * 0.7)));
  const M4 = (x, y, z, rx, ry, rz, sx, sy, sz) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')), V(sx ?? 1, sy ?? sx ?? 1, sz ?? sx ?? 1));
  const UP = V(0, 1, 0);
  // a round bar from a to b
  function rod(mk, a, b, r, t, n, glow) { const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); if (L < 0.001) return; const m = new THREE.Matrix4().compose(V((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(L)), V(r, L, r)); B.geo(mk, cylG(n || 8), m, { tint: glow ? t : tl(t || WHITE, (a[0] + b[0]) / 2, (a[2] + b[2]) / 2), su: Math.max(1, Math.round(r * 6)), sv: Math.max(0.5, L / 2) }); }
  const pipe = (mk, pts, r, t, n) => { for (let i = 0; i < pts.length - 1; i++) { rod(mk, pts[i], pts[i + 1], r, t, n || 10); if (i) B.geo(mk, sphG(10), M4(...pts[i], 0, 0, 0, r * 1.12), { tint: tl(t || WHITE, pts[i][0], pts[i][2]) }); } };
  const cyl = (mk, x, y0, z, r, y1, t, n, glow, r2) => { B.geo(mk, r2 === undefined ? cylG(n || 20) : gk('con' + (r2 / r).toFixed(2) + (n || 20), () => new THREE.CylinderGeometry(r2 / r, 1, 1, n || 20, 1)), M4(x, (y0 + y1) / 2, z, 0, 0, 0, r, y1 - y0, r), { tint: glow ? t : tl(t || WHITE, x, z), su: Math.max(1, Math.round(r * 3)), sv: Math.max(0.5, (y1 - y0) / 2) }); };
  // what glows: brighter than its room, the same in every one of them
  const lamp = (x0, y0, z0, x1, y1, z1, c) => box('stLamp', x0, y0, z0, x1, y1, z1, c || LAMP, { glow: true });

  // ---- a side of a room as a line of its own: u along it, y up, d out of the wall into the room
  const sideOf = (R, s) => (s === 'N' ? { ax: 'x', at: R.z0, n: 1, a0: R.x0, a1: R.x1 } : s === 'S' ? { ax: 'x', at: R.z1, n: -1, a0: R.x0, a1: R.x1 } : s === 'W' ? { ax: 'z', at: R.x0, n: 1, a0: R.z0, a1: R.z1 } : { ax: 'z', at: R.x1, n: -1, a0: R.z0, a1: R.z1 });
  // (S.dk: what is drawn inside a wall, as much nearer its face)
  const PT = (S, u, y, d) => (d < 0 && S.dk ? PT0(S, u, y, d * S.dk) : PT0(S, u, y, d));
  const PT0 = (S, u, y, d) => (S.ax === 'x' ? [u, y, S.at + S.n * d] : [S.at + S.n * d, y, u]);
  const NR = (S, u, y, d) => (S.ax === 'x' ? [u, y, S.n * d] : [S.n * d, y, u]);
  const sbox = (S, u0, y0, d0, u1, y1, d1, mk, t, o) => { const a = PT(S, u0, y0, d0), b = PT(S, u1, y1, d1); box(mk, a[0], y0, a[2], b[0], y1, b[2], t, o); };
  const scham = (S, u0, y0, d0, u1, y1, d1, mk, c, t, s) => { const a = PT(S, u0, y0, d0), b = PT(S, u1, y1, d1); cham(mk, a[0], y0, a[2], b[0], y1, b[2], c, t, s); };
  // (a flat piece on the wall, its picture upright and read from the room)
  const splane = (S, u0, y0, u1, y1, d, mk, uv, t, glow) => { const f = S.ax === 'x' ? S.n > 0 : S.n < 0, a = f ? u0 : u1, b = f ? u1 : u0; quad(mk, [PT(S, a, y0, d), PT(S, b, y0, d), PT(S, b, y1, d), PT(S, a, y1, d)], NR(S, 0, 0, 1), uv, t || WHITE, glow); };
  const tile = (u0, y0, u1, y1, s) => [[u0 / s, y0 / s], [u1 / s, y0 / s], [u1 / s, y1 / s], [u0 / s, y1 / s]];
  // ---- marks (fieldage.js DEC): on a wall, u by y, w by h (f: turned left to right); on a floor or a ceiling, s across, turned by a
  const DK = (k, f) => { const c = G.Aged.cell(k); return f ? [c[1], c[0], c[3], c[2]] : c; };
  const wdec = (S, u, y, w, h, k, f, d, t) => splane(S, u - w / 2, y, u + w / 2, y + h, d ?? -0.095, 'stDec', DK(k, f), t || WHITE);
  const hdec = (x, y, z, s, k, a, up, t) => { const c = Math.cos(a) * s / 2, q = Math.sin(a) * s / 2, P = (i, j) => [x + i * c - j * q, y, z + i * q + j * c]; quad('stDec', [P(-1, 1), P(1, 1), P(1, -1), P(-1, -1)], [0, up, 0], DK(k), t || WHITE); };
  // a board off its place, leaning on a wall or hung by an edge: u0 .. u1, from (y0, d0) to (y1, d1), th thick; k: how far its upper edge has slid along
  function slab(S, u0, u1, y0, d0, y1, d1, th, mk, t, s, k) {
    k = k || 0; const L = Math.hypot(y1 - y0, d1 - d0), ny = -(d1 - d0) / L, nd = (y1 - y0) / L, P = (u, e, o) => PT(S, u + (e ? k : 0), (e ? y1 : y0) + ny * o, (e ? d1 : d0) + nd * o), W = u1 - u0;
    for (const o of [th, 0]) quad(mk, [P(u0, 0, o), P(u1, 0, o), P(u1, 1, o), P(u0, 1, o)], NR(S, 0, o ? ny : -ny, o ? nd : -nd), [[0, 0], [W / s, 0], [W / s, L / s], [0, L / s]], o ? t : mul(t, 0.5));
    for (const [u, n] of [[u0, -1], [u1, 1]]) quad(mk, [P(u, 0, 0), P(u, 0, th), P(u, 1, th), P(u, 1, 0)], NR(S, n, 0, 0), [[0, 0], [0.02, 0], [0.02, 1], [0, 1]], mul(t, 0.7));
    for (const [e, n] of [[0, -1], [1, 1]]) quad(mk, [P(u0, e, 0), P(u1, e, 0), P(u1, e, th), P(u0, e, th)], NR(S, 0, n * nd, -n * ny), [[0, 0], [1, 0], [1, 0.02], [0, 0.02]], mul(t, 0.85));
  }
  // a cable through the points of L, r thick
  const CABLE = ['#15171a', '#15171a', '#6e2018', '#a8841e', '#23415e'];
  const cable = (L, r, k) => { const c = lin(CABLE[(k * 5) | 0]); for (let i = 0; i < L.length - 1; i++) rod('stBlack', L[i], L[i + 1], r, c, 5); };
  // (hanging from a by its own weight, len long, its end drifted by k)
  const strand = (a, len, r, k) => { const L = [a], q = k * 6.283; for (let i = 1; i <= 4; i++) { const f = i / 4; L.push([a[0] + Math.cos(q) * 0.16 * f * f, a[1] - len * f, a[2] + Math.sin(q) * 0.16 * f * f]); } cable(L, r, (k * 7.3) % 1); };
  // a screen by its number: most are dead, some hang on the last thing they showed, a few still run. v: how bright one that runs is
  const SCR = (k, v) => { const q = (k * 53.71) % 1; return !R_ON || q < 0.58 ? null : q < 0.83 ? mul([1, 0.95, 0.88], v * 0.27) : mul(WHITE, v * 0.8); }, DEAD = [0.035, 0.04, 0.05];
  const pane = (S, u0, y0, u1, y1, d, k, v) => { const t = SCR(k, v); if (t) splane(S, u0, y0, u1, y1, d, 'stScreen', cellUV((k * 97 | 0) % 32), t, true); else splane(S, u0, y0, u1, y1, d, 'stBlack', tile(u0, y0, u1, y1, 2), DEAD); };
  // a flat face with pieces left out of it, [u0, u1, y0, y1] each; t(y): its tint by height
  function cutPlane(S, u0, y0, u1, y1, d, mk, s, t, HL) {
    const U1 = [u0, u1], Y1 = [y0, y1]; for (const q of HL) { for (const v of [q[0], q[1]]) if (v > u0 + 0.001 && v < u1 - 0.001) U1.push(v); for (const v of [q[2], q[3]]) if (v > y0 + 0.001 && v < y1 - 0.001) Y1.push(v); } const o = (a, b) => a - b; U1.sort(o); Y1.sort(o);
    for (let i = 0; i < U1.length - 1; i++) for (let j = 0; j < Y1.length - 1; j++) { const a = U1[i], b = U1[i + 1], c = Y1[j], e = Y1[j + 1]; if (b - a < 0.001 || e - c < 0.001 || HL.some((q) => (a + b) / 2 > q[0] && (a + b) / 2 < q[1] && (c + e) / 2 > q[2] && (c + e) / 2 < q[3])) continue; splane(S, a, c, b, e, d, mk, tile(a, c, b, e, s), [t(c), t(c), t(e), t(e)]); }
  }

  // ================================================================ the plan
  // R: { id, x0, z0, x1, z1 (the inside), h, kind, tube }; two of them that share an edge open on each other there. The walls, a metre thick,
  // stand outside of them: between two that do not meet lie two metres at least
  ST.H = { gate: 12.5, dock: 8, hub: 15, ring: 7.2, spine: 11, lab: 6.6, green: 10, hangar: 12, live: 5.8, store: 7.2, power: 8.4, tube: 5.4, wide: 6.6 };
  ST.LAYOUTS = ['hub', 'ring', 'spine'];
  ST.W = 96;
  ST.plan = function (rng, o) {
    const W = ST.W, D = o.D, cx = W / 2, L = [], h = ST.H;
    const add = (id, kind, x0, z0, x1, z1, hh, more) => { const r = Object.assign({ id, kind, x0, z0, x1, z1, h: hh ?? h[kind] }, more); L.push(r); return r; };
    const tube = (x0, z0, x1, z1, hh, along) => add('t' + L.length, 'tube', x0, z0, x1, z1, hh || h.tube, { tube: true, along });
    const gate = add('gate', 'gate', 6, 0, W - 6, 17), dock = add('dock', 'dock', cx - 14, D - 16, cx + 14, D); void gate; void dock;
    let mid, half, out;   // (what stands in the middle; how far its sides are from the middle line; the outer rooms' outer side)
    if (o.layout === 'ring') {
      half = 19; out = 4; const z0 = 30, z1 = D - 32, q = 11;
      mid = [add('rn', 'ring', cx - half, z0, cx + half, z0 + q), add('rs', 'ring', cx - half, z1 - q, cx + half, z1), add('rw', 'ring', cx - half, z0 + q, cx - half + q, z1 - q), add('re', 'ring', cx + half - q, z0 + q, cx + half, z1 - q)];
      tube(cx - 6, 17, cx + 6, z0, h.wide, 'z'); tube(cx - 5, z1, cx + 5, D - 16, h.wide, 'z');
    } else if (o.layout === 'spine') {
      half = 10; out = 7; mid = [add('spine', 'spine', cx - half, 24, cx + half, D - 23)];
      tube(cx - 6, 17, cx + 6, 24, h.wide, 'z'); tube(cx - 5, D - 23, cx + 5, D - 16, h.wide, 'z');
    } else {
      half = 18; out = 4; mid = [add('hub', 'hub', cx - half, 31, cx + half, D - 34)];
      tube(cx - 6, 17, cx + 6, 31, h.wide, 'z'); tube(cx - 5, D - 34, cx + 5, D - 16, h.wide, 'z');
    }
    // ---- the outer rooms: two down one side, three down the other
    const two = rng.chance(0.5) ? -1 : 1, rooms = [];
    for (const s of [-1, 1]) {
      const inn = half + 6, x0 = s < 0 ? out : cx + inn, x1 = s < 0 ? cx - inn : W - out, z0 = 23 + rng.int(0, 1), z1 = D - 5 - rng.int(0, 1), n = s === two ? 2 : 3, gap = n === 2 ? rng.int(5, 7) : 5, len = z1 - z0 - gap * (n - 1);
      const cut = n === 2 ? [Math.round(len * rng.range(0.36, 0.44))] : [Math.round(len / 3 + rng.range(-2, 2)), Math.round(len / 3 + rng.range(-2, 2))]; let z = z0; const col = [];
      for (let i = 0; i < n; i++) { const e = i === n - 1 ? z1 : z + cut[i]; col.push(add('m' + (rooms.length + 1), 'lab', x0, z, x1, e, 6, { s })); rooms.push(col[i]); z = e + gap; }
      // (from the gates' hall, one to the next, and to the dock)
      const at = () => rng.int(x0 + 4, x1 - 4); let x = Math.max(11, Math.min(W - 11, at())); tube(x - 3, 17, x + 3, col[0].z0, 0, 'z');
      for (let i = 0; i < n - 1; i++) { x = at(); tube(x - 3, col[i].z1, x + 3, col[i + 1].z0, 0, 'z'); }
      const zd = D - 11; if (s < 0) tube(x1, zd - 3, cx - 14, zd + 3, 0, 'x'); else tube(cx + 14, zd - 3, x0, zd + 3, 0, 'x');
      // (and each to the middle, if it lies beside it)
      for (const m of col) {
        const c = []; for (const q of mid) { if (s < 0 ? q.x0 !== cx - half : q.x1 !== cx + half) continue; const a = Math.max(m.z0, q.z0) + 4, b = Math.min(m.z1, q.z1) - 4; if (b >= a) c.push([a, b]); }
        if (!c.length) continue; const [a, b] = rng.pick(c), zc = rng.int(Math.ceil(a), Math.floor(b)); if (s < 0) tube(x1, zc - 3, cx - half, zc + 3, 0, 'x'); else tube(cx + half, zc - 3, x0, zc + 3, 0, 'x');
      }
    }
    // what each is: the hangar the largest, a laboratory and a glasshouse always
    const area = (r) => (r.x1 - r.x0) * (r.z1 - r.z0), big = rooms.slice().sort((a, b) => area(b) - area(a))[0], rest = rng.shuffle(rooms.filter((r) => r !== big)), kinds = ['lab', 'green'].concat(rng.shuffle(['power', 'live', 'store']));
    big.kind = 'hangar'; rest.forEach((r, i) => { r.kind = kinds[i]; }); for (const r of rooms) r.h = h[r.kind];
    // how much light is left in each; the ways to the dark ones are dark as well, and one more way or two
    const LM = { gate: 1, dock: 0.95, hub: 1, ring: 0.95, spine: 1, lab: 1, green: 0.95, hangar: 0.8, live: 0.8, store: 0.5, power: 0.4, tube: 1 };
    for (const r of L) r.lum = LM[r.kind];
    // ---- where two meet
    const doors = [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], dx = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), dz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0); let q = null;
      if (dx > 1 && (a.z1 === b.z0 || a.z0 === b.z1)) q = { ax: 'x', at: a.z1 === b.z0 ? a.z1 : a.z0, u0: Math.max(a.x0, b.x0), u1: Math.min(a.x1, b.x1), lo: a.z1 === b.z0 ? a : b, hi: a.z1 === b.z0 ? b : a };
      else if (dz > 1 && (a.x1 === b.x0 || a.x0 === b.x1)) q = { ax: 'z', at: a.x1 === b.x0 ? a.x1 : a.x0, u0: Math.max(a.z0, b.z0), u1: Math.min(a.z1, b.z1), lo: a.x1 === b.x0 ? a : b, hi: a.x1 === b.x0 ? b : a };
      if (!q) continue; q.big = q.lo.tube ? q.hi : q.hi.tube ? q.lo : q.lo.h >= q.hi.h ? q.lo : q.hi; q.small = q.big === q.lo ? q.hi : q.lo; q.top = Math.min(q.lo.h, q.hi.h) - 0.8; q.dir = q.small === q.hi ? 1 : -1; doors.push(q);
    }
    for (const t of L) if (t.tube) { const e = doors.filter((q) => q.lo === t || q.hi === t).map((q) => (q.lo === t ? q.hi : q.lo)); if (e.some((r) => r.kind === 'power') || (!e.some((r) => ['gate', 'dock'].includes(r.kind)) && rng.chance(0.25))) t.lum = 0.45; }
    return { W, D, rooms: L, doors, mid, layout: o.layout };
  };
  ST.sides = ['N', 'S', 'W', 'E'];
  // the lengths of a side that are open on another room: [u0, u1, top]
  ST.opens = (P, R, s) => P.doors.filter((q) => (q.lo === R || q.hi === R) && (s === 'S' ? q.ax === 'x' && q.lo === R : s === 'N' ? q.ax === 'x' && q.hi === R : s === 'E' ? q.ax === 'z' && q.lo === R : q.ax === 'z' && q.hi === R)).map((q) => [q.u0, q.u1, q.top, q]).sort((a, b) => a[0] - b[0]);
  // nothing of the station within so far of a stretch of a side, outside of it
  ST.clear = (P, S, u0, u1, d0, d1) => { const a = PT(S, u0, 0, -d0), b = PT(S, u1, 0, -d1), x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[2], b[2]), z1 = Math.max(a[2], b[2]); return !P.rooms.some((r) => x1 > r.x0 - 1 && x0 < r.x1 + 1 && z1 > r.z0 - 1 && z0 < r.z1 + 1) && !(P.block || []).some((r) => x1 > r[0] && x0 < r[2] && z1 > r[1] && z0 < r[3]); };

  // ================================================================ a room: its floor, its walls bay by bay, its ceiling
  // a box that stops you (drawn by who calls it)
  const stop = (w, x0, y0, z0, x1, y1, z1, surf, o) => { if (x1 < x0) [x0, x1] = [x1, x0]; if (z1 < z0) [z0, z1] = [z1, z0]; if (x1 - x0 < 0.001 || y1 - y0 < 0.001 || z1 - z0 < 0.001) return null; const c = w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'metal', tag: o && o.tag }); c.vis = true; c.noFire = true; c.mk = (o && o.mk) || 'stPlain'; if (o && o.over) c.navIgnore = true; return c; };
  const sstop = (w, S, u0, y0, d0, u1, y1, d1, surf, o) => { const a = PT(S, u0, y0, d0), b = PT(S, u1, y1, d1); return stop(w, a[0], y0, a[2], b[0], y1, b[2], surf, o); };
  const glassQ = (w, p, n) => { (w._stGlass || (w._stGlass = [])).push([p, n]); };
  let glassM = null;
  const glassMat = () => glassM || (glassM = Object.assign(new THREE.MeshStandardMaterial({ color: 0x8c9094, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.02, depthWrite: false, side: THREE.DoubleSide, fog: false }), { name: 'stGlass', envMapIntensity: 0.05 }));
  function glassDone(w) {
    const L = w._stGlass; delete w._stGlass; if (!L || !L.length) return;
    w.deferred.push((grp) => {
      const p = [], n = [], u = [], ix = []; for (const [q, m] of L) { const b = p.length / 3; q.forEach((v, i) => { p.push(...v); n.push(...m); u.push(i === 1 || i === 2 ? 1 : 0, i > 1 ? 1 : 0); }); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, glassMat()); m.name = 'stGlass'; m.castShadow = false; m.receiveShadow = false; m.renderOrder = 1; grp.add(m);
    });
  }
  const DOOR = 5.2;   // how high the ways out are
  const ledc = (k) => ((k * 137.3) % 1 < 0.62 ? [0.03, 0.034, 0.036] : k < 0.55 ? [0.15, 1.9, 0.7] : k < 0.85 ? [0.2, 0.9, 2.4] : [2.6, 0.7, 0.08]);

  // ---- one bay of a wall, u0 .. u1, t its make. T1: where the line of light runs
  const BAY = {
    panel(S, u0, u1, T1, R, k) {
      const m = (u0 + u1) / 2, q = hsh(u0, S.at, 21 + k);
      if (q < 0.2) { sbox(S, m - 0.55, 0.62, -0.1, m + 0.55, 1.02, -0.06, 'stDark', GREY, { uv: 1.2 }); for (let i = 0; i < 5; i++) sbox(S, m - 0.5, 0.67 + i * 0.065, -0.06, m + 0.5, 0.69 + i * 0.065, -0.035, 'stBlack', DIM); }
      else if (q < 0.42) { const a = PT(S, u0 + 0.5, 1.12, -0.03), b = PT(S, u1 - 0.5, 1.12, -0.03); rod('stPlain', a, b, 0.022, lin('#e88a2e')); for (const u of [u0 + 0.5, u1 - 0.5]) rod('stSteel', PT(S, u, 1.12, -0.03), PT(S, u, 1.12, -0.1), 0.018); }
      else if (q < 0.6) { scham(S, m - 0.34, 1.5, -0.1, m + 0.34, 2.3, -0.045, 'stPlain', 0.02, GREY); const c = lin(['#c23b2e', '#2b6fa8', '#38a08c'][(q * 50 | 0) % 3]); splane(S, m - 0.28, 1.56, m + 0.28, 1.84, -0.044, 'stSign', cellUV(q < 0.52 ? 19 : 21), WHITE); sbox(S, m - 0.28, 1.9, -0.05, m + 0.28, 2.24, -0.04, 'stBlack', c); }
      else if (q > 0.72 && u1 - u0 > 2.4 && TH[R.kind]) mural(S, m, 1.5, Math.min(1.9, T1 - 1.9), R);
      else if (q < 0.7) splane(S, m - 0.5, 2.3, m + 0.5, 2.8, -0.095, 'stSign', cellUV(R.kind === 'power' ? 20 : 22), WHITE);
    },
    locker(S, u0, u1, T1) {
      const n = Math.max(2, Math.round((u1 - u0 - 0.4) / 0.95)), s = (u1 - u0 - 0.4) / n, top = Math.min(T1 - 0.25, 3.5);
      for (let i = 0; i < n; i++) { const a = u0 + 0.2 + i * s + 0.02, b = a + s - 0.04, k = hsh(a, S.at, 31), st = lockState(S, a, i, n); if (st) { lockerOpen(S, a, b, top, k); if (st > 1) scham(S, b + 0.06, 0.36, -0.006, Math.min(u1 - 0.22, b + s - 0.02), top - 0.02, 0.016, 'stPlain', 0.008, mul(WHITE, 0.8)); continue; } scham(S, a, 0.34, -0.1, b, top, -0.012, 'stPlain', 0.03, mul(WHITE, 0.86 + 0.14 * k)); sbox(S, b - 0.16, 1.15, -0.012, b - 0.1, 1.65, 0, 'stDark', GREY); sbox(S, a + 0.12, top - 0.55, -0.012, b - 0.12, top - 0.3, -0.006, 'stBlack', mul(DIM, 0.5)); lampS(S, a + 0.1, top - 0.2, -0.012, a + 0.2, top - 0.17, -0.004, ledc(k)); }
      sbox(S, u0 + 0.2, top, -0.1, u1 - 0.2, T1 - 0.04, -0.05, 'stDark', GREY, { uv: 2 });
    },
    rack(S, u0, u1, T1) {
      const a0 = u0 + 0.24, a1 = u1 - 0.24, n = Math.max(2, Math.round((a1 - a0) / 1.1)), s = (a1 - a0) / n; splane(S, a0, 0.3, a1, T1 - 0.05, -0.34, 'stDark', tile(a0, 0.3, a1, T1, 2), DIM);
      sbox(S, a0 - 0.02, 0.28, -0.36, a0 + 0.05, T1, -0.02, 'stPlain', GREY); sbox(S, a1 - 0.05, 0.28, -0.36, a1 + 0.02, T1, -0.02, 'stPlain', GREY); sbox(S, a0, T1 - 0.12, -0.36, a1, T1, -0.02, 'stPlain', GREY); sbox(S, a0, 0.28, -0.36, a1, 0.36, -0.02, 'stPlain', GREY);
      for (let i = 0; i < n; i++) { const p = a0 + i * s; if (i) sbox(S, p - 0.03, 0.36, -0.34, p + 0.03, T1 - 0.12, -0.03, 'stSteel', GREY); let y = 0.42, q = 0; while (y < T1 - 0.4) { const k = hsh(p, y * 7 + S.at, 33), hh = Math.min(T1 - 0.18 - y, k < 0.3 ? 0.22 : k < 0.7 ? 0.42 : 0.66); if (hh < 0.12) break;
        const b0 = p + 0.05, b1 = p + s - 0.05; if (k > 0.16) { const t = k < 0.45 ? mul(WHITE, 0.72) : k < 0.8 ? GREY : lin('#33506e'); scham(S, b0, y, -0.33, b1, y + hh - 0.04, -0.045, k > 0.6 ? 'stDark' : 'stPlain', 0.012, t, 1);
          if (hh > 0.36 && k < 0.55) pane(S, b0 + 0.08, y + 0.07, b1 - 0.3, y + hh - 0.11, -0.0445, k, 1.1); else for (let j = 0; j < 4; j++) lampS(S, b0 + 0.08 + j * 0.09, y + hh / 2 - 0.03, -0.045, b0 + 0.12 + j * 0.09, y + hh / 2 - 0.005, -0.04, hsh(p + j, y, 34) < 0.7 ? ledc(hsh(p + j, y, 35)) : [0.03, 0.03, 0.03]);
          const e = PT(S, b1 - 0.1, y + 0.06, -0.03), f = PT(S, b1 - 0.1, y + hh - 0.1, -0.03); rod('stSteel', e, f, 0.012); } y += hh; if (++q > 12) break; } }
    },
    screen(S, u0, u1, T1) {
      const m = (u0 + u1) / 2, hw = Math.min(1.35, (u1 - u0) / 2 - 0.3), k = hsh(m, S.at, 41); scham(S, m - hw, 1.35, -0.1, m + hw, 1.35 + hw + 0.12, -0.03, 'stBlack', 0.03, DIM); pane(S, m - hw + 0.06, 1.41, m + hw - 0.06, 1.35 + hw + 0.06, -0.0285, k, 1.25);
      scham(S, m - hw, 0.75, -0.1, m + hw, 1.2, -0.02, 'stPlain', 0.03, GREY); for (let i = 0; i < 9; i++) lampS(S, m - hw + 0.18 + i * 0.16, 0.95, -0.02, m - hw + 0.28 + i * 0.16, 1.01, -0.012, hsh(m + i, S.at, 42) < 0.6 ? ledc(hsh(m, i, 43)) : [0.04, 0.04, 0.05]);
    },
    pipes(S, u0, u1, T1) {
      const n = 4, c = [GREY, lin('#c8a23c'), WHITE, lin('#3a6f9c')]; for (let i = 0; i < n; i++) { const u = u0 + 0.55 + i * 0.3, r = [0.075, 0.045, 0.09, 0.05][i]; rod(i === 2 ? 'stFoil' : 'stPlain', PT(S, u, 0.3, -r - 0.005), PT(S, u, T1, -r - 0.005), r * 0.98, c[i], 10); for (const y of [1.0, 2.6]) sbox(S, u - r - 0.03, y, -0.1, u + r + 0.03, y + 0.07, -0.004, 'stDark', GREY); }
      const v = u0 + 0.55; rod('stSteel', PT(S, v, 1.45, -0.075), PT(S, v, 1.45, -0.012), 0.12, lin('#c23b2e'), 14); if (u1 - u0 > 2.8) { scham(S, u1 - 1.3, 0.9, -0.1, u1 - 0.4, 2.2, -0.02, 'stDark', 0.02, WHITE, 1.4); splane(S, u1 - 1.15, 1.75, u1 - 0.55, 2.05, -0.0195, 'stSign', cellUV(20), WHITE); }
    },
    pad(S, u0, u1, T1, R) { void R; const n = 2, s = (u1 - u0 - 0.3) / n; for (let i = 0; i < n; i++) { const a = u0 + 0.15 + i * s + 0.015; for (const [y0, y1] of [[0.34, T1 * 0.48], [T1 * 0.48 + 0.03, T1 - 0.06]]) scham(S, a, y0, -0.1, a + s - 0.03, y1, -0.015, 'stPad', 0.05, WHITE, 1.2); } },
  };
  // ---- a board gone from a wall: one of the two a tile has (the joints of stPanel), over the dado or next to the line of light. Behind it the run of pipes and
  // cable the wall is full of; the board itself leans under the hole, or hangs on by a corner
  const openAt = (S, u0, u1, T1) => { const c = []; for (let a = Math.ceil((u0 + 0.16) / 1.2) * 1.2; a + 1.2 < u1 - 0.14; a += 1.2) c.push(a); if (!c.length) return null; const a = c[(hsh(u0, S.at, 222) * c.length) | 0], up = hsh(u0, S.at, 223) < 0.3 && T1 > 3.6; return [a, a + 1.2, up ? 2.4 : 1.06, up ? T1 : 2.4]; };
  function inner(S0, a, b, y0, y1, D, t) {
    const S = Object.assign({}, S0, { dk: 1 }); splane(S, a, y0, b, y1, -D, 'stDark', tile(a, y0, b, y1, 2), mul(DIM, t || 0.8)); for (const [u, k] of [[a, 1], [b, -1]]) quad('stDark', [PT(S, u, y0, -0.1), PT(S, u, y0, -D), PT(S, u, y1, -D), PT(S, u, y1, -0.1)], NR(S, k, 0, 0), tile(0, y0, D, y1, 2), [GREY, DIM, DIM, GREY]);
    for (const [y, k] of [[y0, 1], [y1, -1]]) quad('stDark', [PT(S, a, y, -0.1), PT(S, b, y, -0.1), PT(S, b, y, -D), PT(S, a, y, -D)], [0, k, 0], tile(a, 0, b, D, 2), [GREY, GREY, DIM, DIM]); return S;
  }
  BAY.open = (S0, u0, u1, T1) => {
    const q = openAt(S0, u0, u1, T1); if (!q) return; const [a, b, y0, y1] = q, k = hsh(a, S0.at, 224), S = inner(S0, a, b, y0, y1, 0.42), H1 = y1 - y0, kind = (k * 3) | 0;
    for (const [p, e, c, d] of [[a, b, y0, y0 + 0.035], [a, b, y1 - 0.035, y1], [a, a + 0.035, y0, y1], [b - 0.035, b, y0, y1]]) sbox(S, p, c, -0.135, e, d, -0.104, 'stSteel', GREY);   // (the lip it was screwed to)
    if (kind !== 1) for (let i = 0; i < 3; i++) { const y = y0 + H1 * (0.2 + 0.22 * i), r = [0.05, 0.032, 0.042][i]; rod(i === 1 ? 'stFoil' : 'stPlain', PT(S, a, y, -0.33), PT(S, b, y, -0.33), r, [GREY, WHITE, lin('#7c5a2c')][i], 8); const u = a + 0.25 + 0.5 * hsh(a + i, y0, 225); rod('stDark', PT(S, u, y, -0.33), PT(S, u + 0.07, y, -0.33), r * 1.35, GREY, 8); }
    if (kind === 1) { scham(S, a + 0.14, y0 + 0.2, -0.41, a + 0.7, y1 - 0.24, -0.27, 'stPlain', 0.02, GREY); for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) { const u = a + 0.2 + j * 0.12, y = y0 + 0.34 + i * 0.36; sbox(S, u, y, -0.27, u + 0.085, y + 0.17, -0.25, 'stBlack', DIM); sbox(S, u + 0.03, y + (hsh(u, y, 226) < 0.5 ? 0.02 : 0.1), -0.25, u + 0.055, y + 0.07 + (hsh(u, y, 226) < 0.5 ? 0 : 0.08), -0.232, 'stPlain', WHITE); } }
    if (kind === 2) { for (let i = 0; i < 3; i++) scham(S, a + 0.05 + i * 0.37, y0 + H1 * 0.74, -0.41, a + 0.4 + i * 0.37, y1 - 0.04 - 0.1 * (i % 2), -0.25, 'stFoil', 0.05, mul(WHITE, 0.8), 1); }
    // (cable tied in a loom across the back of it, some of it pulled out over the lip)
    for (let i = 0; i < 5; i++) { const y = y0 + H1 * 0.9 - i * 0.03 - (kind === 2 ? 0.3 : 0), L = []; for (let j = 0; j <= 5; j++) L.push(PT(S, a + (b - a) * j / 5, y - 0.07 * Math.sin(j / 5 * PI) - 0.02 * hsh(i, j, 227), -0.25 + 0.012 * (i % 3))); cable(L, 0.013, hsh(a + i, S.at, 228)); }
    const n = 2 + ((hsh(a, S.at, 229) * 3) | 0); for (let i = 0; i < n; i++) { const v = hsh(a + i, S.at, 230), u = a + 0.2 + (b - a - 0.4) * ((i + 0.5) / n + 0.1 * (v - 0.5)), e = Math.max(0.35, y0 - 0.3 - v * 0.8), o = 0.02 + 0.03 * v; cable([PT(S, u - 0.1, y0 + H1 * 0.8, -0.26), PT(S, u, y0 + 0.24, -0.2), PT(S, u + 0.02, y0 + 0.03, -0.1), PT(S, u + 0.03, y0 - 0.1, o * 0.4), PT(S, u + 0.05 * (v - 0.5), e, o), PT(S, u + 0.16 * (v - 0.5), e - 0.07, o + 0.02)], 0.011, v); }
    const w1 = hsh(a, S.at, 231), o = (w1 - 0.5) * 0.7, p0 = Math.max(u0 + 0.16, Math.min(u1 - 1.36, a + o)); if (w1 < 0.62) slab(S0, p0, p0 + 1.17, 0.012, 0.13, 0.012 + Math.min(1.33, H1), -0.05, 0.022, 'stPanel', mul(WHITE, 0.94), 2.4, 0.05 * (w1 - 0.3)); else if (y0 > 2) { const c = Math.cos(0.34), e = Math.sin(0.34) * (w1 > 0.8 ? 1 : -1), px = w1 > 0.8 ? a + 0.05 : b - 0.05, Q = (i, j, d) => PT(S0, px + (w1 > 0.8 ? 1 : -1) * i * c * 1.15 - j * e * 0 + e * j * 0.9, y1 - 0.06 - j * c * 0.9 - i * Math.abs(e) * 1.15, d); for (const d of [-0.05, -0.072]) quad('stPanel', [Q(0, 1, d), Q(1, 1, d), Q(1, 0, d), Q(0, 0, d)], NR(S0, 0, 0, d > -0.06 ? 1 : -1), [[0, 0], [0.5, 0], [0.5, 0.4], [0, 0.4]], WHITE); }
  };
  // ---- a locker left open (1), its door flat against the next one (2): what its owner did not come back for
  const lockState = (S, a, i, n) => { const q = (j) => hsh(a * 3 + j, S.at, 241) < 0.24; void n; return q(0) ? (i + 1 < n && hsh(a, S.at, 242) < 0.6 ? 2 : 1) : 0; };
  const lockHoles = (S, u0, u1, T1) => { const n = Math.max(2, Math.round((u1 - u0 - 0.4) / 0.95)), s = (u1 - u0 - 0.4) / n, top = Math.min(T1 - 0.25, 3.5), L = []; for (let i = 0; i < n; i++) { const a = u0 + 0.2 + i * s + 0.02; if (lockState(S, a, i, n)) L.push([a, a + s - 0.04, 0.34, top]); } return L; };
  function lockerOpen(S0, a, b, top, k) {
    const S = inner(S0, a, b, 0.34, top, 0.5, 1.1), m = (a + b) / 2, y2 = top - 0.5; sbox(S, a, y2, -0.49, b, y2 + 0.03, -0.11, 'stSteel', GREY); rod('stSteel', PT(S, a, y2 - 0.1, -0.3), PT(S, b, y2 - 0.1, -0.3), 0.014, WHITE, 6);
    const C = ['#5d6f7e', '#8a5a34', '#77756a', '#34506a', '#6d3f34']; if (k > 0.25) for (let i = 0; i < (k > 0.7 ? 2 : 1); i++) { const c = lin(C[((k * 31) | 0) % 5 ^ i]), u = m - 0.16 + i * 0.26, w1 = 0.2, L = 1.1 + 0.3 * k, n = 5; rod('stSteel', PT(S, u, y2 - 0.1, -0.3), PT(S, u, y2 - 0.18, -0.3), 0.007, WHITE, 5);   // (a coverall on its hook, in folds)
      for (let j = 0; j < n; j++) { const e0 = u - w1 + 2 * w1 * j / n, e1 = e0 + 2 * w1 / n, d0 = -0.24 - (j % 2) * 0.06, d1 = -0.24 - ((j + 1) % 2) * 0.06, sh = (e) => y2 - 0.17 - Math.abs(e - u) * 0.5; quad('stPad', [PT(S, e0 - (u - e0) * 0.15, y2 - 0.2 - L, d0), PT(S, e1 - (u - e1) * 0.15, y2 - 0.2 - L, d1), PT(S, e1, sh(e1), d1 - 0.02), PT(S, e0, sh(e0), d0 - 0.02)], NR(S, 0, 0, 1), tile(e0, 0, e1, L, 1.2), [mul(c, j % 2 ? 0.45 : 0.8), mul(c, j % 2 ? 0.8 : 0.45), mul(c, j % 2 ? 1 : 0.6), mul(c, j % 2 ? 0.6 : 1)]); } }
    if ((k * 7) % 1 < 0.7) { const c = lin(C[((k * 53) | 0) % 5]); scham(S, a + 0.08, 0.35, -0.46, b - 0.12, 0.62, -0.16, 'stPad', 0.09, c, 0.8); sbox(S, m - 0.05, 0.36, -0.462, m, 0.625, -0.158, 'stBlack', DIM); } else for (const e of [-0.11, 0.07]) { scham(S, m + e, 0.345, -0.4, m + e + 0.1, 0.42, -0.14, 'stBlack', 0.03, GREY); scham(S, m + e, 0.4, -0.4, m + e + 0.1, 0.62, -0.26, 'stBlack', 0.03, GREY); }   // (a bag; or a pair of boots)
    if (k < 0.5) scham(S, a + 0.1, y2 + 0.03, -0.44, a + 0.42, y2 + 0.2, -0.18, 'stPlain', 0.03, lin(C[((k * 17) | 0) % 5])); else for (let i = 0; i < 3; i++) sbox(S, a + 0.08, y2 + 0.03 + i * 0.05, -0.42 + i * 0.02, a + 0.44 - i * 0.03, y2 + 0.075 + i * 0.05, -0.16, 'stPad', lin(C[(i * 2 + ((k * 9) | 0)) % 5]));
  }
  const lampS = (S, u0, y0, d0, u1, y1, d1, c) => sbox(S, u0, y0, d0, u1, y1, d1, 'stLamp', c, { glow: true });
  let R_ON = true;
  // which bays a room's walls are made of
  const MIXB = {
    lab: ['panel', 'rack', 'locker', 'screen', 'panel', 'rack'], green: ['panel', 'pipes', 'panel', 'window', 'window'], hangar: ['panel', 'pipes', 'locker', 'rack', 'panel'], live: ['pad', 'pad', 'locker', 'screen', 'pad'], store: ['panel', 'locker', 'pipes', 'panel'], power: ['pipes', 'rack', 'rack', 'panel', 'screen'],
    gate: ['panel', 'locker', 'screen'], dock: ['locker', 'panel', 'screen', 'rack'], hub: ['panel', 'rack', 'screen', 'locker', 'panel'], ring: ['panel', 'rack', 'panel', 'locker'], spine: ['panel', 'locker', 'rack', 'panel', 'screen', 'pipes'], tube: ['panel', 'panel', 'pipes', 'rack'], shop: ['panel', 'locker', 'screen', 'panel', 'rack'], boss: ['rack', 'screen', 'rack', 'panel'], road: ['panel', 'rack', 'panel', 'locker'],
  };
  const WIN = { lab: 0.4, green: 0.85, hangar: 0.3, live: 0.55, store: 0.15, power: 0.2, gate: 1, dock: 0.5, hub: 0.6, ring: 1, spine: 0.7, tube: 0.9, shop: 0.6, boss: 0.62, road: 0.8 };

  // the stretch [a, b] of the side S of the room R, solid from the floor to its ceiling. win(u0, u1): may a window be there?
  function wallRun(w, R, S, a, b, win) {
    const L = b - a; if (L < 0.05) return; const TC = themeOf(R), WT = TC.wall, DD = lin(TC.dado), AC = lin(TC.accent), tw = (c) => [c[0] * WT[0], c[1] * WT[1], c[2] * WT[2]]; const h = R.h, n = Math.max(1, Math.round(L / 3.6)), s = L / n, T1 = Math.min(h - 0.95, 4.3), T2 = h - 0.7, big = R.kind === 'gate' || R.kind === 'boss';
    const st = []; for (let i = 0; i < n; i++) { const u0 = a + i * s, u1 = u0 + s, k = hsh(u0 + u1, S.at * 3, 51); let t = MIXB[R.kind][(hsh(u0, S.at, 52) * MIXB[R.kind].length) | 0]; const may = s > 1.9 && win && win(u0, u1); if (may && k < (R.kind === 'boss' && S.ax === 'x' && S.n > 0 ? 1 : WIN[R.kind])) t = 'window'; else if (t === 'window') t = 'panel'; if (s < 1.7) t = 'plain'; if (t === 'panel' && R.kind !== 'live' && hsh(u0 + u1, S.at, 232) < (R.kind === 'boss' ? 0.3 : 0.44) && openAt(S, u0, u1, T1)) t = 'open'; st.push([u0, u1, t]); }
    // ---- the boxes: whole lengths between windows; a window its sill, its head and its pane
    const sy = big ? 0.7 : R.kind === 'green' ? 1.0 : 0.95, hy = big ? h - 2.4 : R.kind === 'green' ? Math.min(h - 1.2, 6.2) : Math.min(T1 - 0.1, 4.2); let c0 = a - (S.c0 && a === S.a0 ? 1 : 0); const end = b + (S.c1 && b === S.a1 ? 1 : 0);   // (S.c0, S.c1: the room's own corners, filled by its north and south walls where the wall round the corner is one)
    const flat = (p, q) => { if (q - p < 0.01) return; sstop(w, S, p, -1, -1, q, h + 1, 0); splane2(S, p, -1.2, q, h + 1.2, -1.001); };
    for (const [u0, u1, t] of st) { if (t !== 'window') continue; const p = u0 + 0.2, q = u1 - 0.2; flat(c0, p); c0 = q; sstop(w, S, p, -1, -1, q, sy, 0); sstop(w, S, p, hy, -1, q, h + 1, 0, 'metal', { over: true }); sstop(w, S, p, sy, -0.42, q, hy, -0.1, 'glass', { mk: 'stGlass' }); splane2(S, p, -1.2, q, sy, -1.001); splane2(S, p, hy, q, h + 1.2, -1.001); }
    flat(c0, end);
    // ---- what is seen
    for (let i = 0; i < n; i++) {
      const [u0, u1, t] = st[i], pm = R.kind === 'live' ? 'stPad' : 'stPanel', wn = t === 'window';
      if (i === 0) scham(S, a, 0, -0.14, a + 0.13, T2 + 0.05, 0, 'stPlain', 0.03, GREY); scham(S, i === n - 1 ? u1 - 0.13 : u1 - 0.13, 0, -0.14, i === n - 1 ? u1 : u1 + 0.13, T2 + 0.05, 0, 'stPlain', 0.03, GREY);
      if (!wn) { if (!NICHE.has(t)) { const HL = t === 'open' ? [openAt(S, u0, u1, T1)] : t === 'locker' ? lockHoles(S, u0, u1, T1) : []; cutPlane(S, u0, 0.28, u1, 0.98, -0.1, 'stPlain', 2, (y) => mul(DD, 0.78 + 0.22 * (y - 0.28) / 0.7), HL); cutPlane(S, u0, 1.06, u1, T1, -0.1, pm, pm === 'stPad' ? 1.2 : 2.4, () => WT, HL); if (t !== 'locker') sbox(S, u0, 0.98, -0.11, u1, 1.06, -0.085, 'stPlain', AC); } else { for (const [p, q, y0, y1] of [[u0, u0 + 0.24, 0.28, T1], [u1 - 0.24, u1, 0.28, T1], [u0 + 0.24, u1 - 0.24, 0.28, t === 'galley' ? T1 : t === 'jars' || t === 'tools' ? 1.02 : 0.42], [u0 + 0.24, u1 - 0.24, T1 - 0.12, T1]]) if (t !== 'galley' || p < u0 + 0.1 || q > u1 - 0.1) splane(S, p, y0, q, y1, -0.1, 'stPlain', tile(p, y0, q, y1, 2), DD); if (t === 'galley') for (const [y0, y1] of [[0.28, 1.1], [2.2, T1]]) splane(S, u0 + 0.2, y0, u1 - 0.2, y1, -0.1, 'stPlain', tile(u0, y0, u1, y1, 2), DD); } sbox(S, u0, 0, -0.12, u1, 0.3, -0.035, 'stDark', GREY, { uv: 2, skip: { bottom: true } }); }
      if (h > 5.2 && !(wn && hy > T1)) {
        sbox(S, u0, T1, -0.12, u1, T1 + 0.36, -0.03, 'stDark', GREY, { uv: 2 }); const um = PT(S, (u0 + u1) / 2, 0, 0.5), lit = lightsOf(R).cell(um[0], um[2]), kl = hsh(u0, S.at, 61), on = R.lum > 0.7 ? (lit ? kl < 0.86 : kl < 0.1) : kl < 0.14; lampS(S, u0 + 0.13, T1 + 0.14, -0.05, u1 - 0.13, T1 + 0.21, -0.02, on ? mul(R.line || LAMP, 0.66) : [0.05, 0.055, 0.06]);
        if (!lit && R.lum > 0.7 && hsh(u0, S.at, 233) < 0.36) { const m = (u0 + u1) / 2; scham(S, m - 0.24, T1 + 0.4, -0.1, m + 0.24, T1 + 0.6, 0, 'stDark', 0.02, WHITE); lampS(S, m - 0.19, T1 + 0.44, 0, m + 0.19, T1 + 0.56, 0.012, [2.3, 1.15, 0.32]); }   // (what is meant to burn when the rest has failed)
        if (T2 > T1 + 0.5) { const m2 = T1 + 0.36; splane(S, u0, m2, u1, T2 + 0.05, -0.1, h > 9 ? 'stPanel' : pm, tile(u0, m2, u1, T2, pm === 'stPad' ? 1.2 : 2.4), tw(mul(hsh(u0, S.at, 63) < 0.3 && h > 9 ? [0.6, 0.68, 0.78] : WHITE, 0.9))); if (h > 10) { const y = m2 + (T2 - m2) * 0.78; sbox(S, u0, y, -0.11, u1, y + 0.34, -0.085, 'stPlain', AC); } if (R.kind === 'boss') hallBay(S, u0, u1, m2, T2, R); else if (h > 8 && s > 2.6 && hsh(u0, S.at, 62) < (TH[R.kind] ? 0.2 : 0.1)) mural(S, (u0 + u1) / 2, m2 + (T2 - m2) * 0.22, Math.min(2.4, (T2 - m2) * 0.5, s - 0.7), R); else if (h > 8 && hsh(u0, S.at, 62) < 0.45) { const y = m2 + (T2 - m2) * 0.35; scham(S, u0 + 0.5, y, -0.1, u1 - 0.5, y + 1.3, -0.03, 'stDark', 0.03, WHITE); } }
      } else if (!wn) splane(S, u0, T1, u1, T2 + 0.05, -0.1, pm, tile(u0, T1, u1, T2, pm === 'stPad' ? 1.2 : 2.4), WT);
      if (wn) window_(w, S, u0, u1, sy, hy, R, T1, T2, pm); else if (BAY[t]) BAY[t](S, u0, u1, T1, R, 0);
      // (water down it from the line of light, or from over it; dust in its foot; a web under the ceiling)
      if (pm !== 'stPad') { const k = hsh(u0, S.at, 234), m = (u0 + u1) / 2, f = k * 50 % 1 < 0.5, sw = Math.min(s - 0.4, 1.3 + k); if ((t === 'panel' || t === 'plain' || t === 'open') && k < 0.34 && s > 1) wdec(S, m + (k - 0.17) * 2, T1 - 2.1, sw, 2.1, k < 0.13 ? 'leak' : 'run', f); if (T2 > T1 + 1.4 && h > 5.2 && !(wn && hy > T1) && k > 0.5 && k < 0.82) wdec(S, m + (k - 0.66) * 3, Math.max(T1 + 0.4, T2 - 2.6), sw, Math.min(2.6, T2 - T1 - 0.4), k < 0.62 ? 'leak' : 'run', f); }
      if (i === 0 && a === S.a0 && hsh(a, S.at, 235) < 0.5) { const F = S.ax === 'x' ? S.n > 0 : S.n < 0; wdec(S, a + 0.62, T2 - 0.95, 1.0, 1.0, 'web', !F, -0.02); }
    }
    cove(w, S, a, b, h, R);
  }
  // (the outside of the hull, seen through another room's window)
  const splane2 = (S, u0, y0, u1, y1, d) => { const L0 = LUM; LUM = WHITE; quad('stHull', [PT(S, u0, y0, d), PT(S, u1, y0, d), PT(S, u1, y1, d), PT(S, u0, y1, d)], NR(S, 0, 0, -1), tile(u0, y0, u1, y1, 3), [0.9, 0.92, 0.95]); LUM = L0; };
  // the guardian's hall, over a man's height: by turns a great screen, the picture of a place, louvres; a line of light up between every two bays
  function hallBay(S, u0, u1, y0, y1, R) {
    const m = (u0 + u1) / 2, k = hsh(u0, S.at, 161), hw = Math.min(1.45, (u1 - u0) / 2 - 0.25); lampS(S, u0 - 0.035, y0 + 0.3, -0.004, u0 + 0.035, y1 - 1.1, 0.012, hsh(u0, S.at, 236) < 0.55 ? mul(lin(ACC.hub), 1.2) : [0.03, 0.036, 0.045]); if (hw < 0.9) return;
    const ya = y0 + 0.75; scham(S, m - hw, ya, -0.1, m + hw, ya + hw * 1.06 + 0.16, -0.02, 'stBlack', 0.04, DIM); pane(S, m - hw + 0.09, ya + 0.08, m + hw - 0.09, ya + 0.08 + (hw - 0.09) * 1.06, -0.0185, k, 1.0); sbox(S, m - hw, ya - 0.26, -0.1, m + hw, ya - 0.12, -0.04, 'stDark', GREY);
    mural(S, m, ya + hw * 1.06 + 0.9, Math.min(2.6, hw * 1.8), R, ['hub', 'gate', 'ring', 'spine', 'dock', 'power'][(hsh(u1, S.at, 162) * 6) | 0]);
    for (let i = 0; i < 7; i++) { const y = ya + hw * 1.06 + 4.1 + i * 0.24; if (y > y1 - 1.4) break; scham(S, m - hw, y, -0.1, m + hw, y + 0.13, -0.02, 'stDark', 0.02, GREY); }
  }
  // the sloped piece between wall and ceiling, a line of light along it; its boxes three steps behind its face
  function cove(w, S, a, b, h, R) {
    const q = 0.7, n = Math.SQRT1_2; for (let i = 0; i < 3; i++) sstop(w, S, a, h - q + i * q / 3, 0, b, h, (i + 1) * q / 3 - 0.02, 'metal', { over: true });
    const f = (t0, t1, mk, c, glow, off) => { const P2 = (u, t) => PT(S, u, h - q + t * q - (off || 0) * n, t * q + (off || 0) * n), m = Math.max(1, Math.round((b - a) / 3.6)); for (let i = 0; i < m; i++) { const e = a + (b - a) * i / m, g = a + (b - a) * (i + 1) / m, z = PT(S, (e + g) / 2, 0, 0.5); quad(mk, [P2(e, t0), P2(g, t0), P2(g, t1), P2(e, t1)], NR(S, 0, -n, n), tile(e, t0, g, t1, 2), glow ? c(z, hsh(e, S.at, 237)) : c, glow); } };
    f(0, 0.4, 'stPlain', mul(WHITE, 0.92)); f(0.6, 1, 'stPlain', mul(WHITE, 0.82)); f(0.4, 0.6, 'stLamp', (z, k) => (R.lum > 0.7 && (lightsOf(R).cell(z[0], z[2]) ? k < 0.88 : k < 0.08) ? mul(R.line || LAMP, 0.82) : [0.045, 0.05, 0.055]), true);
  }
  function window_(w, S, u0, u1, sy, hy, R, T1, T2, pm) {
    const a = u0 + 0.2, b = u1 - 0.2, h = R.h; sbox(S, u0, 0, -0.12, u1, 0.3, -0.035, 'stDark', GREY, { uv: 2, skip: { bottom: true } }); const TC = themeOf(R); splane(S, u0, 0.28, u1, sy, -0.1, 'stPlain', tile(u0, 0.28, u1, sy, 2), lin(TC.dado));
    if (hy > T1) splane(S, u0, hy, u1, T2 + 0.05, -0.1, 'stPanel', tile(u0, hy, u1, T2, 2.4), mul(TC.wall, 0.9)); else splane(S, u0, hy, u1, T1, -0.1, pm, tile(u0, hy, u1, T1, 2.4), TC.wall); void h;
    // (the wall's thickness round the pane, then the frame; a big one has a bar across and one up its middle)
    const c = mul(WHITE, 0.7), d1 = -1; quad('stPlain', [PT(S, a, sy, -0.05), PT(S, b, sy, -0.05), PT(S, b, sy, d1), PT(S, a, sy, d1)], [0, 1, 0], tile(a, 0, b, 1, 2), c); quad('stPlain', [PT(S, a, hy, -0.05), PT(S, b, hy, -0.05), PT(S, b, hy, d1), PT(S, a, hy, d1)], [0, -1, 0], tile(a, 0, b, 1, 2), c);
    for (const [u, k] of [[a, 1], [b, -1]]) quad('stPlain', [PT(S, u, sy, -0.05), PT(S, u, sy, d1), PT(S, u, hy, d1), PT(S, u, hy, -0.05)], NR(S, k, 0, 0), tile(0, sy, 1, hy, 2), c);
    const f = 0.12, fr = (p, y0, q, y1) => scham(S, p, y0, -0.44, q, y1, -0.02, 'stPlain', 0.035, WHITE); fr(a - 0.08, sy - 0.08, b + 0.08, sy + f); fr(a - 0.08, hy - f, b + 0.08, hy + 0.08); fr(a - 0.08, sy + f - 0.02, a + f, hy - f + 0.02); fr(b - f, sy + f - 0.02, b + 0.08, hy - f + 0.02);
    if (hy - sy > 4) { const y = sy + (hy - sy) * 0.42; sbox(S, a, y - 0.05, -0.36, b, y + 0.05, -0.12, 'stPlain', GREY); if (b - a > 3) { const m = (a + b) / 2; sbox(S, m - 0.05, sy, -0.36, m + 0.05, hy, -0.12, 'stPlain', GREY); } }
    glassQ(w, [PT(S, a, sy, -0.2), PT(S, b, sy, -0.2), PT(S, b, hy, -0.2), PT(S, a, hy, -0.2)], NR(S, 0, 0, 1));
    { const nu = Math.max(1, Math.round((b - a) / 2.4)), nv = Math.max(1, Math.round((hy - sy) / 2.6)), su = (b - a) / nu, sv = (hy - sy) / nv; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const k = hsh(a + i * 3, S.at + j, 238); if (k < 0.72) continue; wdec(S, a + (i + 0.5) * su, sy + j * sv, su, sv, 'scratch', k > 0.5, -0.19); } if (hsh(b, S.at, 243) < 0.3) wdec(S, (a + b) / 2, 0.3, 1.4, sy - 0.32, 'run', false); }
  }
  // over an opening: the wall of the higher room down to the opening's head, on the higher room's own plane
  function overRun(w, R, S, a, b, y0) {
    const h = R.h; if (h - y0 < 0.05) return; const T2 = h - 0.7, n = Math.max(1, Math.round((b - a) / 3.6)), s = (b - a) / n;
    if (T2 > y0 + 0.1) { splane(S, a, y0, b, T2 + 0.05, -0.02, 'stPanel', tile(a, y0, b, T2, 2.4), mul(WHITE, 0.94)); for (let i = 0; i <= n; i++) { const u = Math.max(a, Math.min(b - 0.2, a + i * s - 0.1)); if (T2 - y0 > 1.6) scham(S, u, y0, -0.1, u + 0.2, T2 + 0.05, 0, 'stPlain', 0.03, GREY); } cove(w, S, a, b, h, R); } else { splane(S, a, y0, b, h, -0.005, 'stPlain', tile(a, y0, b, h, 2), WHITE); }
  }

  // where two rooms meet: the frame of a bulkhead a metre deep, on the lower room's side; a sign on both of its faces
  function portal(w, P, q) {
    const S = { ax: q.ax, at: q.at, n: q.dir, a0: q.u0, a1: q.u1 }, R = q.small, A = q.big, y = q.top, L0 = LUM, l = (R.lum + A.lum) / 2; LUM = [l, l, l];
    sstop(w, S, q.u0, y, 0, q.u1, A.h + 1, 1, 'metal', { over: true }); for (const [a, b] of [[q.u0, q.u0 + 0.35], [q.u1 - 0.35, q.u1]]) sstop(w, S, a, 0, 0, b, y, 1);
    scham(S, q.u0, y, -0.02, q.u1, R.h, 1, 'stPlain', 0.05, WHITE); for (const [a, b] of [[q.u0, q.u0 + 0.35], [q.u1 - 0.35, q.u1]]) scham(S, a, 0, -0.02, b, y + 0.02, 1, 'stPlain', 0.05, WHITE);
    // (the seal: a dark band down the middle of it with a thread of light)
    for (const [a, b, k] of [[q.u0 + 0.35, q.u0 + 0.38, 1], [q.u1 - 0.38, q.u1 - 0.35, -1]]) { sbox(S, a, 0, 0.36, b, y, 0.64, 'stBlack', DIM); const u = k > 0 ? b : a; lampS(S, u - 0.004, 0.2, 0.48, u + 0.004, y - 0.2, 0.52, mul(lin(ACC.hub), l > 0.7 ? 2 : 1)); } sbox(S, q.u0 + 0.35, y - 0.03, 0.36, q.u1 - 0.35, y, 0.64, 'stBlack', DIM);
    sbox(S, q.u0 + 0.35, -0.02, 0.4, q.u1 - 0.35, 0.006, 0.6, 'stSteel', GREY, { uv: 1 });
    const far = (r, from) => { if (!r.tube) return r; const e = P.doors.filter((z) => (z.lo === r || z.hi === r) && z !== q).map((z) => (z.lo === r ? z.hi : z.lo)); return e.find((z) => z !== from) || r; };
    const m = (q.u0 + q.u1) / 2, sg = (r, d, y0, k) => { const i = SIGN[r.kind]; if (i === undefined) return; const f = { ax: S.ax, at: S.at + S.n * d, n: d > 0.5 ? S.n : -S.n }; scham(f, m - k - 0.04, y0 - 0.04, 0, m + k + 0.04, y0 + k + 0.04, 0.05, 'stBlack', 0.015, DIM); splane(f, m - k, y0, m + k, y0 + k, 0.052, 'stSign', cellUV(i), mul(WHITE, 1.35), true); };
    if (A.h > y + 1.7) sg(far(R, A), -0.02, y + 0.3, 1.1); else sg(far(R, A), -0.02, y + 0.13, 0.52); sg(A, 1, y + 0.13, 0.52); LUM = L0;
  }

  // ---- the floor and the ceiling
  const slabOf = (P, R) => { const e = [1, 1, 1, 1]; if (P) for (const q of P.doors) { if (q.small !== R || q.lo.h === q.hi.h) continue; e[q.ax === 'x' ? (q.hi === R ? 1 : 3) : q.hi === R ? 0 : 2] = 0; } return [R.x0 - e[0], R.z0 - e[1], R.x1 + e[2], R.z1 + e[3]]; };
  const flq = (mk, x0, z0, x1, z1, y, s, t) => quad(mk, [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0], [[x0 / s, -z1 / s], [x1 / s, -z1 / s], [x1 / s, -z0 / s], [x0 / s, -z0 / s]], t);
  const clq = (mk, x0, z0, x1, z1, y, s, t, glow) => quad(mk, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, -1, 0], [[x0 / s, z0 / s], [x1 / s, z0 / s], [x1 / s, z1 / s], [x0 / s, z1 / s]], t, glow);
  // a rectangle in squares of no more than m: the lines it must have each way, then fn(x0, z0, x1, z1) for each
  function gridOf(X, Z, m, fn) { const full = (L) => { L = L.slice().sort((a, b) => a - b); const o = []; for (let i = 0; i < L.length; i++) { if (i && L[i] - o[o.length - 1] < 0.002) continue; if (i) { const a = o[o.length - 1], n = Math.ceil((L[i] - a) / m - 0.001); for (let j = 1; j < n; j++) o.push(a + (L[i] - a) * j / n); } o.push(L[i]); } return o; }, A = full(X), C = full(Z); for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < C.length - 1; j++) fn(A[i], C[j], A[i + 1], C[j + 1]); }
  function floorOf(w, P, R, hole) {
    const { x0, z0, x1, z1 } = R; stop(w, x0 - 1, -1, z0 - 1, x1 + 1, 0, z1 + 1, 'metal', { mk: 'stDeck' });
    const mk = R.kind === 'power' ? 'stGrate' : 'stDeck', s = R.kind === 'power' ? 1 : 2, base = R.tube ? WHITE : themeOf(R).floor, dk = mul(base, 0.62), b = 0.7;
    // (a darker hand's width along the walls, where the light does not reach; in squares, each corner as light as it is there)
    const inx = (v, a, e) => v < a + 0.01 || v > e - 0.01;
    gridOf([x0, x0 + b, x1 - b, x1].concat(hole ? [hole[0], hole[2]] : []), [z0, z0 + b, z1 - b, z1].concat(hole ? [hole[1], hole[3]] : []), 4, (a, c, d, e) => { if (hole && a > hole[0] - 0.01 && d < hole[2] + 0.01 && c > hole[1] - 0.01 && e < hole[3] + 0.01) return; const t = (x, z) => (inx(x, x0, x1) || inx(z, z0, z1) ? dk : base); flq(mk, a, c, d, e, 0, s, [t(a, e), t(d, e), t(d, c), t(a, c)]); });
    if (!R.tube) ringLine(x0 + 0.95, z0 + 0.95, x1 - 0.95, z1 - 0.95, 0.12, lin(themeOf(R).accent));
    clq('stHull', x0 - 1, z0 - 1, x1 + 1, z1 + 1, -1.2, 3, mul(WHITE, 0.6));
    // (down a tube: a strip of grating between two threads of light)
    if (R.tube) { const lz = R.along !== 'x', c = lz ? (x0 + x1) / 2 : (z0 + z1) / 2, hw = 0.9, a = lz ? z0 : x0, e = lz ? z1 : x1, on = R.lum > 0.7; if (lz) { flq('stGrate', c - hw, a, c + hw, e, 0.004, 1, WHITE); } else flq('stGrate', a, c - hw, e, c + hw, 0.004, 1, WHITE); for (const s1 of [-1, 1]) { const p = c + s1 * (hw + 0.05), k = on ? mul(lin(ACC.hub), 1.5) : [0.5, 0.06, 0.03]; if (lz) lamp(p - 0.02, 0, a + 1, p + 0.02, 0.006, e - 1, k); else lamp(a + 1, 0, p - 0.02, e - 1, 0.006, p + 0.02, k); } }
  }
  // boards gone from a ceiling (one or two of a tile's, by their joints), clear of its beams and its lamps: over them the void with its duct and its cable, a board
  // that hangs by an edge, loose ends. What came down lies under it, if there is room (w._stDrop: litter). Gives the holes [x0, z0, x1, z1]
  function gone(w, R, n, s, lx, tall) {
    const { x0, z0, x1, z1, h } = R, X = lx ? z1 - z0 : x1 - x0, out = [], rows = Math.max(1, Math.round((X - 2) / (tall ? 8 : 5))), drop = w._stDrop || (w._stDrop = []), hu = Math.min(s * 0.5 - 0.35, 1.3);
    for (let i = Math.ceil((x0 + 1.5) / 1.2); (i + 1) * 1.2 < x1 - 1.5; i++) for (let j = Math.ceil((z0 + 1.5) / 1.2); (j + 1) * 1.2 < z1 - 1.5; j++) {
      const a = i * 1.2, b = j * 1.2, k = hsh(a, b, 251); if (k > (R.tube ? 0.05 : R.kind === 'boss' ? 0.007 : 0.022) || out.length > 8) { if (k > 0.985) { hdec(a + 0.6, h - 0.004, b + 0.6, 2.0 + 60 * (k - 0.985), 'ring', k * 900, -1); drop.push([a + 0.6, b + 0.6, 1, k * 900 % 1]); } continue; }
      const c = a + 1.2, d = b + ((k * 1000) % 1 < 0.45 ? 0.6 : 1.2), u0 = (lx ? a - x0 : b - z0), u1 = (lx ? c - x0 : d - z0), v0 = (lx ? b - z0 : a - x0), v1 = (lx ? d - z0 : c - x0); let ok = true;
      for (let q = 1; q < n && ok; q++) if (u1 > q * s - 0.3 && u0 < q * s + 0.3) ok = false; for (let q = 0; q < n && ok; q++) for (let r = 0; r < rows && ok; r++) { const u = (q + 0.5) * s, v = X * (r + 0.5) / rows, e = tall ? 0.15 : hu + 0.1, f = tall ? 0.15 : 0.42; if (u1 > u - e && u0 < u + e && v1 > v - f && v0 < v + f) ok = false; } if (!ok || out.some((q) => a < q[2] + 1.3 && c > q[0] - 1.3 && b < q[3] + 1.3 && d > q[1] - 1.3)) continue;
      out.push([a, b, c, d]); const H1 = h + 0.42, kk = (k * 4321) % 1, mx = (a + c) / 2, mz = (b + d) / 2, dk = mul(DIM, 0.5);
      for (const [p, q, nn] of [[[a, b], [c, b], [0, 0, 1]], [[a, d], [c, d], [0, 0, -1]], [[a, b], [a, d], [1, 0, 0]], [[c, b], [c, d], [-1, 0, 0]]]) quad('stDark', [[p[0], h, p[1]], [q[0], h, q[1]], [q[0], H1, q[1]], [p[0], H1, p[1]]], nn, tile(0, 0, 1.2, 0.42, 2), [GREY, GREY, dk, dk]); clq('stDark', a, b, c, d, H1, 2, dk);
      for (const [p, q, r, t] of [[a, b, c, b + 0.03], [a, d - 0.03, c, d], [a, b, a + 0.03, d], [c - 0.03, b, c, d]]) box('stSteel', p, h - 0.006, q, r, h + 0.03, t, GREY);
      rod('stFoil', [a, h + 0.26, mz + 0.1 * (kk - 0.5)], [c, h + 0.26, mz + 0.1 * (kk - 0.5)], 0.11, mul(WHITE, 0.6), 9); rod('stPlain', [a + 0.3 + 0.5 * kk, h + 0.12, b], [a + 0.3 + 0.5 * kk, h + 0.12, d], 0.035, GREY, 7);
      const m = 2 + ((kk * 3) | 0); for (let q = 0; q < m; q++) { const v = hsh(a + q, b, 252); strand([a + 0.15 + 0.9 * v, h + 0.3, b + (d - b) * (0.2 + 0.6 * hsh(b + q, a, 253))], 0.6 + 0.9 * v, 0.011, v); }
      if (kk < 0.6) { const S = { ax: 'x', at: kk < 0.3 ? b + 0.02 : d - 0.02, n: kk < 0.3 ? 1 : -1 }; slab(S, a + 0.03, c - 0.03, h - 0.56, 0.16 + 0.2 * kk, h + 0.01, 0.01, 0.02, 'stCeil', mul(WHITE, 0.8), 2.4, 0.02); } else hdec(mx, h - 0.005, mz + (d - b) * 0.5 + 0.35, 1.3, 'ring', kk * 9, -1);
      drop.push([mx, mz, 0, kk]);
    }
    return out;
  }
  function ceilOf(w, P, R) {
    const { x0, z0, x1, z1, h } = R, [a, b, c, d] = slabOf(P, R), q = stop(w, a, h, b, c, h + 1.2, d, 'metal', { mk: 'stCeil' }); q.vault = true; const at = stop(w, a, h + 2.04, b, c, h + 3.2, d); at.vault = true;
    const glass = R.kind === 'green', tall = h > 9, W = x1 - x0, D = z1 - z0, alongX = W >= D, L = alongX ? W : D, X = alongX ? D : W, n = Math.max(1, Math.round(L / (tall ? 5 : 3.6))), s = L / n, PU = (u, y, v) => (alongX ? [x0 + u, y, z0 + v] : [x0 + v, y, z0 + u]);
    const bx = (mk, u0, y0, v0, u1, y1, v1, t, o) => { const p = PU(u0, y0, v0), e = PU(u1, y1, v1); box(mk, p[0], y0, p[2], e[0], y1, e[2], t, o); }, ch = (mk, u0, y0, v0, u1, y1, v1, k, t) => { const p = PU(u0, y0, v0), e = PU(u1, y1, v1); cham(mk, p[0], y0, p[2], e[0], y1, e[2], k, t); };
    const st = (u0, y0, v0, u1, y1, v1) => { const p = PU(u0, y0, v0), e = PU(u1, y1, v1); stop(w, p[0], y0, p[2], e[0], y1, e[2], 'metal', { over: true }); };
    if (!glass) { const HC = gone(w, R, n, s, alongX, tall); gridOf([x0, x1].concat(...HC.map((q) => [q[0], q[2]])), [z0, z1].concat(...HC.map((q) => [q[1], q[3]])), 4, (a1, b1, c1, d1) => { if (!HC.some((q) => a1 > q[0] - 0.01 && c1 < q[2] + 0.01 && b1 > q[1] - 0.01 && d1 < q[3] + 0.01)) clq('stCeil', a1, b1, c1, d1, h, 2.4, tall ? mul(WHITE, 0.6) : mul(WHITE, 0.85)); }); { const L0 = LUM; LUM = WHITE; flq('stHull', a, b, c, d, h + 1.2, 3, mul(WHITE, 0.95)); LUM = L0; } }
    const bd = tall ? 0.7 : 0.26, bw = tall ? 0.22 : 0.16, lights = [];
    for (let i = 1; i < n; i++) { const u = i * s; st(u - bw, h - bd, 0.5, u + bw, h, X - 0.5); if (tall) { ch('stPlain', u - bw, h - 0.16, 0.2, u + bw, h, X - 0.2, 0.02, GREY); ch('stPlain', u - bw, h - bd, 0.5, u + bw, h - bd + 0.14, X - 0.5, 0.02, GREY); const m = Math.round(X / 1.6); for (let j = 0; j < m; j++) { const v0 = 0.5 + (X - 1) * j / m, v1 = 0.5 + (X - 1) * (j + 1) / m; rod('stSteel', PU(u, j % 2 ? h - 0.1 : h - bd + 0.1, v0), PU(u, j % 2 ? h - bd + 0.1 : h - 0.1, v1), 0.045, GREY, 6); } } else ch('stPlain', u - bw, h - bd, 0.3, u + bw, h, X - 0.3, 0.03, mul(WHITE, 0.8)); }
    if (glass) { // (a roof of panes: bars across, and the sky)
      const m = Math.max(2, Math.round(X / 2.6)); for (let j = 0; j <= m; j++) { const v = X * j / m; ch('stPlain', 0, h - 0.12, v - 0.07, L, h + 0.1, v + 0.07, 0.02, WHITE); } for (let i = 0; i <= n * 2; i++) { const u = L * i / (n * 2); ch('stPlain', u - 0.06, h - 0.08, 0, u + 0.06, h + 0.1, X, 0.02, WHITE); }
      glassQ(w, [[x0, h + 0.02, z0], [x1, h + 0.02, z0], [x1, h + 0.02, z1], [x0, h + 0.02, z1]], [0, -1, 0]); for (const [p, q1, r, t] of [[a, b, c, z0], [a, z1, c, d], [a, b, x0, d], [x1, b, c, d]]) flq('stHull', p, q1, r, t, h + 1.2, 3, WHITE);
      for (const [p, e, nn] of [[[x0, z0], [x1, z0], [0, 0, 1]], [[x0, z1], [x1, z1], [0, 0, -1]], [[x0, z0], [x0, z1], [1, 0, 0]], [[x1, z0], [x1, z1], [-1, 0, 0]]]) quad('stPlain', [[p[0], h, p[1]], [e[0], h, e[1]], [e[0], h + 1.2, e[1]], [p[0], h + 1.2, p[1]]], nn, tile(0, 0, 4, 1, 2), GREY);
    }
    // ---- the lamps: let into the boards between the beams, hung from the trusses of a high room; most of them dead in a dark one
    const rows = Math.max(1, Math.round((X - 2) / (tall ? 8 : 5)));
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
      const u = (i + 0.5) * s, v = X * (j + 0.5) / rows, p = PU(u, h, v), k = hsh(p[0], p[2], 71), lit = lightsOf(R).cell(p[0], p[2]), on = R.lum > 0.7 ? (lit ? k < 0.86 : k < 0.1) : k < 0.3;
      if (tall) { const y = h - (glass ? 1.4 : 1.25), g = PU(u, y, v); if ((i + j) % 2 && !glass) continue; rod('stSteel', [g[0], y + 0.2, g[2]], [g[0], h, g[2]], 0.03, GREY, 6); if (glass) { bx('stPlain', u - s * 0.36, y, v - 0.14, u + s * 0.36, y + 0.12, v + 0.14, WHITE); bx('stLamp', u - s * 0.34, y - 0.02, v - 0.09, u + s * 0.34, y, v + 0.09, on ? [2.1, 1.4, 2.2] : [0.05, 0.05, 0.05], { glow: true }); } else { cyl('stPlain', g[0], y, g[2], 0.5, y + 0.22, GREY, 20, false, 0.32); cyl('stLamp', g[0], y - 0.012, g[2], 0.44, y + 0.01, on ? mul(LAMP, 1.05) : [0.05, 0.055, 0.06], 20, true); } if (on) lights.push([g[0], y - 0.6, g[2], 1]); continue; }
      const hu = Math.min(s * 0.5 - 0.35, 1.3), hv = 0.3; bx('stPlain', u - hu - 0.07, h - 0.05, v - hv - 0.07, u + hu + 0.07, h, v + hv + 0.07, WHITE, { skip: { top: true } }); { const f = PU(u - hu, 0, v - hv), g = PU(u + hu, 0, v + hv); clq('stLamp', Math.min(f[0], g[0]), Math.min(f[2], g[2]), Math.max(f[0], g[0]), Math.max(f[2], g[2]), h - 0.053, 1, on ? mul(R.line || LAMP, 0.8) : [0.06, 0.066, 0.075], true); } if (!on && k > 0.9) hdec(p[0], h - 0.056, p[2], 1.5, 'soot', k * 90, -1); if (on) lights.push([p[0], h - 0.9, p[2], 0]);
    }
    if (!tall && X > 5) for (const v of [1.15, X - 1.15]) { const r = 0.16; pipe('stPlain', [PU(0.2, h - 0.5, v), PU(L - 0.2, h - 0.5, v)], r, mul(WHITE, 0.8)); rod('stFoil', PU(0.2, h - 0.42, v + (v < X / 2 ? 0.3 : -0.3)), PU(L - 0.2, h - 0.42, v + (v < X / 2 ? 0.3 : -0.3)), 0.07, WHITE, 8); for (let i = 1; i < n; i++) bx('stDark', i * s - 0.04, h - 0.7, v - 0.22, i * s + 0.04, h - 0.26, v + 0.22, GREY); }
    // (the light itself: one for every so many metres, whatever hangs there)
    const C = R.col || '#e6f1ff'; if (R.lum > 0.7) { const g = tall ? 11 : 8, nu = Math.max(1, Math.round(L / g)), nv = Math.max(1, Math.round(X / g)); const Q = lightsOf(R); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const p = PU(L * (i + 0.5) / nu, 0, X * (j + 0.5) / nv), lit = Q.on[i * nv + j]; w.addLight(p[0], Math.min(h - 1.2, 7), p[2], { flame: 0, emit: false, steady: true, intensity: (tall ? 7 : 3.6) * (lit ? 0.96 : 0.3), range: tall ? 19 : 12, color: lit ? C : '#ffcf9a', prio: 0.7 }); } }
    else for (const [x, y, z] of lights.slice(0, 3)) w.addLight(x, Math.min(y, 5), z, { flame: 0, emit: false, steady: true, intensity: 3.4, range: 10, color: C, prio: 0.8 });
  }
  // a whole room of a plan
  function room(w, P, R, o) {
    { const T = TH[R.kind]; if (T && !R.line) { R.line = T.line; R.col = T.col; } }
    o = o || {}; const l = R.lum; LUM = R.kind === 'live' ? [l * 1.02, l * 0.98, l * 0.9] : [l, l, l]; R_ON = true;
    floorOf(w, P, R, o.hole); if (!o.noCeil) ceilOf(w, P, R);
    for (const s of ST.sides) {
      const S = sideOf(R, s), op = ST.opens(P, R, s).concat((o.gaps && o.gaps[s]) || []).sort((a, b) => a[0] - b[0]), win = (u0, u1) => ST.clear(P, S, u0, u1, 1.2, 4.6); let u = S.a0;
      if (S.ax === 'x') { const at = S.at, shut = (t) => !ST.opens(P, R, t).some((z) => z[0] - 0.01 < at && z[1] + 0.01 > at); S.c0 = shut('W'); S.c1 = shut('E'); }
      for (const [a, b, top, q] of op) { if (a > u) wallRun(w, R, S, u, a, win); u = Math.max(u, b); if (q ? q.big === R : top !== undefined) overRun(w, R, S, a, b, top); if (!q && top !== undefined && top < R.h) { sstop(w, S, a, top, -1, b, R.h + 1, 0, 'metal', { over: true }); splane2(S, a, top, b, R.h + 1.2, -1.001); } }
      if (u < S.a1) wallRun(w, R, S, u, S.a1, win);
    }
    LUM = [1, 1, 1];
  }
  // ================================================================ each kind of room its own colours and its own walls
  // dado: the wall's foot; accent: the line over it and on the floor; wall: the panels; floor: the deck; line: the light along the ceiling; col: the lamps
  const TH = {
    lab: { dado: '#6fb6c8', accent: '#1694bc', wall: [0.96, 1.02, 1.05], floor: [1.5, 1.6, 1.66], line: [0.7, 2.3, 2.9], col: '#dcf2ff' },
    green: { dado: '#4f8f56', accent: '#2c7a3c', wall: [0.86, 0.98, 0.84], floor: [0.8, 1.25, 0.72], line: [2.5, 0.95, 2.4], col: '#f2d6ff' },
    hangar: { dado: '#39424d', accent: '#ee8a1c', wall: [0.84, 0.86, 0.9], floor: [0.84, 0.82, 0.8], line: [2.9, 1.65, 0.5], col: '#ffeed6' },
    live: { dado: '#a4683c', accent: '#e6b450', wall: [1.02, 0.95, 0.84], floor: [1.5, 1.0, 0.64], line: [2.7, 1.9, 0.95], col: '#ffe0b4' },
    store: { dado: '#3c5c86', accent: '#d8b02c', wall: [0.72, 0.8, 0.94], floor: [0.72, 0.78, 0.9], line: [0.8, 1.4, 2.7], col: '#cfe0ff' },
    power: { dado: '#5a2a1e', accent: '#ea4a22', wall: [0.62, 0.56, 0.55], floor: WHITE, line: [2.9, 0.75, 0.2], col: '#ffd2b0' },
    way: { dado: '#5c7596', accent: '#2f6fc0', wall: WHITE, floor: [1.2, 1.22, 1.26] },
  };
  const themeOf = (R) => TH[R.kind] || TH.way;
  // a niche let into the wall, a0 .. a1 by y0 .. y1, D deep: its back and its four sides
  function niche(S, a0, a1, y0, y1, D, mk, t) {
    splane(S, a0, y0, a1, y1, -D, mk, tile(a0, y0, a1, y1, 2), t);
    for (const [u, k] of [[a0, 1], [a1, -1]]) quad('stPlain', [PT(S, u, y0, -0.02), PT(S, u, y0, -D), PT(S, u, y1, -D), PT(S, u, y1, -0.02)], NR(S, k, 0, 0), tile(0, y0, D, y1, 2), GREY);
    for (const [y, k] of [[y0, 1], [y1, -1]]) quad('stPlain', [PT(S, a0, y, -0.02), PT(S, a1, y, -0.02), PT(S, a1, y, -D), PT(S, a0, y, -D)], [0, k, 0], tile(a0, 0, a1, D, 2), GREY);
    for (const [p, q, c, d] of [[a0 - 0.07, a1 + 0.07, y0 - 0.07, y0], [a0 - 0.07, a1 + 0.07, y1, y1 + 0.07], [a0 - 0.07, a0, y0, y1], [a1, a1 + 0.07, y0, y1]]) sbox(S, p, c, -0.12, q, d, -0.01, 'stPlain', GREY);
  }
  const NICHE = new Set(['grow', 'algae', 'jars', 'books', 'galley', 'tools', 'coil', 'bins']);
  Object.assign(BAY, {
    // trays of green one over another, a violet lamp under each
    grow(S, u0, u1, T1) {
      const a = u0 + 0.24, b = u1 - 0.24, y0 = 0.42, y1 = T1 - 0.12, n = 4, s = (y1 - y0) / n; niche(S, a, b, y0, y1, 0.42, 'stPlain', [0.5, 0.42, 0.56]);
      for (let i = 0; i < n; i++) { const y = y0 + i * s, kind = (hsh(u0, S.at + i, 141) * 4) | 0; sbox(S, a, y, -0.4, b, y + 0.13, -0.06, 'stPlain', WHITE); sbox(S, a + 0.03, y + 0.1, -0.38, b - 0.03, y + 0.135, -0.08, 'stSoil', WHITE, { uv: 1 }); lampS(S, a + 0.05, y + s - 0.05, -0.27, b - 0.05, y + s - 0.015, -0.19, hsh(u0 + i, S.at, 261) < 0.42 ? [2.1, 0.75, 2.2] : [0.06, 0.05, 0.06]);
        const m = Math.round((b - a) / 0.3); for (let j = 0; j < m; j++) { const p = PT(S, a + (j + 0.5) * (b - a) / m, y + 0.13, -0.22); plant(p[0], p[1], p[2], kind, hsh(p[0] + p[2], y, 142), 0.66); } }
    },
    // standing glasses of green water, lit from inside
    algae(S, u0, u1, T1) {
      const a = u0 + 0.24, b = u1 - 0.24, y0 = 0.42, y1 = T1 - 0.12; niche(S, a, b, y0, y1, 0.42, 'stDark', DIM); const n = Math.max(3, Math.round((b - a) / 0.46));
      for (let i = 0; i < n; i++) { const p = PT(S, a + (i + 0.5) * (b - a) / n, 0, -0.22), k = hsh(p[0], p[2], 143), f = y0 + 0.3 + (y1 - y0 - 0.6) * (0.78 + 0.2 * k); cyl('stDark', p[0], y0, p[2], 0.17, y0 + 0.28, WHITE, 14); cyl('stLamp', p[0], y0 + 0.28, p[2], 0.14, f - (k > 0.4 ? 0.5 * k : 0), k < 0.4 ? [0.14 + k * 0.1, 0.72, 0.2] : [0.035, 0.05, 0.022], 14, true); cyl('stLamp', p[0], f - (k > 0.4 ? 0.5 * k : 0), p[2], 0.14, y1 - 0.28, k < 0.4 ? [0.1, 0.24, 0.16] : [0.05, 0.055, 0.045], 14, true); cyl('stDark', p[0], y1 - 0.28, p[2], 0.17, y1, WHITE, 14); }
      for (const y of [y0 + 0.14, y1 - 0.14]) rod('stSteel', PT(S, a, y, -0.05), PT(S, b, y, -0.05), 0.03);
    },
    // what has been put in glass, shelf over shelf
    jars(S, u0, u1, T1) {
      const a = u0 + 0.24, b = u1 - 0.24, y0 = 1.02, y1 = T1 - 0.12, n = 4, s = (y1 - y0) / n; niche(S, a, b, y0, y1, 0.42, 'stPlain', [0.55, 0.72, 0.78]); scham(S, a, 0.34, -0.1, b, 0.92, -0.02, 'stPlain', 0.03, WHITE);
      for (let i = 0; i < n; i++) { const y = y0 + i * s; sbox(S, a, y, -0.4, b, y + 0.04, -0.05, 'stSteel', WHITE); lampS(S, a + 0.05, y + s - 0.03, -0.38, b - 0.05, y + s - 0.01, -0.34, hsh(u0 + i, S.at, 262) < 0.45 ? [0.75, 1.65, 2.0] : [0.05, 0.06, 0.065]); let u = a + 0.2;
        while (u < b - 0.12) { const k = hsh(u, y + S.at, 144), r = 0.08 + k * 0.05, H1 = Math.min(s - 0.14, 0.3 + k * 0.28), p = PT(S, u, 0, -0.22), c = lin(k < 0.3 ? '#2fd8b0' : k < 0.55 ? '#48a8ff' : k < 0.8 ? '#9a78ff' : '#ffb040'); { const g = (k * 91) % 1; if (g > 0.25) cyl('stLamp', p[0], y + 0.05, p[2], r, y + 0.04 + H1 * (0.16 + 0.5 * k * g), g > 0.7 ? mul(c, 0.5) : mul([0.5 * c[0] + 0.1, 0.4 * c[1] + 0.07, 0.3 * c[2] + 0.03], 0.28), 12, true); } cyl('stGlassy', p[0], y + 0.04, p[2], r * 1.08, y + 0.04 + H1, WHITE, 12); cyl('stPlain', p[0], y + 0.04 + H1, p[2], r * 1.1, y + 0.09 + H1, WHITE, 12); u += r * 2 + 0.14; } }
    },
    // the crew's own shelves: books, cups, a plant
    books(S, u0, u1, T1) {
      const a = u0 + 0.24, b = u1 - 0.24, y0 = 0.42, y1 = T1 - 0.12, n = 5, s = (y1 - y0) / n; niche(S, a, b, y0, y1, 0.4, 'stPlain', lin('#8a5a36')); const C = ['#b04a3a', '#3f6f94', '#d8a848', '#4f8a62', '#e6dcc8', '#7a5a8a'];
      for (let i = 0; i < n; i++) { const y = y0 + i * s; sbox(S, a, y, -0.38, b, y + 0.05, -0.04, 'stPlain', lin('#a4704a')); lampS(S, a + 0.05, y + s - 0.03, -0.38, b - 0.05, y + s - 0.012, -0.35, hsh(u0 + i, S.at, 263) < 0.4 ? [1.9, 1.25, 0.6] : [0.06, 0.05, 0.04]); let u = a + 0.05;
        while (u < b - 0.3) { const k = hsh(u, y + S.at, 145); if (k < 0.14) { const p = PT(S, u + 0.14, y + 0.05, -0.2); cyl('stPlain', p[0], p[1], p[2], 0.08, p[1] + 0.14, lin('#c86a42'), 12); plant(p[0], p[1] + 0.13, p[2], 0, k * 7, 0.55); u += 0.34; } else if (k < 0.24) { const p = PT(S, u + 0.08, y + 0.05, -0.16); cyl('stPlain', p[0], p[1], p[2], 0.05, p[1] + 0.11, lin(C[(k * 50 | 0) % 6]), 10); u += 0.2; } else if (k > 0.86) { u += 0.12 + 0.2 * hsh(u, y, 264); } else if (k > 0.8) { for (let q = 0; q < 3; q++) sbox(S, u + 0.01 * q, y + 0.05 + q * 0.05, -0.34 + 0.01 * q, u + 0.3 - 0.02 * q, y + 0.096 + q * 0.05, -0.1, 'stPlain', lin(C[((k * 97 | 0) + q) % 6])); u += 0.34; } else { const t = 0.045 + k * 0.05, hh = Math.min(s - 0.12, 0.26 + 0.2 * hsh(u * 3, y, 146)); sbox(S, u, y + 0.05, -0.34, u + t, y + 0.05 + hh, -0.1, 'stPlain', lin(C[(k * 97 | 0) % 6])); u += t + 0.006; } } }
    },
    // where they cook: a counter in the wall, cupboards under and over it
    galley(S, u0, u1, T1) {
      const a = u0 + 0.2, b = u1 - 0.2, n = Math.max(2, Math.round((b - a) / 0.8)), s = (b - a) / n; for (let i = 0; i < n; i++) { const p = a + i * s + 0.02, q = a + (i + 1) * s - 0.02; scham(S, p, 0.34, -0.1, q, 1.0, -0.02, 'stPlain', 0.03, lin('#c98a5a')); scham(S, p, 2.3, -0.1, q, T1 - 0.1, -0.02, 'stPlain', 0.03, WHITE); for (const y of [0.88, 2.4]) sbox(S, (p + q) / 2 - 0.12, y, -0.02, (p + q) / 2 + 0.12, y + 0.03, 0, 'stSteel', WHITE); }
      niche(S, a, b, 1.1, 2.2, 0.42, 'stPlain', lin('#e6c89a')); lampS(S, a + 0.05, 2.16, -0.34, b - 0.05, 2.19, -0.26, [2.5, 1.7, 0.9]); { const p = PT(S, a + 0.35, 1.1, -0.22); cyl('stSteel', p[0], 1.1, p[2], 0.11, 1.36, WHITE, 16); rod('stBlack', [p[0], 1.36, p[2]], [p[0], 1.42, p[2]], 0.03, DIM); } for (let i = 0; i < 4; i++) { const p = PT(S, a + 0.75 + i * 0.17, 1.1, -0.2); cyl('stPlain', p[0], 1.1, p[2], 0.05, 1.21, lin(['#b04a3a', '#3f6f94', '#d8a848', '#e6dcc8'][i]), 12); } if (b - a > 2.2) { scham(S, b - 0.95, 1.1, -0.4, b - 0.15, 1.6, -0.08, 'stDark', 0.03, WHITE); sbox(S, b - 0.88, 1.17, -0.08, b - 0.4, 1.53, -0.074, 'stBlack', [0.5, 0.2, 0.06]); }
    },
    // tools on their board, a hose on its reel
    tools(S, u0, u1, T1) {
      const a = u0 + 0.24, b = u1 - 0.24, y0 = 1.02, y1 = T1 - 0.12; niche(S, a, b, y0, y1, 0.3, 'stPlain', lin('#d8761c')); scham(S, a, 0.34, -0.1, b, 0.92, -0.02, 'stDark', 0.03, WHITE); for (const y of [0.5, 0.7]) sbox(S, a + 0.2, y, -0.02, b - 0.2, y + 0.03, 0, 'stSteel', WHITE); lampS(S, a + 0.05, y1 - 0.05, -0.1, b - 0.05, y1 - 0.02, -0.05, [2.4, 1.9, 1.2]);
      const R1 = (p, q, r, c, mk) => rod(mk || 'stSteel', PT(S, p[0], p[1], -0.2), PT(S, q[0], q[1], -0.2), r, c || WHITE, 8); { const m = b - 0.62, y = y0 + 0.75, c = PT(S, m, y, -0.3), e = PT(S, m, y, -0.08); rod('stBlack', c, e, 0.48, DIM, 24); const e2 = PT(S, m, y, -0.05); rod('stPlain', e, e2, 0.3, lin('#c23b2e'), 20); rod('stSteel', e2, PT(S, m, y, -0.03), 0.07); }
      const end = b - 1.3; for (let u = a + 0.2, i = 0; u < end; u += 0.28, i++) { const k = hsh(u, S.at, 147), L = 0.5 + k * 0.5, t = y1 - 0.3; if (hsh(u, S.at, 265) < 0.3) { R1([u - 0.02, t], [u + 0.02, t], 0.02); continue; } R1([u, t], [u, t - L], 0.022, k < 0.4 ? lin('#c23b2e') : WHITE, k < 0.4 ? 'stPlain' : 'stSteel'); if (k < 0.3) R1([u - 0.11, t], [u + 0.11, t], 0.05, GREY); else if (k < 0.65) { for (const q of [0, L]) for (const z of [-1, 1]) R1([u, t - q], [u + z * 0.05, t - q + (q ? -0.08 : 0.08)], 0.02); } else R1([u, t - L], [u, t - L - 0.16], 0.05, lin('#2c3238'), 'stPlain'); if (i % 2) sbox(S, u - 0.13, y0 + 0.02, -0.28, u + 0.13, y0 + 0.24, -0.08, 'stPlain', lin(k < 0.5 ? '#3f6f94' : '#c23b2e')); }
    },
    // windings round their cores, red hot between the plates
    coil(S, u0, u1, T1) {
      const a = u0 + 0.24, b = u1 - 0.24, y0 = 0.42, y1 = T1 - 0.12; niche(S, a, b, y0, y1, 0.46, 'stDark', DIM); const n = Math.max(2, Math.round((b - a) / 0.9));
      for (let i = 0; i < n; i++) { const p = PT(S, a + (i + 0.5) * (b - a) / n, 0, -0.25), r = 0.2; cyl('stLamp', p[0], y0, p[2], r * 0.72, y1, [2.2, 0.5, 0.1], 14, true); for (let y = y0; y < y1 - 0.1; y += 0.3) cyl('stDark', p[0], y, p[2], r, Math.min(y1, y + 0.21), WHITE, 16); }
    },
    // drawers of spare parts, a colour for each sort
    bins(S, u0, u1, T1) {
      const a = u0 + 0.24, b = u1 - 0.24, y0 = 0.42, y1 = T1 - 0.12, n = Math.max(3, Math.round((b - a) / 0.6)), m = 7, s = (b - a) / n, t = (y1 - y0) / m; niche(S, a, b, y0, y1, 0.3, 'stDark', DIM); const C = ['#c98232', '#3f6f94', '#8f9aa6', '#b8a03a'];
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const k = hsh(a + i, S.at + j, 148), p = a + i * s + 0.025, q = y0 + j * t + 0.02, d = k < 0.14 ? -0.012 : -0.09; if (k > 0.87) { splane(S, p - 0.02, q - 0.015, p + s - 0.03, q + t - 0.03, -0.27, 'stBlack', tile(p, q, p + s, q + t, 2), [0.05, 0.055, 0.06]); continue; } scham(S, p, q, -0.28, p + s - 0.05, q + t - 0.05, d, 'stPlain', 0.02, mul(lin(C[(j + ((k * 9) | 0 ? 0 : 1)) % 4]), 0.9)); sbox(S, p + s * 0.3, q + t * 0.55, d, p + s * 0.65, q + t * 0.68, d + 0.02, 'stSteel', WHITE); sbox(S, p + s * 0.25, q + t * 0.2, d, p + s * 0.7, q + t * 0.38, d + 0.004, 'stPlain', WHITE); }
    },
  });
  for (const k of NICHE) { const f = BAY[k]; BAY[k] = (S, u0, u1, T1, R) => f(Object.assign({}, S, { dk: 0.64 }), u0, u1, T1, R); }
  Object.assign(MIXB, {
    lab: ['jars', 'rack', 'jars', 'screen', 'panel', 'locker'], green: ['grow', 'grow', 'algae', 'grow', 'pipes', 'window'], hangar: ['tools', 'pipes', 'rack', 'tools', 'locker', 'panel'], live: ['pad', 'books', 'galley', 'pad', 'screen', 'locker'], store: ['bins', 'bins', 'locker', 'pipes', 'panel'], power: ['coil', 'rack', 'coil', 'pipes', 'screen'],
  });
  Object.assign(WIN, { green: 0.45, lab: 0.3, live: 0.4 });
  // the picture of what a place is, big on its wall
  function mural(S, m, y, s, R, k) { const i = SIGN[k || R.kind]; if (i === undefined) return; const [a, b, c, d] = cell(i), w = (c - a) / 256, h = (d - b) / 128, U1 = [[a + w * 10, b + h * 16], [a + w * 106, b + h * 16], [a + w * 106, d - h * 16], [a + w * 10, d - h * 16]]; scham(S, m - s / 2 - 0.08, y - 0.08, -0.11, m + s / 2 + 0.08, y + s + 0.08, -0.04, 'stPlain', 0.03, lin(themeOf(R).accent)); splane(S, m - s / 2, y, m + s / 2, y + s, -0.036, 'stSign', U1, WHITE); }
  // lines of paint on a floor, a hand wide
  const ringLine = (x0, z0, x1, z1, t, c) => { for (const [a, b, d, e] of [[x0, z0, x1, z0 + t], [x0, z1 - t, x1, z1], [x0, z0 + t, x0 + t, z1 - t], [x1 - t, z0 + t, x1, z1 - t]]) if (d > a && e > b) flq('stPlain', a, b, d, e, 0.009, 2, c); };
  const disc = (x, z, r0, r1, c, mk, y) => B.geo(mk || 'stPlain', gk('ring' + (r0 / r1).toFixed(3), () => { const g = new THREE.RingGeometry(r0 / r1, 1, 56, 1); g.rotateX(-PI / 2); return g; }), M4(x, y ?? 0.009, z, 0, 0, 0, r1), { tint: tm(c) });
  // how dry it is at a place, 0 .. 1, by stretches of a few metres: where the water still comes things grow on, over 0.47 they are gone
  const dryAt = (x, z) => { const q = (a, b) => hsh(a, b, 269), u = x / 3.1, v = z / 3.1, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  // a strand hanging from p, L long, leaves down it
  function vine(x, y, z, L, k) { const dr = dryAt(x, z) + (k * 31 % 1) * 0.3 > 0.72; let p = [x, y, z]; const n = Math.max(2, Math.round(L / 0.3)), c = lin(dr ? (k < 0.5 ? '#8a6c3e' : '#9c8450') : k < 0.5 ? '#4f9a4a' : '#6fae52'); for (let i = 1; i <= n; i++) { const q = [x + Math.sin(i * 0.9 + k * 9) * 0.07, y - L * i / n, z + Math.cos(i * 0.7 + k * 7) * 0.07]; quad('stLeaf', [[p[0] - 0.012, p[1], p[2]], [p[0] + 0.012, p[1], p[2]], [q[0] + 0.012, q[1], q[2]], [q[0] - 0.012, q[1], q[2]]], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], mul(c, 0.6)); for (const s of [0, 3.1]) { if (dr && hsh(q[0] * 3, i + s, 268) < 0.45) continue; leaf(q, i * 2.3 + k * 5 + s, (dr ? 0.19 : 0.27) + 0.13 * hsh(q[0], i, 151), mul(c, 0.8 + 0.4 * hsh(i, q[2], 152)), dr ? -1.3 : -0.5); } p = q; } }
  // a frame up to the roof, trays below and climbing green above, on both of its faces
  function trellis(w, x0, z0, x1, z1, h) {
    if (x1 - x0 > z1 - z0) { z0 += 0.2; z1 -= 0.2; } else { x0 += 0.2; x1 -= 0.2; }
    const ax = x1 - x0 > z1 - z0, L = ax ? x1 - x0 : z1 - z0, W = ax ? z1 - z0 : x1 - x0, S = { ax: ax ? 'x' : 'z', at: ax ? z0 : x0, n: 1 }, u0 = ax ? x0 : z0, m = Math.max(1, Math.round(L / 2.2)), s = L / m; stop(w, x0, 0, z0, x1, h, z1, 'metal');
    for (let i = 0; i <= m; i++) for (const d of [0.04, W - 0.04]) { const u = Math.min(u0 + L - 0.04, Math.max(u0 + 0.04, u0 + i * s)); sbox(S, u - 0.04, 0, d - 0.04, u + 0.04, h, d + 0.04, 'stPlain', WHITE); }
    sbox(S, u0, 0, 0, u0 + L, 0.3, W, 'stPlain', lin(TH.green.dado)); for (let i = 0; i < 4; i++) { const y = 0.3 + i * 0.92, kind = (hsh(u0, S.at + i, 153) * 4) | 0; sbox(S, u0, y, 0, u0 + L, y + 0.14, W, 'stPlain', WHITE); sbox(S, u0 + 0.05, y + 0.1, 0.04, u0 + L - 0.05, y + 0.145, W - 0.04, 'stSoil', WHITE, { uv: 1 }); lampS(S, u0 + 0.1, y + 0.87, 0.1, u0 + L - 0.1, y + 0.915, W - 0.1, hsh(u0 + i, S.at, 266) < 0.5 ? [2.1, 0.75, 2.2] : [0.06, 0.05, 0.06]); const n = Math.round(L / 0.36); for (let j = 0; j < n; j++) for (const d of [0.16, W - 0.16]) { const p = PT(S, u0 + (j + 0.5) * L / n, y + 0.14, d); plant(p[0], p[1], p[2], kind, hsh(p[0], p[2] + i, 154), 0.72); } }
    sbox(S, u0 + 0.05, 0.3, W / 2 - 0.015, u0 + L - 0.05, 3.98, W / 2 + 0.015, 'stPlain', [0.66, 0.5, 0.74]);   // (a white sheet down its middle, in the light of the lamps)
    sbox(S, u0, 3.98, 0, u0 + L, 4.1, W, 'stPlain', WHITE); for (const d of [0.05, W - 0.05]) { for (let y = 4.9; y < h; y += 0.9) rod('stSteel', PT(S, u0, y, d), PT(S, u0 + L, y, d), 0.014, WHITE, 5); for (let u = u0 + 0.22; u < u0 + L; u += 0.3) { const k = hsh(u, S.at + d, 155), p = PT(S, u, 0, d); vine(p[0], 4.2 + (h - 4.3) * (0.55 + 0.45 * k), p[2], (h - 4.3) * (0.55 + 0.45 * k), k); } }
  }
  // the crew's settee: a low seat, its back
  function settee(w, S, u, L) { const c = lin(hsh(u, S.at, 156) < 0.5 ? '#3f6f94' : '#b0603c'); sstop(w, S, u, 0, 0, u + L, 0.46, 0.95); sstop(w, S, u, 0.46, 0, u + L, 1.0, 0.3); scham(S, u, 0.1, 0.02, u + L, 0.3, 0.9, 'stPlain', 0.04, WHITE); const n = Math.round(L / 0.8), s = L / n; for (let i = 0; i < n; i++) { scham(S, u + i * s + 0.02, 0.28, 0.24, u + (i + 1) * s - 0.02, 0.46, 0.95, 'stPad', 0.07, mul(c, 1.3), 1.2); scham(S, u + i * s + 0.02, 0.42, 0.02, u + (i + 1) * s - 0.02, 1.0, 0.28, 'stPad', 0.07, mul(c, 1.3), 1.2); } sbox(S, u + 0.1, 0, 0.1, u + L - 0.1, 0.1, 0.8, 'stDark', GREY); }
  // what hangs and what is painted in a room, by its kind (nothing of it in anybody's way)
  function finery(w, R) {
    const K = R.kind, { x0, z0, x1, z1, h } = R, W = x1 - x0, D = z1 - z0, lx = W >= D, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L = lx ? W : D, X = lx ? D : W, at = (u, y, v) => (lx ? [x0 + u, y, z0 + v] : [x0 + v, y, z0 + u]), ac = lin(themeOf(R).accent);
    if (K === 'green') {
      for (const v of [0.28, 0.72]) { pipe('stPlain', [at(0.1, h - 1.9, X * v), at(L - 0.1, h - 1.9, X * v)], 0.09, lin('#4f9fb8')); for (let u = 1.5; u < L - 1; u += 2.4) { const p = at(u, h - 1.9, X * v); rod('stSteel', p, [p[0], h, p[2]], 0.018, WHITE, 5); rod('stSteel', p, [p[0], p[1] - 0.24, p[2]], 0.03, WHITE, 6); cyl('stSteel', p[0], p[1] - 0.3, p[2], 0.09, p[1] - 0.22, WHITE, 10); } }
      for (let u = 2; u < L - 1; u += 2.2) for (const v of [0.14, 0.5, 0.86]) { const p = at(u + hsh(u, v, 157), h - 0.1, X * v), k = hsh(p[0], p[2], 158); if (k < 0.3) continue; cyl('stPlain', p[0], h - 1.5, p[2], 0.2, h - 1.22, lin('#b8693c'), 12, false, 0.3); rod('stSteel', [p[0], h - 1.22, p[2]], [p[0], h, p[2]], 0.012, WHITE, 4); for (let i = 0; i < 6; i++) { const a = i * 1.05 + k * 6; vine(p[0] + Math.cos(a) * 0.27, h - 1.2, p[2] + Math.sin(a) * 0.27, 0.8 + 1.3 * hsh(a, k, 159), (k + i * 0.17) % 1); } }
    } else if (K === 'hangar') {
      const u = L * 0.5, y = h - 1.25, a = at(u - 0.28, y, 0.5), b = at(u + 0.28, y + 0.5, X - 0.5); cham('stPlain', a[0], a[1], a[2], b[0], b[1], b[2], 0.04, ac); const c = at(u, y, X * 0.5), r = 0.55; box('stDark', c[0] - r, y - 0.42, c[2] - r, c[0] + r, y + 0.02, c[2] + r, WHITE); rod('stSteel', [c[0], y - 0.4, c[2]], [c[0], y - 2.0, c[2]], 0.03); cyl('stPlain', c[0], y - 2.3, c[2], 0.16, y - 2.0, ac, 12); rod('stSteel', [c[0], y - 2.3, c[2]], [c[0], y - 2.6, c[2]], 0.05);
      if (R.pad) { const [px, pz, rx, rz] = R.pad, e = lin('#e8e2d4'); ringLine(px - rx, pz - rz, px + rx, pz + rz, 0.22, ac); ringLine(px - rx + 0.5, pz - rz + 0.5, px + rx - 0.5, pz + rz - 0.5, 0.08, e); } disc(...(R.pad ? [R.pad[0], R.pad[1]] : [cx, cz]), 2.4, 2.75, lin('#e8e2d4'));
    } else if (K === 'power') {
      disc(cx, cz, 2.9, 3.2, ac, 'stPlain', 0.009); disc(cx, cz, 3.4, 3.5, [1.9, 0.5, 0.12], 'stLamp', 0.009); for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, c = Math.cos(a), s = Math.sin(a), q = Math.min((W / 2 - 0.3) / Math.abs(c), (D / 2 - 0.3) / Math.abs(s)); for (const [o, r, k] of [[0, 0.24, '#8a3a24'], [0.55, 0.13, '#8f9aa6']]) pipe('stPlain', [[cx + c * 2 - s * o, h - 1.1, cz + s * 2 + c * o], [cx + c * q - s * o, h - 1.1, cz + s * q + c * o]], r, lin(k)); }
    } else if (K === 'lab') {
      const g = Math.min(W, D) * 0.26; disc(cx, cz, g, g + 0.14, ac); disc(cx, cz, g + 0.3, g + 0.36, [0.5, 1.9, 2.3], 'stLamp', 0.009);
    } else if (K === 'live') {
      const rx = W / 2 - 2.6, rz = D / 2 - 2.6; flq('stPad', cx - rx, cz - rz, cx + rx, cz + rz, 0.006, 1.2, lin('#7a3a2e')); ringLine(cx - rx + 0.3, cz - rz + 0.3, cx + rx - 0.3, cz + rz - 0.3, 0.14, lin('#c89a58'));
    }
  }

  // ================================================================ what stands in the rooms
  // a thing of its own (it breaks): drawn by fn into a batch about its foot, lit as the room it is in
  const lumAt = (w, x, z) => { const P = w._stP; if (P) for (const r of P.rooms) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return r.lum; return w._stLum ?? 0.95; };
  function thing(w, x, y, z, ry, fn) { const B0 = B, L0 = LUM, E0 = LITE, l = lumAt(w, x, z) * (w._stP ? liteOf(w)(x, z) : 1), g = new THREE.Group(); B = new G.Batch(); LUM = [l, l, l]; LITE = null; try { fn(); for (const k in FOLD) if (B.g[k]) { const q = B.g[k], c = q.c.a, f = FOLD[k]; for (let i = 0; i < q.c.length; i += 3) { c[i] *= f[0]; c[i + 1] *= f[1]; c[i + 2] *= f[2]; } mergeG('stPlain', q, ID4); delete B.g[k]; } B.build(w.mats, g, true, null); } finally { B = B0; LUM = L0; LITE = E0; } g.position.set(x, y, z); g.rotation.y = ry; return g; }
  // (small things are drawn in one cloth, its dark and its steel as tints of it: a field of crates is a call each, not six)
  const FOLD = { stDark: [0.055, 0.065, 0.08], stSteel: [0.5, 0.54, 0.58], stBlack: [0.5, 0.5, 0.5] }, ID4 = new THREE.Matrix4();
  const PR0 = {};
  const own = (d, w0, n0, draw) => { w0.deferred.splice(n0); hookBreak(); d.stThing = true; w0.deferred.push((grp) => { const g = draw(); g.traverse((o) => { if (o.isMesh) { o.castShadow = o.material.name !== 'stSign'; o.receiveShadow = true; } }); grp.add(g); d.mesh = g; }); return d; };
  // a transit case: ribs round it, corners of rubber, two latches, its number
  function caseLook(s, k) {
    const h = s / 2, c = [mul(WHITE, 0.86), lin('#d98a34'), lin('#4c6f92'), mul(WHITE, 0.6)][(k * 4) | 0]; cham('stPlain', -h, 0.04, -h, h, s, h, 0.05, c); for (const y of [0.04, s * 0.68]) cham('stDark', -h - 0.015, y, -h - 0.015, h + 0.015, y + 0.07, h + 0.015, 0.015, GREY);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { cham('stBlack', a * h - 0.07 * (a > 0 ? 1 : 0) - (a > 0 ? -0.02 : 0.02), 0, b * h - 0.07 * (b > 0 ? 1 : 0) - (b > 0 ? -0.02 : 0.02), a * h + (a > 0 ? 0.02 : 0.07), s + 0.01, b * h + (b > 0 ? 0.02 : 0.07), 0.02, DIM); }
    for (const n of [1, -1]) { for (const x of [-0.24, 0.24]) box('stSteel', x * s - 0.04, s * 0.6, n * (h + 0.005), x * s + 0.04, s * 0.78, n * (h + 0.03), GREY); if ((k * 16) % 1 > 0.5) continue; const S = { ax: 'x', at: n * h, n }; splane(S, -s * 0.3, s * 0.2, s * 0.3, s * 0.5, 0.004, 'stSign', cellUV(24 + ((k * 64) | 0) % 4), WHITE); }
  }
  // a bottle of gas: white with a blue band, or with a red one and a red cap - that one bursts
  function bottleLook(hot, k) {
    const c = hot ? lin('#c8321f') : lin('#2e78ae'); cyl('stPlain', 0, 0.05, 0, 0.36, 0.95, mul(WHITE, 0.85), 18); B.geo('stPlain', sphG(18), M4(0, 0.95, 0, 0, 0, 0, 0.36, 0.17, 0.36), { tint: tm(hot ? c : mul(WHITE, 0.85)) }); cyl('stDark', 0, 0, 0, 0.38, 0.08, GREY, 18); cyl('stPlain', 0, 0.42, 0, 0.367, 0.66, c, 18); cyl('stSteel', 0, 1.08, 0, 0.07, 1.2, WHITE, 10); rod('stSteel', [-0.1, 1.18, 0], [0.1, 1.18, 0], 0.03, c); void k;
    for (const y of [0.3, 0.8]) cyl('stBlack', 0, y, 0, 0.368, y + 0.025, DIM, 18); if (hot) for (const n of [1, -1]) splane({ ax: 'x', at: 0, n }, -0.17, 0.45, 0.17, 0.62, 0.37, 'stSign', cellUV(23), WHITE);
  }
  function stCrate(w0, x, z, y, rng, s) { s = s || (rng ? rng.range(0.85, 1.05) : 0.95); const n0 = w0.deferred.length, d = PR0.crate(w0, x, z, y, null, s), k = hsh(x, z, 80); d.shards = 'stPlain'; d.surf = d.col.surf = 'metal'; return own(d, w0, n0, () => thing(w0, x, y || 0, z, 0, () => caseLook(s, k))); }
  function stBarrel(w0, x, z, y, rng, explosive) { const n0 = w0.deferred.length, d = PR0.barrel(w0, x, z, y, null, explosive), k = hsh(x, z, 81); d.shards = 'stSteel'; d.mat = 'metal'; d.surf = d.col.surf = 'metal'; return own(d, w0, n0, () => thing(w0, x, y || 0, z, k * 6, () => bottleLook(!!explosive, k))); }
  function stUrn(w0, x, z, y, rng) { const n0 = w0.deferred.length, d = PR0.urn(w0, x, z, y, rng), s = (d.col.y1 - d.col.y0) / 0.85; d.shards = 'stPlain'; d.mat = 'metal'; d.surf = d.col.surf = 'metal'; return own(d, w0, n0, () => thing(w0, x, y || 0, z, 0, () => { cham('stPlain', -0.24 * s, 0, -0.24 * s, 0.24 * s, 0.78 * s, 0.24 * s, 0.05, mul(WHITE, 0.8)); cham('stDark', -0.26 * s, 0.7 * s, -0.26 * s, 0.26 * s, 0.85 * s, 0.26 * s, 0.03, GREY); box('stBlack', -0.16 * s, 0.6 * s, -0.25 * s, 0.16 * s, 0.67 * s, 0.25 * s, DIM); })); }
  const hookBreak = () => {
    const C = G.combat; if (!C || !C.breakDestructible || C.breakDestructible._st) return; const b0 = C.breakDestructible;
    C.breakDestructible = function (d) { if (!d || !d.stThing || !d.alive || !G.world) return b0.apply(this, arguments); const M = G.world.mats, has = Object.prototype.hasOwnProperty.call(M, 'wood'), wd = M.wood; M.wood = M[d.shards] || wd; try { return b0.apply(this, arguments); } finally { if (has) M.wood = wd; else delete M.wood; } };
    C.breakDestructible._st = true;
  };
  // in place of what the other fields have (props.js), for the time a place of this field is made: a brand is a lamp on the wall, a brazier a lamp on a post
  const DV = { px: [1, 0], nx: [-1, 0], pz: [0, 1], nz: [0, -1] };
  const inB = (w0, fn) => { if (w0.batch === SILENT) return; const B0 = B, L0 = LUM, E0 = LITE; B = w0.batch; LITE = liteOf(w0); try { return fn(); } finally { B = B0; LUM = L0; LITE = E0; } };
  function wallLamp(w0, x, y, z, dir, noLight) { if (w0.batch === SILENT) return; inB(w0, () => { const [dx, dz] = DV[dir] || [0, 1], hx = dx ? 0.05 : 0.12, hz = dz ? 0.05 : 0.12; cham('stPlain', x - hx + dx * 0.05, y - 0.35, z - hz + dz * 0.05, x + hx + dx * 0.05, y + 0.55, z + hz + dz * 0.05, 0.02, GREY); lamp(x + dx * 0.1 - hx * 0.6, y - 0.25, z + dz * 0.1 - hz * 0.6, x + dx * 0.11 + hx * 0.6, y + 0.45, z + dz * 0.11 + hz * 0.6); }); if (!noLight) w0.addLight(x + (DV[dir] || [0, 1])[0] * 0.6, y + 0.2, z + (DV[dir] || [0, 1])[1] * 0.6, { flame: 0, emit: false, steady: true, intensity: 3, range: 10, color: '#d8eaff', prio: 0.7 }); }
  function postLamp(w0, x, z, y) { y = y || 0; inB(w0, () => { cyl('stDark', x, y, z, 0.34, y + 0.12, WHITE, 16); cyl('stPlain', x, y + 0.12, z, 0.09, y + 1.0, WHITE, 12); cyl('stLamp', x, y + 1.0, z, 0.13, y + 1.5, LAMP, 14, true); cyl('stPlain', x, y + 1.5, z, 0.17, y + 1.58, WHITE, 14); }); const c = w0.addCollider(x - 0.2, y, z - 0.2, x + 0.2, y + 1.58, z + 0.2, { surf: 'metal' }); c.vis = true; c.noFire = true; w0.addLight(x, y + 1.7, z, { flame: 0, emit: false, steady: true, intensity: 4.5, range: 12, color: '#d8eaff', prio: 0.8 }); return c; }
  // a round column, from the floor to what is over it
  function column(w0, x, z, y0, h, r) {
    const top = Math.min(y0 + h, w0.ceilingY ?? 99); r = Math.max(0.35, r || 0.4); inB(w0, () => { const l = lumAt(w0, x, z); LUM = [l, l, l]; cyl('stPlain', x, y0, z, r, top, WHITE, 20); cyl('stDark', x, y0, z, r * 1.14, y0 + 0.35, WHITE, 20); cyl('stDark', x, top - 0.3, z, r * 1.14, top, WHITE, 20); for (const y of [2.2, 4.4, 8, 11]) if (y0 + y < top - 1) { cyl('stLamp', x, y0 + y, z, r * 1.012, y0 + y + 0.06, l > 0.7 && hsh(x + y, z, 271) < 0.5 ? mul(lin(ACC.hub), 2) : [0.05, 0.05, 0.06], 20, true); cyl('stDark', x, y0 + y + 0.12, z, r * 1.03, y0 + y + 0.3, WHITE, 20); } });
    for (const c of w0.roundCollider(x, z, r * 1.05, y0, top, { surf: 'metal' })) { c.vis = true; c.noFire = true; }
  }
  const plate = (w0, x, y, z, dir) => inB(w0, () => { const [dx, dz] = DV[dir] || [0, 1]; splane({ ax: dz ? 'x' : 'z', at: (dz ? z : x), n: dz || dx }, (dz ? x : z) - 0.7, Math.min(y, 4) - 1.2, (dz ? x : z) + 0.7, Math.min(y, 4) - 0.5, 0.03, 'stSign', cellUV(SIGN.eye), WHITE); });
  const SWAP = { torch: wallLamp, brazier: postLamp, pillarRound: column, pillarSquare: (w0, x, z, y0, h, s) => column(w0, x, z, y0, h, (s || 0.9) / 2), candles: noop, chandelier: noop, chain: noop, banner: plate, web: noop, vines: noop, bones: noop, skull: noop, rug: noop, rubble: noop, crate: stCrate, barrel: stBarrel, urn: stUrn };
  let busy = false;
  const within = (fn) => { if (busy) return fn(); const PR = G.Props, was = {}; for (const k in SWAP) { was[k] = PR[k]; PR[k] = SWAP[k]; } PR0.crate = was.crate; PR0.barrel = was.barrel; PR0.urn = was.urn; busy = true; try { return fn(); } finally { busy = false; for (const k in was) PR[k] = was[k]; } };

  // ---- the furniture: each its boxes and its look at once. c: the box's corners on the floor
  const solidBox = (w, x0, y0, z0, x1, y1, z1, surf) => stop(w, x0, y0, z0, x1, y1, z1, surf || 'metal');
  const IT = {
    // a desk of instruments, L along (ax), its face to n
    desk(w, x, z, ax, n, L) {
      const S = ax === 'x' ? { ax, at: z, n } : { ax, at: x, n }, m = ax === 'x' ? x : z, a = m - L / 2, b = m + L / 2; sstop(w, S, a, 0, -0.42, b, 1.05, 0.42); scham(S, a, 0.12, -0.4, b, 0.86, 0.3, 'stPlain', 0.04, mul(WHITE, 0.9)); sbox(S, a + 0.06, 0, -0.34, b - 0.06, 0.13, 0.22, 'stDark', GREY); scham(S, a - 0.02, 0.86, -0.42, b + 0.02, 0.93, 0.42, 'stDark', 0.02, WHITE);
      const k = Math.max(1, Math.round(L / 1.1)), s = L / k; for (let i = 0; i < k; i++) { const p = a + i * s + 0.1, e = a + (i + 1) * s - 0.1, q = hsh(p, S.at, 91), y0 = 0.93, y1 = 1.05; quad('stBlack', [PT(S, p, y0 + 0.005, 0.3), PT(S, e, y0 + 0.005, 0.3), PT(S, e, y1, -0.2), PT(S, p, y1, -0.2)], NR(S, 0, 0.95, 0.3), tile(p, 0, e, 1, 2), DIM); quad(SCR(q, 1) ? 'stScreen' : 'stBlack', [PT(S, n > 0 === (ax === 'x') ? p + 0.05 : e - 0.05, y0 + 0.02, 0.24), PT(S, n > 0 === (ax === 'x') ? e - 0.05 : p + 0.05, y0 + 0.02, 0.24), PT(S, n > 0 === (ax === 'x') ? e - 0.05 : p + 0.05, y1 + 0.002, -0.14), PT(S, n > 0 === (ax === 'x') ? p + 0.05 : e - 0.05, y1 + 0.002, -0.14)], NR(S, 0, 0.95, 0.3), SCR(q, 1) ? cellUV((q * 97 | 0) % 32) : tile(0, 0, 1, 0.4, 2), SCR(q, 1.15) || DEAD, !!SCR(q, 1)); sbox(S, p, 0.93, -0.38, e, 1.05, -0.2, 'stPlain', GREY); }
      if (hsh(a, S.at, 272) < 0.7) { const u = a + 0.3 + (L - 0.6) * hsh(b, S.at, 273), p = PT(S, u, 0, 0.36); hdec(p[0], 0.934, p[2], 0.42, 'paper2', u * 7, 1); } if (hsh(a, S.at, 274) < 0.5) { const p = PT(S, b - 0.14, 0, 0.33); cyl('stPlain', p[0], 0.93, p[2], 0.036, 1.02, lin('#b9b2a0'), 10); cyl('stBlack', p[0], 1.0, p[2], 0.031, 1.021, [0.05, 0.035, 0.02], 10); }
    },
    // a bench with glass and boxes on it
    bench(w, x, z, ax, L) {
      const S = { ax, at: ax === 'x' ? z : x, n: 1 }, m = ax === 'x' ? x : z, a = m - L / 2, b = m + L / 2; sstop(w, S, a, 0, -0.62, b, 1.0, 0.62); scham(S, a, 0.92, -0.62, b, 1.0, 0.62, 'stSteel', 0.02, WHITE, 1); for (const d of [-0.56, 0.02]) { const k = Math.max(1, Math.round(L / 0.8)), s = (L - 0.12) / k; for (let i = 0; i < k; i++) { scham(S, a + 0.06 + i * s, 0.14, d, a + 0.05 + (i + 1) * s, 0.9, d + 0.54, 'stPlain', 0.025, mul(WHITE, hsh(a + i, z + d, 92) < 0.2 ? 0.6 : 0.9)); const dd = d > 0 ? 0.565 : -0.565; sbox(S, a + 0.06 + (i + 0.3) * s, 0.72, dd - 0.012, a + 0.06 + (i + 0.7) * s, 0.75, dd + 0.012, 'stDark', GREY); } } sbox(S, a + 0.1, 0, -0.48, b - 0.1, 0.15, 0.48, 'stBlack', DIM); sbox(S, a + 0.04, 0.15, -0.53, b - 0.04, 0.91, 0.53, 'stDark', GREY);
      // (a spine of shelf along its middle, with what is under work on it: as high as the box that stops you over it)
      sstop(w, S, a + 0.3, 1.0, -0.2, b - 0.3, 1.62, 0.2); scham(S, a + 0.3, 1.56, -0.2, b - 0.3, 1.62, 0.2, 'stPlain', 0.015, WHITE); sbox(S, a + 0.34, 1, -0.008, b - 0.34, 1.56, 0.008, 'stPlain', [0.62, 0.86, 0.92]); for (const u of [a + 0.3, b - 0.36]) sbox(S, u, 1, -0.18, u + 0.06, 1.56, 0.18, 'stPlain', GREY); lampS(S, a + 0.45, 1.545, -0.03, b - 0.45, 1.56, 0.03, hsh(a, S.at, 275) < 0.5 ? mul(LAMP, 0.6) : [0.05, 0.055, 0.06]);
      let u = a + 0.45; while (u < b - 0.7) { const q = hsh(u, S.at, 93), p = PT(S, u + 0.12, 1, 0); if (q < 0.4) { cyl('stGlassy', p[0], 1.0, p[2], 0.075, 1.3, WHITE, 12); if ((q * 77) % 1 > 0.35) cyl('stLamp', p[0], 1.01, p[2], 0.066, 1.04 + q * 0.3, mul(lin(q < 0.13 ? '#38e0b0' : q < 0.27 ? '#58b8ff' : '#ffb44a'), (q * 77) % 1 > 0.75 ? 0.55 : 0.14), 12, true); u += 0.24; } else if (q < 0.75) { scham(S, u, 1.0, -0.16, u + 0.42, 1.36, 0.16, 'stPlain', 0.025, q < 0.55 ? WHITE : GREY); lampS(S, u + 0.05, 1.27, 0.16, u + 0.12, 1.29, 0.165, ledc(q)); pane(S, u + 0.05, 1.06, u + 0.3, 1.22, 0.163, q, 1.1); u += 0.5; } else { cyl('stSteel', p[0], 1.0, p[2], 0.06, 1.22, WHITE, 10); u += 0.26; } }
      for (const d of [-0.42, 0.42]) { const e = a + 0.5 + (L - 1) * hsh(a + d, S.at, 276), p = PT(S, e, 0, d), k = hsh(e, S.at, 277); if (k < 0.7) hdec(p[0], 1.004, p[2], k < 0.4 ? 0.62 : 0.4, k < 0.4 ? 'paper' : 'chips', e * 5, 1); }
    },
    // a tall tank with something growing in it, from the floor to the ceiling
    tank(w, x, z, h, r, col, k) {
      const ON = hsh(x, z, 278) < 0.5, c0 = ON ? '#6f9a78' : '#6a5c40', c1 = ON ? '#5f9f6a' : '#77683f'; if (!ON) col = [0.10 + col[0] * 0.05, 0.11 + col[1] * 0.05, 0.07 + col[2] * 0.03]; else col = mul(col, 0.8);
      for (const c of w.roundCollider(x, z, r, 0, h, { surf: 'glass' })) { c.vis = true; c.noFire = true; } cyl('stPlain', x, 0, z, r, 0.55, WHITE, 24); cyl('stDark', x, 0.55, z, r * 0.97, 0.7, WHITE, 24); const t = Math.min(3.3, h - 1.2); cyl('stDark', x, t, z, r * 0.97, t + 0.16, WHITE, 24); cyl('stPlain', x, t + 0.16, z, r, t + 0.75, WHITE, 24); cyl('stFoil', x, t + 0.75, z, r * 0.8, h, WHITE, 18);
      cyl('stLamp', x, 0.7, z, r * 0.84, 0.74, mul(col, 1.5), 24, true); cyl('stLamp', x, t - 0.03, z, r * 0.84, t, mul(col, 1.1), 24, true); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4, c = Math.cos(a) * r * 0.93, s = Math.sin(a) * r * 0.93; rod('stSteel', [x + c, 0.7, z + s], [x + c, t, z + s], 0.03, WHITE); }
      // (what is in it: a stalk wound round itself)
      let p = null; for (let i = 0; i <= 14; i++) { const f = i / 14, a = f * 7 + k * 6, q = [x + Math.cos(a) * r * 0.32 * (0.3 + f), 0.8 + f * (t - 1.2), z + Math.sin(a) * r * 0.32 * (0.3 + f)]; if (p) rod('stLeaf', p, q, 0.05 * (1.2 - f * 0.7), lin(c0), 7); if (i > 3 && i % 2) leaf(q, a, ON ? 0.34 : 0.26, lin(c1), ON ? undefined : -0.9); p = q; }
      (w._stTank || (w._stTank = [])).push([x, 0.72, z, r * 0.9, t - 0.72, ON ? col : [0.42, 0.44, 0.34]]);
    },
    // a bed of earth with what grows in it, its lamp bar over it
    bed(w, x0, z0, x1, z1, k, hh) {
      const ax = x1 - x0 > z1 - z0, h = hh || 0.72; solidBox(w, x0, 0, z0, x1, h, z1); for (const [a, b, c, d] of [[x0, z0, x1, z0 + 0.1], [x0, z1 - 0.1, x1, z1], [x0, z0 + 0.08, x0 + 0.1, z1 - 0.08], [x1 - 0.1, z0 + 0.08, x1, z1 - 0.08]]) cham('stPlain', a, 0.1, b, c, h, d, 0.03, mul(WHITE, 0.92)); box('stDark', x0 + 0.06, 0, z0 + 0.06, x1 - 0.06, 0.12, z1 - 0.06, GREY); flq('stSoil', x0 + 0.08, z0 + 0.08, x1 - 0.08, z1 - 0.08, h - 0.07, 1, WHITE);
      const L = ax ? x1 - x0 : z1 - z0, W = ax ? z1 - z0 : x1 - x0, n = Math.round(L / 0.42), kind = (k * 4) | 0; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const u = 0.3 + (L - 0.6) * i / Math.max(1, n - 1) + (hsh(x0 + i, z0 + j, 95) - 0.5) * 0.16, v = W * (0.3 + 0.4 * j) + (hsh(x0 + i, z0 + j, 96) - 0.5) * 0.14; plant(ax ? x0 + u : x0 + v, h - 0.08, ax ? z0 + v : z0 + u, kind, hsh(x0 + i * 3, z0 + j, 97)); }
      const S = { ax: 'x', at: z0, n: -1 }; if (ax) { splane(S, x0 + 0.3, 0.28, x0 + 0.9, 0.58, 0.006, 'stSign', cellUV(21), WHITE); }
    },
    // a tower of trays up to the roof, green on every side of it
    tower(w, x, z, h, k) {
      const r = 0.72; for (const c of w.roundCollider(x, z, r, 0, h, { surf: 'metal' })) { c.vis = true; c.noFire = true; } cyl('stPlain', x, 0, z, r, 0.5, WHITE, 20); (w._stTank || (w._stTank = [])).push([x, 0.5, z, r * 0.99, h - 0.55, [0.8, 1, 0.9]]); cyl('stPlain', x, 0.5, z, 0.24, h, mul(WHITE, 0.9), 14); let i = 0; for (let y = 0.95; y < h - 0.6; y += 0.85, i++) { cyl('stPlain', x, y, z, 0.3, y + 0.17, WHITE, 18, false, r * 0.94); for (let j = 0; j < 7; j++) { const a = j * 0.8976 + i * 0.45, q = hsh(x + j, z + i, 98); plant(x + Math.cos(a) * r * 0.66, y + 0.1, z + Math.sin(a) * r * 0.66, (k * 3 | 0), q * 0.6, 0.62); } cyl('stLamp', x, y + 0.64, z, 0.27, y + 0.67, hsh(x + i, z, 267) < 0.5 ? [1.6, 1.1, 1.75] : [0.06, 0.055, 0.06], 18, true); }
    },
    // shelving up to the ceiling, cases and bags strapped in it
    shelf(w, x0, z0, x1, z1, h) {
      const ax = x1 - x0 > z1 - z0, L = ax ? x1 - x0 : z1 - z0, W = ax ? z1 - z0 : x1 - x0, S = { ax: ax ? 'x' : 'z', at: ax ? z0 : x0, n: 1 }, u0 = ax ? x0 : z0; solidBox(w, x0, 0, z0, x1, h, z1); const n = Math.max(1, Math.round(L / 1.9)), s = L / n;
      for (let i = 0; i <= n; i++) for (const d of [0.05, W - 0.05]) sbox(S, Math.max(u0, u0 + i * s - 0.05), 0, d - 0.05, Math.min(u0 + L, u0 + i * s + 0.05), h, d + 0.05, 'stSteel', lin('#c98232')); let y = 0.12, r = 0; while (y < h - 0.9) { sbox(S, u0, y, 0, u0 + L, y + 0.08, W, 'stDark', GREY); for (let i = 0; i < n; i++) { const k = hsh(u0 + i * 2, S.at + r * 3, 99), a = u0 + i * s + 0.12, b = a + s - 0.24, low = r === 0, top = low ? 1.36 : Math.min(1.12, h - y - 0.25), t2 = low ? 1.21 : 0; if (k < 0.08 && !low) continue; if (k < 0.5) { scham(S, a, y + 0.08, 0.08, b, y + 0.08 + (t2 || top * 0.86), W - 0.08, 'stPad', 0.16, mul(WHITE, 0.9), 1.2); for (const q of [0.3, 0.7]) sbox(S, a + (b - a) * q - 0.04, y + 0.08, 0.07, a + (b - a) * q + 0.04, y + 0.09 + (t2 || top * 0.86), W - 0.07, 'stBlack', lin('#38506a')); } else { const m = (a + b) / 2, c = k < 0.65 ? lin('#d98a34') : k < 0.85 ? mul(WHITE, 0.85) : lin('#4c6f92'); scham(S, a, y + 0.08, 0.1, m - 0.03, y + 0.08 + (t2 || top * 0.8), W - 0.1, 'stPlain', 0.04, c); scham(S, m + 0.03, y + 0.08, 0.1, b, y + 0.08 + (t2 || top * (k > 0.7 ? 0.5 : 0.8)), W - 0.1, 'stPlain', 0.04, mul(WHITE, 0.8)); } } y += 1.3; r++; } sbox(S, u0, h - 0.35, 0, u0 + L, h, W, 'stDark', WHITE); // (closed at its top: nothing gets up on it)
    },
    // a container of the ships', steps up its end: its roof is a place to stand
    crateBig(w, x0, z0, ax, k, noStep) {
      const L = 6, W = 2.5, h = 2.5, S = ax === 'x' ? { ax, at: z0, n: 1 } : { ax, at: x0, n: 1 }, u0 = ax === 'x' ? x0 : z0, c = [lin('#d98a34'), mul(WHITE, 0.82), lin('#4c6f92')][(k * 3) | 0]; sstop(w, S, u0, 0, 0, u0 + L, h, W); scham(S, u0 + 0.06, 0.1, 0.06, u0 + L - 0.06, h - 0.06, W - 0.06, 'stPlain', 0.03, c);
      for (const u of [u0, u0 + L - 0.18]) for (const d of [0, W - 0.18]) sbox(S, u, 0, d, u + 0.18, h, d + 0.18, 'stSteel', GREY); for (const y of [0, h - 0.16]) { for (const d of [0, W - 0.14]) sbox(S, u0, y, d, u0 + L, y + 0.16, d + 0.14, 'stSteel', GREY); for (const u of [u0, u0 + L - 0.14]) sbox(S, u, y, 0, u + 0.14, y + 0.16, W, 'stSteel', GREY); } for (let i = 1; i < 14; i++) { const u = u0 + 0.18 + (L - 0.36) * i / 14; for (const d of [0.02, W - 0.09]) sbox(S, u - 0.07, 0.16, d, u + 0.07, h - 0.16, d + 0.07, 'stPlain', c); } flqS(S, u0 + 0.1, 0.1, u0 + L - 0.1, W - 0.1, h - 0.012, 'stDark'); for (const [d, n] of [[-0.012, -1], [W + 0.012, 1]]) { const f = { ax: S.ax, at: S.at + d, n }; splane(f, u0 + 2.2, 0.75, u0 + 3.8, 1.55, 0, 'stSign', cellUV(24 + ((k * 31) | 0) % 4), WHITE); }
      if (!noStep) for (let i = 0; i < 10; i++) { const y = h - 0.25 * (i + 1), a = u0 + L + i * 0.5; if (y < 0.05) break; sstop(w, S, a, 0, 0.5, a + 0.5, y, W - 0.5); sbox(S, a, y - 0.06, 0.5, a + 0.5, y, W - 0.5, 'stDark', WHITE); sbox(S, a + 0.02, 0, 0.56, a + 0.5, y - 0.06, W - 0.56, 'stPlain', GREY); sbox(S, a + 0.44, y - 0.02, 0.5, a + 0.505, y + 0.004, W - 0.5, 'stPlain', lin('#e88a2e')); }
    },
    // a berth of the crew's: two one over the other let into a shell up to the ceiling, its lockers over them; each with its mattress, its blanket hanging
    // over the edge, a lamp to read by, and a curtain drawn part of the way; a ladder up to the upper one
    bunk(w, S, u, h) {
      const CREAM = [1, 0.86, 0.68], L = 2.3, D = 1.15, a = u + 0.14, b = u + L - 0.14; sstop(w, S, u, 0, 0, u + L, h, D);
      for (const [p, q] of [[u, a], [b, u + L]]) scham(S, p, 0, 0, q, h, D, 'stPlain', 0.05, CREAM);
      splane(S, a, 0, b, 2.7, 0.06, 'stPad', tile(a, 0, b, 2.7, 1.2), mul(CREAM, 0.62)); for (const [e, n] of [[a + 0.004, 1], [b - 0.004, -1]]) quad('stPad', [PT(S, e, 0.4, 0.06), PT(S, e, 2.7, 0.06), PT(S, e, 2.7, D - 0.05), PT(S, e, 0.4, D - 0.05)], NR(S, n, 0, 0), tile(0, 0.4, 1.1, 2.7, 1.2), mul(CREAM, 0.5));
      // (drawers under the lower one, the board between the two, the head over them)
      scham(S, a, 0, 0.05, b, 0.42, D - 0.03, 'stPlain', 0.03, mul(CREAM, 0.72)); for (const k of [0, 1]) { const p = a + 0.05 + k * (b - a - 0.05) / 2, q = p + (b - a - 0.15) / 2; scham(S, p, 0.07, D - 0.05, q, 0.37, D - 0.008, 'stPlain', 0.015, CREAM); scham(S, (p + q) / 2 - 0.13, 0.26, D - 0.012, (p + q) / 2 + 0.13, 0.295, D, 'stDark', 0.006, WHITE); }
      scham(S, a, 1.35, 0.05, b, 1.77, D - 0.02, 'stPlain', 0.05, CREAM); scham(S, a, 2.68, 0.05, b, 2.94, D - 0.02, 'stPlain', 0.05, CREAM); for (const y of [1.35, 2.68]) sbox(S, a + 0.02, y + 0.03, D - 0.025, b - 0.02, y + 0.055, D - 0.012, 'stDark', DIM);
      // (the lockers over them, two abreast, each a door with its handle)
      { const n = Math.max(1, Math.round((h - 3.0) / 0.95)), t = (h - 3.0) / n; sbox(S, a, 2.94, 0, b, h, D - 0.07, 'stDark', DIM); for (let i = 0; i < n; i++) for (const k of [0, 1]) { const p = a + 0.02 + k * (b - a) / 2, q = p + (b - a) / 2 - 0.04, y = 2.97 + i * t, z = hsh(p, S.at + i, 171); scham(S, p, y, D - 0.09, q, y + t - 0.045, D - 0.02, 'stPlain', 0.025, z < 0.2 ? mul(CREAM, 0.8) : CREAM); const e = k ? p + 0.09 : q - 0.09; scham(S, e - 0.018, y + t * 0.3, D - 0.024, e + 0.018, y + t * 0.3 + 0.2, D, 'stDark', 0.006, WHITE); if (z > 0.72) splane(S, (p + q) / 2 - 0.2, y + t - 0.32, (p + q) / 2 + 0.2, y + t - 0.12, D - 0.0185, 'stSign', cellUV(24 + ((z * 97 | 0) & 3)), WHITE); } }
      const CL = ['#3c6a90', '#a85a34', '#4f7a58', '#8a7440'];
      [0.42, 1.77].forEach((y, i) => {
        const k = hsh(u + i * 3, S.at + y, 172), c = lin(CL[(k * 4) | 0]), c2 = lin(CL[((k * 4 | 0) + 1 + i) & 3]), hd = k < 0.5 ? 1 : -1, H1 = i ? 2.68 : 1.35, head = hd > 0 ? a : b, at = (v) => head + hd * v, B2 = (v0, v1, y0, d0, y1, d1, mk, cc, t, sc2) => scham(S, Math.min(at(v0), at(v1)), y0, d0, Math.max(at(v0), at(v1)), y1, d1, mk, cc, t, sc2);
        B2(0.03, 1.99, y, 0.08, y + 0.15, D - 0.07, 'stPad', 0.05, mul(CREAM, 1.05), 1.2); B2(0.1, 0.52, y + 0.13, 0.2, y + 0.27, D - 0.24, 'stPad', 0.06, [1.05, 1.03, 1], 0.7); B2(0.72, 1.97, y + 0.12, 0.07, y + 0.2, D - 0.055, 'stPad', 0.035, c, 0.8); B2(0.66, 0.84, y + 0.14, 0.07, y + 0.225, D - 0.05, 'stPad', 0.03, mul(c, 1.5), 0.8);
        // (the blanket's fall over the edge)
        { const p = Math.min(at(0.74), at(1.9)), q = Math.max(at(0.74), at(1.9)), m = 7; for (let j = 0; j < m; j++) { const e0 = p + (q - p) * j / m, e1 = p + (q - p) * (j + 1) / m, lo0 = y - 0.06 - 0.05 * hsh(j, k * 9, 173), lo1 = y - 0.06 - 0.05 * hsh(j + 1, k * 9, 173), d0 = D - 0.012 - (j % 2) * 0.014, d1 = D - 0.012 - ((j + 1) % 2) * 0.014; quad('stPad', [PT(S, e0, lo0, d0), PT(S, e1, lo1, d1), PT(S, e1, y + 0.17, D - 0.06), PT(S, e0, y + 0.17, D - 0.06)], NR(S, 0, 0.25, 1), tile(e0, 0, e1, 0.25, 0.8), [mul(c, 0.7), mul(c, 0.7), c, c]); } }
        // (a shelf at the head, a lamp on its arm; the light of it on the padding)
        lampS(S, Math.min(at(0.14), at(0.5)), H1 - 0.17, 0.064, Math.max(at(0.14), at(0.5)), H1 - 0.135, 0.09, k > 0.62 ? [2.0, 1.5, 0.88] : [0.07, 0.06, 0.045]); if (k > 0.3) { const e = at(0.95 + 0.5 * k); splane(S, e - 0.17, y + 0.36, e + 0.17, y + 0.6, 0.066, 'stSign', cellUV(24 + ((k * 51 | 0) & 3)), i ? [0.30, 0.32, 0.36] : WHITE); }
        // (what was being packed: a bag on the berth, clothes by it)
        if (hsh(u, y + S.at, 280) < 0.55) { const c3 = lin(CL[((k * 23) | 0) & 3]); B2(1.05, 1.62, y + 0.19, 0.3, y + 0.44, 0.72, 'stPad', 0.1, mul(c3, 0.8), 0.8); B2(1.3, 1.36, y + 0.185, 0.292, y + 0.448, 0.728, 'stBlack', 0.02, DIM, 1); B2(0.62, 0.98, y + 0.2, 0.4, y + 0.25, 0.78, 'stPad', 0.02, CREAM, 0.8); B2(0.66, 0.96, y + 0.25, 0.42, y + 0.29, 0.76, 'stPad', 0.02, mul(c3, 1.3), 0.8); }
        // (the curtain on its rail, drawn from the foot)
        { rod('stSteel', PT(S, a, H1 - 0.05, D - 0.075), PT(S, b, H1 - 0.05, D - 0.075), 0.012, WHITE, 6); const w1 = 0.45 + 0.75 * hsh(u, y * 7 + S.at, 174), m = Math.round(w1 / 0.065), ft = 2.02; for (let j = 0; j < m; j++) { const v0 = at(ft - w1 * j / m), v1 = at(ft - w1 * (j + 1) / m), e0 = D - 0.055 - (j % 2) * 0.05, e1 = D - 0.055 - ((j + 1) % 2) * 0.05, t0 = mul(c2, j % 2 ? 0.55 : 1.05), t1 = mul(c2, j % 2 ? 1.05 : 0.55); quad('stPad', [PT(S, v0, y + 0.18, e0), PT(S, v1, y + 0.18, e1), PT(S, v1, H1 - 0.04, e1), PT(S, v0, H1 - 0.04, e0)], NR(S, (e0 - e1) * 8 * Math.sign(v1 - v0), 0, 1), tile(0, y, 0.08, H1, 0.8), [t0, t1, t1, t0]); } }
        if (i) { const p = Math.min(at(0.05), at(0.8)), q = Math.max(at(0.05), at(0.8)); rod('stSteel', PT(S, p, y + 0.3, D - 0.035), PT(S, q, y + 0.3, D - 0.035), 0.016, WHITE, 8); for (const e of [p, q]) rod('stSteel', PT(S, e, y, D - 0.035), PT(S, e, y + 0.3, D - 0.035), 0.014, WHITE, 6); }
      });
      { const e = hsh(u, S.at, 175) < 0.5 ? a - 0.07 : b + 0.07; for (let i = 0; i < 6; i++) { const y = 0.3 + i * 0.3; rod('stSteel', PT(S, e - 0.07, y, D + 0.03), PT(S, e + 0.07, y, D + 0.03), 0.014, WHITE, 6); for (const k of [-0.07, 0.07]) rod('stSteel', PT(S, e + k, y, D - 0.02), PT(S, e + k, y, D + 0.03), 0.012, WHITE, 5); } }
    },
    table(w, x, z, k) { const L = 2.6, W = 1.1; solidBox(w, x - L / 2, 0, z - W / 2, x + L / 2, 0.8, z + W / 2); cham('stPlain', x - L / 2, 0.73, z - W / 2, x + L / 2, 0.8, z + W / 2, 0.03, WHITE); for (const s of [-0.8, 0.8]) cham('stDark', x + s - 0.14, 0, z - 0.3, x + s + 0.14, 0.73, z + 0.3, 0.03, WHITE); for (let i = 0; i < 4; i++) { const a = x - 0.9 + i * 0.6, q = hsh(a, z, 102); if (q < 0.35) cyl('stSteel', a, 0.8, z + (q - 0.17), 0.05, 0.92, WHITE, 10); else if (q < 0.6) box('stBlack', a - 0.16, 0.8, z - 0.12, a + 0.16, 0.815, z + 0.12, DIM); } hdec(x + 0.7 * (hsh(x, z, 281) - 0.5), 0.804, z, 0.9, hsh(z, x, 282) < 0.5 ? 'paper' : 'paper2', x * 3, 1); hdec(x - 0.6, 0.803, z + 0.1, 0.8, 'ring', z, 1); for (const s of [-1, 1]) for (const u of [-0.75, 0.75]) { const zz = z + s * 0.98; cyl('stDark', x + u, 0, zz, 0.2, 0.04, WHITE, 14); cyl('stSteel', x + u, 0.04, zz, 0.05, 0.42, WHITE, 10); cyl('stPad', x + u, 0.42, zz, 0.24, 0.5, lin('#4c7ea6'), 18); solidBox(w, x + u - 0.22, 0, zz - 0.22, x + u + 0.22, 0.5, zz + 0.22, 'cloth'); } void k; },
    // a pack of batteries on the floor, waist high
    pack(w, x0, z0, x1, z1, k) { const h = 1.15; solidBox(w, x0, 0, z0, x1, h, z1); cham('stDark', x0, 0, z0, x1, 0.18, z1, 0.03, WHITE); cham('stPlain', x0 + 0.05, 0.18, z0 + 0.05, x1 - 0.05, h - 0.06, z1 - 0.05, 0.05, mul(WHITE, 0.8)); cham('stDark', x0, h - 0.1, z0, x1, h, z1, 0.03, WHITE); const ax = x1 - x0 > z1 - z0, L = ax ? x1 - x0 : z1 - z0, n = Math.max(2, Math.round(L / 0.6)); for (const [at, nn] of ax ? [[z0 + 0.05, -1], [z1 - 0.05, 1]] : [[x0 + 0.05, -1], [x1 - 0.05, 1]]) { const S = { ax: ax ? 'x' : 'z', at, n: nn }, a = ax ? x0 : z0; for (let i = 0; i < n; i++) { const u = a + 0.1 + i * (L - 0.2) / n, v = u + (L - 0.2) / n - 0.06; sbox(S, u, 0.26, 0, v, 0.92, 0.012, 'stDark', GREY, { uv: 1.2 }); lampS(S, u + 0.06, 0.84, 0.012, v - 0.06, 0.865, 0.018, hsh(u, at, 103) < 0.34 ? mul(lin(k), 1.9) : [0.05, 0.05, 0.05]); } }
      { const k1 = hsh(x0, z0, 279), u = L * (0.25 + 0.5 * k1), x = ax ? x0 + u : (x0 + x1) / 2, z = ax ? (z0 + z1) / 2 : z0 + u; if (k1 < 0.62) hdec(x, h + 0.002, z, 0.7, k1 < 0.25 ? 'paper' : k1 < 0.45 ? 'paper2' : 'chips', k1 * 60, 1); } },
    // the pile in the middle of the power room, as high as the room is
    core(w, x, z, h) {
      const r = 2.1; for (const [p, q] of [[0.97, 0.25], [0.84, 0.54], [0.54, 0.84], [0.25, 0.97]]) for (const c of [w.addCollider(x - (r + 0.28) * p, 0, z - (r + 0.28) * q, x + (r + 0.28) * p, h, z + (r + 0.28) * q, { surf: 'metal' })]) { c.vis = true; c.noFire = true; } cyl('stDark', x, 0, z, r + 0.3, 0.5, WHITE, 36); cyl('stDark', x, h - 0.6, z, r + 0.3, h, WHITE, 36); cyl('stDark', x, 0.5, z, r - 0.06, h - 0.6, DIM, 36); const n = Math.floor((h - 1.4) / 0.95); for (let i = 0; i < n; i++) { const y = 0.75 + i * 0.95; cyl('stSteel', x, y, z, r + 0.18, y + 0.5, mul(WHITE, 0.8), 36); cyl('stLamp', x, y + 0.6, z, r - 0.02, y + 0.8, i % 3 === 1 ? [2.8, 0.55, 0.1] : [0.9, 0.2, 0.05], 36, true); }
      for (let i = 0; i < 8; i++) { const a = i * PI / 4 + 0.2, c = Math.cos(a), s = Math.sin(a); cham('stPlain', x + c * (r + 0.12) - 0.13, 0.5, z + s * (r + 0.12) - 0.13, x + c * (r + 0.12) + 0.13, h - 0.6, z + s * (r + 0.12) + 0.13, 0.04, GREY); } w.addLight(x + r + 1.2, 2.6, z, { flame: 0, emit: false, steady: true, intensity: 6, range: 13, color: '#ff7a3a', prio: 1 }); w.addLight(x - r - 1.2, 2.6, z, { flame: 0, emit: false, steady: true, intensity: 6, range: 13, color: '#ff7a3a', prio: 1 });
    },
  };
  const flqS = (S, u0, d0, u1, d1, y, mk) => { const a = PT(S, u0, y, d0), b = PT(S, u1, y, d1); flq(mk, Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2]), y, 2, WHITE); };
  // a leaf: a blade folded along its middle, out of p by the angle a
  function leaf(p, a, L, t, up) { const c = Math.cos(a), s = Math.sin(a), y = up ?? 0.35, w = L * 0.26, m = [p[0] + c * L * 0.5, p[1] + y * L * 0.8, p[2] + s * L * 0.5], e = [p[0] + c * L, p[1] + y * L * 0.55, p[2] + s * L]; for (const k of [-1, 1]) { const q = [m[0] - s * w * k, m[1] + 0.12 * L, m[2] + c * w * k]; quad('stLeaf', [p, q, e, m], [-s * 0.3 * k, 0.9, c * 0.3 * k], [[0, 0], [1, 0], [1, 1], [0, 1]], [mul(t, 0.55), t, mul(t, 1.15), mul(t, 0.7)]); } }
  function plant(x, y, z, kind, k, sc) {
    sc = (sc || 1) * (0.75 + 0.5 * k); const dr = dryAt(x, z) + 0.16 * (hsh(x, z, 270) - 0.5), dead = dr > 0.47, G0 = [lin('#5fae4a'), lin('#3f8f4e'), lin('#8fbf4a'), lin('#4f9f7a')][kind & 3], D0 = [lin('#8c6f42'), lin('#6f5632'), lin('#b09a5c'), lin('#7d6a48')][kind & 3], f0 = dead ? 1 : Math.max(0, (dr - 0.26) / 0.21) * 0.75, G1 = G0.map((c, i) => c + (D0[i] - c) * f0), a0 = k * 6.28; if (dead) { if (k < 0.22) return; sc *= 0.8; }
    if (dead && (kind & 3) !== 2) { const h = 0.5 * sc; if (kind === 1) rod('stLeaf', [x, y, z], [x + 0.05 * Math.cos(a0), y + h, z + 0.05 * Math.sin(a0)], 0.011, mul(G1, 0.7), 5); for (let i = 0; i < 5; i++) leaf([x + (kind === 1 ? 0.03 * Math.cos(a0) : 0), y + 0.05 + (kind === 1 ? h * (0.3 + 0.14 * i) : 0.03 * i), z + (kind === 1 ? 0.03 * Math.sin(a0) : 0)], a0 + i * 1.3, 0.24 * sc, mul(G1, 0.7 + 0.5 * hsh(x + i, z, 105)), kind === 1 ? -1.1 : 0.05 - 0.12 * (i % 3)); return; }   // (gone: what is left of it hangs, or lies on the earth)
    if (kind === 0) { for (let i = 0; i < 7; i++) leaf([x, y + 0.02, z], a0 + i * 0.9, 0.3 * sc, mul(G1, 0.8 + 0.4 * hsh(x + i, z, 105)), 0.5 + (i % 3) * 0.3); }   // (a head of lettuce)
    else if (kind === 1) { const h = 0.95 * sc; rod('stLeaf', [x, y, z], [x, y + h, z], 0.014, mul(G1, 0.7), 5); for (let i = 0; i < 7; i++) leaf([x, y + h * (0.2 + i * 0.12), z], a0 + i * 2.4, 0.28 * sc, G1, 0.2); for (let i = 0; i < 3; i++) if (hsh(x * 3 + i, z, 106) < 0.6) B.geo('stLeaf', sphG(8), M4(x + Math.cos(a0 + i * 2) * 0.1, y + h * (0.45 + i * 0.15), z + Math.sin(a0 + i * 2) * 0.1, 0, 0, 0, 0.045), { tint: tm(lin('#c8402a')) }); }   // (tomatoes)
    else if (kind === 2) { for (let i = 0; i < 6; i++) { const a = a0 + i * 1.05, h = 0.8 * sc * (0.8 + 0.3 * hsh(x, z + i, 107)); quad('stLeaf', [[x + Math.cos(a) * 0.03, y, z + Math.sin(a) * 0.03], [x + Math.cos(a) * 0.05 - Math.sin(a) * 0.015, y + h * 0.6, z + Math.sin(a) * 0.05 + Math.cos(a) * 0.015], [x + Math.cos(a) * 0.17, y + h, z + Math.sin(a) * 0.17], [x + Math.cos(a) * 0.05 + Math.sin(a) * 0.015, y + h * 0.6, z + Math.sin(a) * 0.05 - Math.cos(a) * 0.015]], [Math.cos(a), 0.4, Math.sin(a)], [[0, 0], [1, 0], [1, 1], [0, 1]], [mul(G1, 0.5), G1, mul(lin('#d8c46a'), 1), G1]); } }   // (corn in blade)
    else for (let i = 0; i < 9; i++) leaf([x, y + 0.05 + 0.05 * (i % 4), z], a0 + i * 2.4, (0.18 + 0.12 * (i % 3)) * sc, mul(G1, 0.85 + 0.3 * hsh(x, z + i, 108)), 0.7);
  }

  // ---- the shuttle in the hangar, along (ax), its tail with the steps up to its roof at +u
  function shuttle(w, x, z, ax, n) {
    const S = ax === 'x' ? { ax, at: z, n: 1 } : { ax, at: x, n: 1 }, m = ax === 'x' ? x : z, Q = (u) => m + u * n, sb = (u0, y0, d0, u1, y1, d1) => sstop(w, S, Math.min(Q(u0), Q(u1)), y0, d0, Math.max(Q(u0), Q(u1)), y1, d1), sc = (u0, y0, d0, u1, y1, d1, mk, c, t, s) => scham(S, Math.min(Q(u0), Q(u1)), y0, d0, Math.max(Q(u0), Q(u1)), y1, d1, mk, c, t, s), W2 = 1.7, top = 3.15;
    sb(-4.2, 0, -W2, 4.5, top, W2); sb(-4.5, 0, -1.5, -4.2, top - 0.2, 1.5); for (const [u, e, t, d] of [[-4.95, -4.5, 2.8, 1.55], [-5.4, -4.95, 2.5, 1.43], [-5.9, -5.4, 2.1, 1.26], [-6.4, -5.9, 1.75, 1.1], [-7.0, -6.4, 1.32, 0.8]]) sb(u, 0, -d, e, t, d);   // (its nose, narrower and lower toward its end)
    for (const s of [-1, 1]) sb(-0.2, 0, s * W2, 4.3, 1.15, s * (W2 + 2.3)), sb(2.4, 1.15, s * (W2 + 2.16), 4.3, 2.1, s * (W2 + 2.32)), sc(-0.12, 0, s * W2 * 0.96, 4.24, 0.95, s * (W2 + 2.24), 'stDark', 0.14, GREY);
    // (the body: a hull of white over a belly of black tiles; its skids)
    sc(-4.5, 1.05, -W2, 4.5, top, W2, 'stHull', 0.32, WHITE, 3); sc(-4.7, 0.5, -W2 * 0.94, 4.45, 1.1, W2 * 0.94, 'stDark', 0.2, DIM); for (const u of [-3.4, 3.2]) for (const s of [-1, 1]) { sc(u - 0.5, 0, s * 1.25 - 0.14, u + 0.5, 0.12, s * 1.25 + 0.14, 'stDark', 0.03, WHITE); rod('stSteel', PT(S, Q(u), 0.1, s * 1.25), PT(S, Q(u), 0.7, s * 1.05), 0.07); }
    // (the nose, in three faces up to the cabin's glass)
    const pr = [[-4.5, top, 1.7], [-5.4, 2.5, 1.45], [-6.4, 1.72, 1.12], [-7.0, 1.2, 0.62]], lo = [[-4.5, 0.8, 1.6], [-5.4, 0.72, 1.4], [-6.4, 0.72, 1.05], [-7.0, 0.85, 0.6]]; for (let i = 0; i < 3; i++) { const a = pr[i], b = pr[i + 1], c = lo[i], d = lo[i + 1], g = i === 0, T = g ? [0.03, 0.04, 0.055] : WHITE, mk = g ? 'stBlack' : 'stHull', sl = Math.atan2(a[1] - b[1], a[0] - b[0]); quad(mk, [PT(S, Q(a[0]), a[1], -a[2]), PT(S, Q(a[0]), a[1], a[2]), PT(S, Q(b[0]), b[1], b[2]), PT(S, Q(b[0]), b[1], -b[2])], NR(S, -Math.sin(sl) * n, Math.cos(sl), 0), tile(0, 0, 1, 0.5, 1), T); for (const s of [-1, 1]) quad('stHull', [PT(S, Q(a[0]), a[1], s * a[2]), PT(S, Q(c[0]), c[1], s * c[2]), PT(S, Q(d[0]), d[1], s * d[2]), PT(S, Q(b[0]), b[1], s * b[2])], NR(S, -0.25 * n, 0.1, s), tile(0, 0, 1, 0.8, 1.5), i === 2 ? DIM : WHITE); quad('stDark', [PT(S, Q(c[0]), c[1], -c[2]), PT(S, Q(c[0]), c[1], c[2]), PT(S, Q(d[0]), d[1], d[2]), PT(S, Q(d[0]), d[1], -d[2])], [0, -1, 0], tile(0, 0, 1, 1, 1), DIM); }
    { const a = pr[3], c = lo[3]; quad('stBlack', [PT(S, Q(a[0]), a[1], -a[2]), PT(S, Q(a[0]), a[1], a[2]), PT(S, Q(c[0]), c[1], c[2]), PT(S, Q(c[0]), c[1], -c[2])], NR(S, -n, 0, 0), tile(0, 0, 1, 1, 1), DIM); } for (const s of [-0.5, 0.5]) { const a = PT(S, Q(-4.52), top + 0.01, s * 0.98), b = PT(S, Q(-5.42), 2.51, s * 0.86); rod('stPlain', a, b, 0.045, WHITE, 6); }
    // (wings, their edges orange; the engines; a door in each flank, a stripe, its number)
    for (const s of [-1, 1]) { sc(-0.2, 0.9, s * W2 * 0.96, 4.3, 1.12, s * (W2 + 2.3), 'stHull', 0.06, WHITE, 3); sc(-0.28, 0.94, s * (W2 + 0.1), -0.16, 1.08, s * (W2 + 2.26), 'stPlain', 0.03, lin('#e88a2e')); sc(2.4, 0.1, s * (W2 + 2.18), 4.3, 2.1, s * (W2 + 2.32), 'stHull', 0.05, WHITE, 3); sc(1.0, 0, s * (W2 + 1.3), 1.5, 0.9, s * (W2 + 1.6), 'stDark', 0.04, GREY); const f = { ax: S.ax, at: S.at + s * (W2 + 0.004), n: s }; sbox(f, Math.min(Q(-4.1), Q(4.4)), 1.62, 0, Math.max(Q(-4.1), Q(4.4)), 1.74, 0.006, 'stPlain', lin('#e88a2e')); sbox(f, Math.min(Q(-2.9), Q(-1.7)), 1.12, 0, Math.max(Q(-2.9), Q(-1.7)), 2.75, 0.03, 'stPlain', GREY); sbox(f, Math.min(Q(-2.5), Q(-2.1)), 2.1, 0.03, Math.max(Q(-2.5), Q(-2.1)), 2.5, 0.036, 'stBlack', DIM); splane(f, m - 0.2, 1.95, m + 1.8, 2.75, 0.008, 'stSign', cellUV(27), WHITE);
      const e0 = PT(S, Q(4.45), 2.0, s * 0.85), e1 = PT(S, Q(5.0), 2.0, s * 0.85); rod('stDark', e0, e1, 0.5, WHITE, 20); rod('stSteel', PT(S, Q(4.98), 2.0, s * 0.85), PT(S, Q(5.1), 2.0, s * 0.85), 0.56, WHITE, 20); rod('stLamp', PT(S, Q(5.08), 2.0, s * 0.85), PT(S, Q(5.105), 2.0, s * 0.85), 0.36, [0.02, 0.022, 0.03], 16, true); }
    for (const s of [-1, 1]) { const f = { ax: S.ax, at: S.at + s * W2, n: s }; for (const [u, k, d] of [[-3.3, 'run', 1.5], [-0.9, 'leak', 1.3], [1.7, 'run', 2.1], [3.4, 'leak', 1.4]]) wdec(f, Q(u), 1.2, d, 1.6, k, u > 0, 0.01); } for (const [u, k] of [[-2.6, 'drift'], [0.4, 'ring'], [2.6, 'grit']]) { const p = PT(S, Q(u), 0, 0.3); hdec(p[0], top + 0.004, p[2], 2.2, k, u, 1); }
    sb(4.5, 1.35, -1.45, 5.1, 2.62, 1.45);
    // (the steps, on wheels, behind the tail between the engines' height and the roof)
    { const N = 10, r = (top + 0.0) / N, u0 = 5.1; sb(4.5, top - 0.14, -0.8, u0, top, 0.8); sc(4.45, top - 0.14, -0.8, u0, top, 0.8, 'stDark', 0.02, WHITE); for (let i = 0; i < N - 1; i++) { const y = top - r * (i + 1), a = u0 + i * 0.5, b = a + 0.5; sb(a, 0, -0.8, b, y, 0.8); sc(a, y - 0.07, -0.8, b, y, 0.8, 'stDark', 0.015, WHITE); sc(b - 0.06, y - 0.03, -0.8, b + 0.005, y + 0.004, 0.8, 'stPlain', 0.005, lin('#e88a2e')); for (const s of [-1, 1]) sc(a, 0.12, s * 0.74, b, y - 0.06, s * 0.8, 'stPlain', 0.01, GREY); } }
  }

  // ---- a gallery along a side of a high room, five metres up, steps down from it along its rail
  const GY = 5.2, GW = 3.6;
  function gallery(w, P, R, s, occ, doors) {
    const S = sideOf(R, s), a = S.a0, b = S.a1, th = 0.28, N = 17, r = GY / N, D0 = GW, D1 = GW + 1.7, bad = doors.filter((q) => q.S === s).map((q) => [q.u0 - 1.2, q.u1 + 1.2]); let best = null, LEN = 9, LD = 1;   // (LD, its landing: a whole number of treads, so that every metre of the grid climbs two of them)
    // (first well clear of its ends and of the ways in, then as near to them as there is room)
    for (const [e0, m, l] of [[3, 0, 1.5], [1, 0.7, 1.5], [0, 0.7, 1], [0, 1.2, 1]]) for (const dir of hsh(a, S.at, 121) < 0.5 ? [1, -1] : [-1, 1]) for (let u = Math.ceil(a) + e0, L0 = LEN = best ? LEN : l + (N - 1) * 0.5; L0 && u + LEN <= b - e0 && !best; u++) { if (bad.some(([p, q]) => u < q - m && u + LEN > p + m)) continue; const p = PT(S, u, 0, D0 + 0.05), e = PT(S, u + LEN, 0, D1 + (m ? 0.2 : 1.3)); if (!occ.free(Math.min(p[0], e[0]), Math.min(p[2], e[2]), Math.max(p[0], e[0]), Math.max(p[2], e[2]))) continue; best = { u, dir }; LD = l; }
    if (!best) return false; const { u, dir } = best, top0 = dir > 0 ? u : u + LEN - LD, top1 = top0 + LD;
    sstop(w, S, a, GY - th, 0, b, GY, GW); { const p = PT(S, a, 0, 0), e = PT(S, b, 0, GW), X0 = Math.min(p[0], e[0]), Z0 = Math.min(p[2], e[2]), X1 = Math.max(p[0], e[0]), Z1 = Math.max(p[2], e[2]); flq('stGrate', X0, Z0, X1, Z1, GY, 1, WHITE); clq('stCeil', X0, Z0, X1, Z1, GY - th, 2.4, mul(WHITE, 0.8)); } scham(S, a, GY - th - 0.06, GW - 0.16, b, GY + 0.03, GW + 0.02, 'stPlain', 0.03, WHITE); lampS(S, a + 0.3, GY - th - 0.075, GW - 0.12, b - 0.3, GY - th - 0.06, GW - 0.04, mul(LAMP, 0.8));
    // the rail, open where the steps come up
    const rail = (p, q, d0, d1, y) => { if (q - p < 0.1 || d1 - d0 < 0.05) return; void y; w.openWork(sstop(w, S, p, GY, d0, q, GY + 1.05, d1)); }, bars = (p, q) => { const n = Math.max(1, Math.round((q - p) / 1.5)); for (let i = 0; i <= n; i++) { const v = p + (q - p) * i / n; rod('stSteel', PT(S, v, GY, GW - 0.06), PT(S, v, GY + 1.02, GW - 0.06), 0.022); } for (const y of [0.35, 0.68]) rod('stSteel', PT(S, p, GY + y, GW - 0.06), PT(S, q, GY + y, GW - 0.06), 0.014); rod('stPlain', PT(S, p, GY + 1.03, GW - 0.06), PT(S, q, GY + 1.03, GW - 0.06), 0.032, lin('#e88a2e')); };
    const g0 = dir > 0 ? top0 : top1 - 1.7, g1 = g0 + 1.7; for (const [p, q] of [[a, g0], [g1, b]]) { rail(p, q, GW - 0.1, GW - 0.02); if (q - p > 0.1) bars(p, q); }
    // the steps: a landing at the gallery's height, then down
    sstop(w, S, top0, 0, D0, top1, GY, D1); scham(S, top0, GY - 0.12, D0, top1, GY, D1, 'stDark', 0.02, WHITE); scham(S, top0, 0, D0 + 0.05, top1, GY - 0.12, D1 - 0.04, 'stPanel', 0.03, mul(WHITE, 0.85), 2.4);
    for (let i = 1; i < N; i++) { const y = GY - r * i, p = dir > 0 ? top1 + (i - 1) * 0.5 : top0 - i * 0.5; sstop(w, S, p, 0, D0, p + 0.5, y, D1); scham(S, p, y - 0.07, D0, p + 0.5, y, D1, 'stDark', 0.015, WHITE); const e = dir > 0 ? p + 0.45 : p - 0.005; scham(S, e, y - 0.03, D0, e + 0.055, y + 0.004, D1, 'stPlain', 0.005, lin('#e88a2e')); sbox(S, p, 0, D0 + 0.04, p + 0.5, y - 0.06, D1 - 0.04, 'stPlain', GREY); }
    { const hx = dir > 0 ? top1 : top0, e = dir > 0 ? u + LEN : u, y1 = r; rail(top0, top1, D1 - 0.06, D1); rod('stPlain', PT(S, hx, GY + 1.0, D1 - 0.03), PT(S, e, y1 + 1.0, D1 - 0.03), 0.03, lin('#e88a2e')); rod('stPlain', PT(S, top0, GY + 1.0, D1 - 0.03), PT(S, top1, GY + 1.0, D1 - 0.03), 0.03, lin('#e88a2e')); const n = 6; for (let i = 0; i <= n; i++) { const v = hx + (e - hx) * i / n, y = GY + (y1 - GY) * i / n; rod('stSteel', PT(S, v, y - 0.05, D1 - 0.03), PT(S, v, y + 1.0, D1 - 0.03), 0.02); } const bk = dir > 0 ? top0 : top1; w.openWork(sstop(w, S, Math.min(bk, bk - dir * -0.08), GY, D0, Math.max(bk, bk - dir * -0.08), GY + 1.05, D1)); for (const y of [0.35, 0.68, 1.0]) rod(y === 1 ? 'stPlain' : 'stSteel', PT(S, bk + dir * 0.04, GY + y, D0), PT(S, bk + dir * 0.04, GY + y, D1), y === 1 ? 0.03 : 0.014, y === 1 ? lin('#e88a2e') : WHITE); }
    // posts under its edge, clear of the ways in and of the steps
    for (let v = a + 3.5; v < b - 2; v += 6) { if (bad.some(([p, q]) => v > p && v < q) || (v > u - 0.6 && v < u + LEN + 0.6)) continue; const p = PT(S, v, 0, GW - 0.35); cham('stPlain', p[0] - 0.2, 0, p[2] - 0.2, p[0] + 0.2, GY - th, p[2] + 0.2, 0.05, WHITE); cham('stDark', p[0] - 0.26, 0, p[2] - 0.26, p[0] + 0.26, 0.3, p[2] + 0.26, 0.03, WHITE); solidBox(w, p[0] - 0.2, 0, p[2] - 0.2, p[0] + 0.2, GY - th, p[2] + 0.2); occ.mark(p[0] - 0.5, p[2] - 0.5, p[0] + 0.5, p[2] + 0.5, 2); }
    const p = PT(S, u - 1, 0, 0), e = PT(S, u + LEN + 1, 0, D1 + 0.6); occ.mark(Math.min(p[0], e[0]), Math.min(p[2], e[2]), Math.max(p[0], e[0]), Math.max(p[2], e[2]), 2);
    { const p2 = PT(S, a + 1, 0, 0.6), e2 = PT(S, b - 1, 0, GW - 0.7); w.platTops.push({ x0: Math.min(p2[0], e2[0]), x1: Math.max(p2[0], e2[0]), z0: Math.min(p2[2], e2[2]), z1: Math.max(p2[2], e2[2]), cx: (p2[0] + e2[0]) / 2, cz: (p2[2] + e2[2]) / 2, y: GY }); }
    return true;
  }

  // ---- the floor of glass: the planet under it
  function glassFloor(w, h) { const [x0, z0, x1, z1] = h, n = Math.round((x1 - x0) / 2.5), s = (x1 - x0) / n; for (let i = 0; i <= n; i++) { const a = x0 + i * s, b = z0 + i * (z1 - z0) / n, k = i === 0 || i === n ? 0.16 : 0.07; cham('stPlain', a - k, -0.22, z0 - 0.1, a + k, i === 0 || i === n ? 0.012 : 0.002, z1 + 0.1, 0.01, GREY); cham('stPlain', x0 - 0.1, -0.22, b - k, x1 + 0.1, i === 0 || i === n ? 0.012 : 0.002, b + k, 0.01, GREY); } for (const [a, b, c, d] of [[x0 - 0.02, z0, x0 + 0.1, z1], [x1 - 0.1, z0, x1 + 0.02, z1], [x0, z0 - 0.02, x1, z0 + 0.1], [x0, z1 - 0.1, x1, z1 + 0.02]]) lamp(a, 0.012, b, c, 0.018, d, mul(lin(ACC.hub), 1.4)); glassQ(w, [[x0, -0.006, z0], [x1, -0.006, z0], [x1, -0.006, z1], [x0, -0.006, z1]], [0, 1, 0]);
    // (the hole's sides, down to the hull)
    for (const [p, q, nn] of [[[x0, z0], [x1, z0], [0, 0, 1]], [[x0, z1], [x1, z1], [0, 0, -1]], [[x0, z0], [x0, z1], [1, 0, 0]], [[x1, z0], [x1, z1], [-1, 0, 0]]]) quad('stDark', [[p[0], -1.2, p[1]], [q[0], -1.2, q[1]], [q[0], 0, q[1]], [p[0], 0, p[1]]], nn, tile(0, 0, 8, 1, 2), GREY);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = hsh(x0 + i, z0 + j, 283); if (k < 0.62) hdec(x0 + (i + 0.5) * s, 0.001, z0 + (j + 0.5) * s, s * 0.98, 'scratch', ((k * 40) | 0) * PI / 2, 1); } }
  // (what turns over it: the planet in light, a ring of the station's way round it)
  let holoM = null; function holo(w, x, y, z, r) {
    w.deferred.push((grp) => {
      if (!holoM) holoM = new THREE.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true, fog: false, name: 'stHolo' });
      const g = new THREE.Group(), a = new THREE.Mesh(gk('holo', () => new THREE.IcosahedronGeometry(1, 3)), holoM), t = new THREE.Mesh(gk('holoR', () => { const q = new THREE.TorusGeometry(1.42, 0.012, 4, 90); q.rotateX(PI / 2 + 0.35); return q; }), holoM); a.scale.setScalar(r); t.scale.setScalar(r); g.add(a, t); g.position.set(x, y, z); g.name = 'stHolo'; for (const m of [a, t]) { m.castShadow = m.receiveShadow = false; } a.onBeforeRender = () => { const s = performance.now() / 1000; a.rotation.y = s * 0.12; t.rotation.y = s * 0.3; }; grp.add(g);
    });
  }
  let tankM = null; function tanksDone(w) { const L = w._stTank; delete w._stTank; if (!L || !L.length) return; w.deferred.push((grp) => { if (!tankM) tankM = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.2, name: 'stTank' }); const Bt = new G.Batch(); for (const [x, y, z, r, h, c] of L) Bt.geo('t', tubG(28), M4(x, y + h / 2, z, 0, 0, 0, r, h, r), { tint: c }); for (const m of Bt.build({ t: tankM, wall: tankM }, grp, false, null)) { m.castShadow = false; m.name = 'stTank'; m.renderOrder = 1; } }); }

  // ================================================================ each room furnished by its kind
  function dress(w, rng, occ, P, R) {
    const l = R.lum, W0 = R.x1 - R.x0, D0 = R.z1 - R.z0, ax = W0 >= D0 ? 'x' : 'z', cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2, K = R.kind, h = R.h, doors = []; LUM = K === 'live' ? [l * 1.02, l * 0.98, l * 0.9] : [l, l, l];
    for (const s of ST.sides) for (const [u0, u1, , q] of ST.opens(P, R, s)) { doors.push({ S: s, u0, u1, q }); const S = sideOf(R, s), a = PT(S, u0 - 0.5, 0, 0), b = PT(S, u1 + 0.5, 0, K === 'hub' || K === 'spine' ? 3 : 3.6); occ.mark(Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2]), 2); }
    // (from each way in to the room's middle, three metres kept open: straight in, then across)
    const lane = (x0, z0, x1, z1) => occ.mark(Math.min(x0, x1) - 1.5, Math.min(z0, z1) - 1.5, Math.max(x0, x1) + 1.5, Math.max(z0, z1) + 1.5, 2);
    if (!R.tube && !['gate', 'dock'].includes(K)) { let mx = cx, mz = cz; if (K === 'power') { mx = cx + 4.2; mz = cz + 4.2; lane(cx - 4.2, cz - 4.2, cx + 4.2, cz - 4.2); lane(cx - 4.2, cz - 4.2, cx - 4.2, cz + 4.2); lane(cx - 4.2, cz + 4.2, cx + 4.2, cz + 4.2); lane(cx + 4.2, cz - 4.2, cx + 4.2, cz + 4.2); }
      if (K === 'hangar') { if (ax === 'z') mx = R.x0 + (P.mid[0].x0 > R.x0 ? W0 - 4 : 4); else mz = R.z0 + 4; }
      for (const q of doors) { const m = (q.u0 + q.u1) / 2; if (q.S === 'N' || q.S === 'S') { lane(m, q.S === 'N' ? R.z0 : R.z1, m, mz); lane(m, mz, mx, mz); } else { lane(q.S === 'W' ? R.x0 : R.x1, m, mx, m); lane(mx, m, mx, mz); } } }
    // a place of fw by fd on whole metres, m of floor kept round it; at the walls: up against one of them
    const spot = (fw, fd, m, n) => { for (let i = 0; i < (n || 30); i++) { const x0 = rng.int(R.x0 + 1, Math.max(R.x0 + 1, R.x1 - fw - 1)), z0 = rng.int(R.z0 + 1, Math.max(R.z0 + 1, R.z1 - fd - 1)); if (x0 + fw > R.x1 - 0.9 || z0 + fd > R.z1 - 0.9) continue; const a = x0 - m, b = z0 - m, c = x0 + fw + m, d = z0 + fd + m; if (!occ.free(Math.max(R.x0, a), Math.max(R.z0, b), Math.min(R.x1, c), Math.min(R.z1, d))) continue; occ.mark(x0, z0, x0 + fw, z0 + fd, 2); return { x: x0 + fw / 2, z: z0 + fd / 2, x0, z0, x1: x0 + fw, z1: z0 + fd }; } return null; };
    const some = (n, fw, fd, m, fn) => { for (let i = 0; i < n; i++) { const q = spot(fw, fd, m); if (q) fn(q, i); } }, PR = G.Props;
    const crates = (n) => some(n, 2, 2, 1, (q) => { PR.crate(w, q.x - 0.4, q.z - 0.35, 0, rng); if (rng.chance(0.6)) PR.crate(w, q.x + 0.55, q.z + 0.5, 0, rng, rng.range(0.6, 0.75)); }), bottles = (n) => some(n, 2, 1, 1, (q) => { PR.barrel(w, q.x - 0.45, q.z, 0, rng, rng.chance(0.6)); if (rng.chance(0.5)) PR.barrel(w, q.x + 0.5, q.z + 0.05, 0, rng, rng.chance(0.3)); }), bins = (n) => some(n, 1, 1, 1, (q) => PR.urn(w, q.x, q.z, 0, rng));
    if (K === 'lab') { const L = ax === 'x' ? [5, 2] : [2, 5]; some(rng.int(2, 3), L[0], L[1], 1.6, (q) => IT.bench(w, q.x, q.z, ax, 4.6)); const col = rng.pick(['#3fe0c0', '#58b8ff', '#9a8aff']); some(rng.int(4, 6), 2, 2, 1.6, (q, i) => IT.tank(w, q.x, q.z, h, 0.92, lin(col), hsh(q.x, q.z, 131) + i)); some(1, ax === 'x' ? 4 : 1, ax === 'x' ? 1 : 4, 1.6, (q) => IT.desk(w, q.x, q.z, ax, 1, 3.4)); crates(1); bottles(1); bins(1); }
    else if (K === 'green') { const along = ax === 'z'; some(rng.int(3, 4), along ? 1 : 5, along ? 5 : 1, 1.5, (q) => trellis(w, q.x0, q.z0, q.x1, q.z1, h)); for (let i = 0; i < 40 && i >= 0; i++) { const n = (w._stBeds = w._stBeds || {}); n[R.id] = n[R.id] || 0; if (n[R.id] >= 7) break; const q = along ? spot(2, rng.pick([5, 6, 7]), 1.2, 3) : spot(rng.pick([5, 6, 7]), 2, 1.2, 3); if (!q) continue; n[R.id]++; const e = 0.3; IT.bed(w, q.x0 + e, q.z0 + e, q.x1 - e, q.z1 - e, hsh(q.x, q.z, 132)); } delete w._stBeds; some(rng.int(2, 3), 2, 2, 1.4, (q) => IT.tower(w, q.x, q.z, h, hsh(q.x, q.z, 133))); bottles(1); bins(1); }
    else if (K === 'hangar') { const n = rng.chance(0.5) ? 1 : -1; let q = null; for (const [L, W, e] of [[19, 9, 1], [18, 9, 1], [17, 8, 1], [17, 8, 0]]) { const fx = ax === 'x' ? L : W, fz = ax === 'x' ? W : L, C = []; for (let x0 = R.x0 + e; x0 + fx <= R.x1 - e; x0++) for (let z0 = R.z0 + e; z0 + fz <= R.z1 - e; z0++) if (occ.free(x0, z0, x0 + fx, z0 + fz)) C.push([x0, z0]); if (!C.length) continue; const [x0, z0] = C[rng.int(0, C.length - 1)]; q = { x: x0 + fx / 2, z: z0 + fz / 2 }; occ.mark(x0, z0, x0 + fx, z0 + fz, 2); break; } R.ship = !!q; if (q) { const fx = ax === 'x' ? 19 : 9, fz = ax === 'x' ? 9 : 19; R.pad = [q.x, q.z, Math.min(fx / 2, W0 / 2 - 0.3), Math.min(fz / 2, D0 / 2 - 0.3)]; } if (q) shuttle(w, ax === 'x' ? q.x - 1.5 * n : q.x, ax === 'x' ? q.z : q.z - 1.5 * n, ax, n); some(q ? rng.int(1, 2) : 3, ax === 'x' ? 11 : 3, ax === 'x' ? 3 : 11, 1.2, (p) => IT.crateBig(w, p.x0 + 0.25, p.z0 + 0.25, ax, hsh(p.x, p.z, 134))); crates(3); bottles(2); }
    else if (K === 'live') { for (const s of ST.sides) { const S = sideOf(R, s); for (let u = Math.ceil(S.a0) + 1; u < S.a1 - 3.4; u += 0.5) { const a = PT(S, u - 0.2, 0, 0), b = PT(S, u + 2.5, 0, 1.6), x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[2], b[2]), z1 = Math.max(a[2], b[2]); if (ST.clear(P, S, u - 2, u + 4.4, 1.2, 4.6) && hsh(R.x0, R.z0, 135) < 2) { if (rng.chance(0.75)) { u += 3.5; continue; } } if (!occ.free(x0, z0, x1, z1)) continue; IT.bunk(w, S, u, h); occ.mark(x0, z0, x1, z1, 2); u += rng.chance(0.65) ? 1.9 : 5; } } for (const s of ST.sides) { const S = sideOf(R, s); for (let u = Math.ceil(S.a0) + 1, k = 0; u < S.a1 - 3.6 && k < 1; u++) { const a = PT(S, u - 0.3, 0, 0), b = PT(S, u + 2.7, 0, 1.8), x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[2], b[2]), z1 = Math.max(a[2], b[2]); if (!occ.free(x0, z0, x1, z1)) continue; settee(w, S, u, 2.4); occ.mark(x0, z0, x1, z1, 2); k++; } } some(rng.int(2, 3), 4, 4, 1, (q) => IT.table(w, q.x, q.z, 0)); some(2, 4, 1, 1.6, (q) => IT.shelf(w, q.x0 + 0.05, q.z0 + 0.1, q.x1 - 0.05, q.z1 - 0.1, h)); bins(2); crates(1); }
    else if (K === 'store') { const f = ax === 'x' ? [6, 1] : [1, 6]; some(rng.int(5, 7), f[0], f[1], 1.9, (q) => IT.shelf(w, q.x0, q.z0, q.x1, q.z1, h)); crates(4); bottles(2); }
    else if (K === 'power') { IT.core(w, cx, cz, h); occ.mark(cx - 3, cz - 3, cx + 3, cz + 3, 2); some(rng.int(3, 4), 3, 2, 1.5, (q) => IT.pack(w, q.x0 + 0.1, q.z0 + 0.25, q.x1 - 0.1, q.z1 - 0.25, '#ff8a3c')); some(rng.int(2, 3), 1, 4, 1.7, (q) => IT.shelf(w, q.x0, q.z0, q.x1, q.z1, h)); bottles(2); }
    else if (K === 'hub') { const g = [rng.chance(0.85), rng.chance(0.85)]; if (!g[0] && !g[1]) g[0] = true; let up = 0; for (const [i, s] of [[0, 'W'], [1, 'E']]) if (g[i] && gallery(w, P, R, s, occ, doors)) up++; if (!up) for (const s of ['E', 'W']) if (!up && gallery(w, P, R, s, occ, doors)) up++; for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = cx + a * 8, z = cz + b * 8; if (!occ.free(x - 1, z - 1, x + 1, z + 1)) continue; column(w, x, z, 0, h, 0.8); occ.mark(x - 1, z - 1, x + 1, z + 1, 2); } some(3, 3, 1, 1.6, (q) => IT.desk(w, q.x, q.z, 'x', 1, 2.8)); some(3, 1, 4, 1.6, (q) => IT.pack(w, q.x0 + 0.05, q.z0, q.x1 - 0.05, q.z1, '#5aa2ff')); some(2, 5, 2, 1.6, (q) => IT.bed(w, q.x0 + 0.3, q.z0 + 0.3, q.x1 - 0.3, q.z1 - 0.3, hsh(q.x, q.z, 136))); crates(2); bottles(1); }
    else if (K === 'ring') { const f = ax === 'x' ? [5, 1] : [1, 5]; some(2, f[0], f[1], 1.7, (q) => IT.pack(w, q.x0, q.z0 + 0.0, q.x1, q.z1, '#5aa2ff')); some(1, 2, 2, 1.6, (q) => column(w, q.x, q.z, 0, h, 0.7)); some(ax === 'x' ? 2 : 1, ax === 'x' ? 5 : 2, ax === 'x' ? 2 : 5, 1.6, (q) => IT.bed(w, q.x0 + 0.3, q.z0 + 0.3, q.x1 - 0.3, q.z1 - 0.3, hsh(q.x, q.z, 137))); some(1, f[0] > 1 ? 3 : 1, f[1] > 1 ? 3 : 1, 1.6, (q) => IT.desk(w, q.x, q.z, ax, 1, 2.8)); crates(1); bottles(1); }
    else if (K === 'spine') { { const s = rng.chance(0.5) ? 'W' : 'E'; if (!gallery(w, P, R, s, occ, doors)) gallery(w, P, R, s === 'W' ? 'E' : 'W', occ, doors); } for (let z = R.z0 + 8; z < R.z1 - 6; z += 9) for (const a of [-1, 1]) { const x = cx + a * 4.5; if (!occ.free(x - 1, z - 1, x + 1, z + 1)) continue; column(w, x, z, 0, h, 0.7); occ.mark(x - 1, z - 1, x + 1, z + 1, 2); } some(4, 1, 4, 1.6, (q) => IT.pack(w, q.x0 + 0.05, q.z0, q.x1 - 0.05, q.z1, '#5aa2ff')); some(3, 2, 5, 1.5, (q) => IT.bed(w, q.x0 + 0.3, q.z0 + 0.3, q.x1 - 0.3, q.z1 - 0.3, hsh(q.x, q.z, 138))); some(2, 3, 1, 1.6, (q) => IT.desk(w, q.x, q.z, 'x', 1, 2.8)); crates(3); bottles(2); }
    else if (K === 'gate') { some(4, 4, 1, 1.4, (q) => IT.pack(w, q.x0, q.z0 + 0.05, q.x1, q.z1 - 0.05, '#5aa2ff')); some(2, 3, 1, 1.4, (q) => IT.desk(w, q.x, q.z, 'x', -1, 2.8)); crates(3); bins(1); }
    else if (K === 'dock') { crates(3); bottles(1); some(2, 1, 4, 1.4, (q) => IT.pack(w, q.x0 + 0.05, q.z0, q.x1 - 0.05, q.z1, '#5aa2ff')); bins(1); }
    finery(w, R); LUM = [1, 1, 1];
  }

  // ================================================================ what was let fall, and what came down: all of it flat on the floor or no higher than a hand,
  // where nothing stands, most of it along the walls. side: only so near a wall (a hall that is fought over keeps its floor clean)
  const FALL = {
    board(x, z, a, k) { const c = Math.cos(a), s = Math.sin(a), pc = (u0, v0, u1, v1, y) => { const q = (u, v) => [x + u * c - v * s, y, z + u * s + v * c], uv = [[u0 / 2.4, v0 / 2.4], [u1 / 2.4, v0 / 2.4], [u1 / 2.4, v1 / 2.4], [u0 / 2.4, v1 / 2.4]], L = [q(u0, v0), q(u1, v0), q(u1, v1), q(u0, v1)], lo = L.map((p) => [p[0], y - 0.024, p[2]]); quad('stCeil', L, [0, 1, 0], uv, mul(WHITE, 0.95)); for (let i = 0; i < 4; i++) { const p = L[i], e = L[(i + 1) % 4], n = [e[2] - p[2], 0, p[0] - e[0]], l = Math.hypot(n[0], n[2]) || 1, o = (p[0] + e[0]) / 2 - x, r = (p[2] + e[2]) / 2 - z, g = n[0] * o + n[2] * r < 0 ? -1 : 1; quad('stPlain', [lo[i], lo[(i + 1) % 4], e, p], [n[0] / l * g, 0, n[2] / l * g], [[0, 0], [0.5, 0], [0.5, 0.02], [0, 0.02]], GREY); } };
      if (k < 0.5) pc(-0.58, -0.28, 0.58, 0.28, 0.027); else { pc(-0.6, -0.28, 0.06, 0.28, 0.027); pc(0.16, -0.24, 0.62, 0.30, 0.05); } hdec(x + 0.25 * c, 0.012, z + 0.25 * s, 1.7, 'grit', a * 3, 1); if (k > 0.3) rod('stSteel', [x - 0.7 * s, 0.02, z + 0.7 * c], [x - 0.7 * s + 1.0 * Math.cos(a + 0.3), 0.02, z + 0.7 * c + 1.0 * Math.sin(a + 0.3)], 0.014, GREY, 5); },
    coil(x, z, a, k) { const L = [], n = 15, T = 1.4 + k; for (let i = 0; i <= n; i++) { const f = i / n, t = a + f * T * 6.283, r = 0.16 + 0.03 * Math.sin(i * 2.1) + (f > 0.8 ? (f - 0.8) * 2.6 : 0); L.push([x + Math.cos(t) * r, 0.014 + 0.016 * Math.min(1, f * T) * (f > 0.8 ? (1 - f) * 5 : 1), z + Math.sin(t) * r]); } cable(L, 0.012, k); },
    line(x, z, a, k) { const L = []; for (let i = 0; i <= 8; i++) { const u = (i / 8 - 0.5) * (1.4 + k), v = 0.16 * Math.sin(i * 1.3 + k * 6); L.push([x + u * Math.cos(a) - v * Math.sin(a), 0.013, z + u * Math.sin(a) + v * Math.cos(a)]); } cable(L, 0.012, (k * 3.7) % 1); },
    lid(x, z, a, k) { const c = Math.cos(a), s = Math.sin(a); rod('stPlain', [x - c * 0.5, 0.03, z - s * 0.5], [x + c * 0.5, 0.03, z + s * 0.5], 0.03, mul(WHITE, 0.9), 7); hdec(x, 0.012, z, 1.1, 'chips', k * 8, 1); },
    cup(x, z, a, k) { const c = Math.cos(a) * 0.06, s = Math.sin(a) * 0.06; rod('stPlain', [x - c, 0.042, z - s], [x + c, 0.042, z + s], 0.042, lin(['#b9b2a0', '#3f6f94', '#b04a3a'][(k * 3) | 0]), 10); hdec(x + c * 5, 0.012, z + s * 5, 0.7, 'ring', k * 6, 1); },
    pouch(x, z, a, k) { const c = lin(['#4c6f92', '#d98a34', '#77756a', '#5d6f7e'][(k * 4) | 0]), w = 0.17 + 0.05 * k; cham('stPlain', x - w, 0.004, z - 0.12, x + w, 0.1, z + 0.12, 0.022, c); box('stDark', x - w - 0.004, 0.06, z - 0.124, x + w + 0.004, 0.068, z + 0.124, GREY); for (const e of [-0.5, 0.5]) box('stSteel', x + w * e - 0.014, 0.045, z + 0.118, x + w * e + 0.014, 0.084, z + 0.128, GREY); void a; },
    tool(x, z, a, k) { const c = Math.cos(a), s = Math.sin(a), P = (u, v) => [x + u * c - v * s, 0.016, z + u * s + v * c]; rod('stSteel', P(-0.13, 0), P(0.06, 0), 0.01, WHITE, 6); rod('stPlain', P(0.05, 0), P(0.17, 0), 0.016, lin(k < 0.5 ? '#c23b2e' : '#2c3238'), 7); rod('stSteel', P(-0.05, 0.1), P(0.14, 0.13), 0.012, GREY, 6); rod('stSteel', P(0.13, 0.1), P(0.16, 0.165), 0.018, GREY, 6); },
    paper(x, z, a, k) { hdec(x, 0.012, z, 0.9 + 0.5 * k, k * 7 % 1 < 0.5 ? 'paper' : 'paper2', a, 1); }, ring(x, z, a, k) { hdec(x, 0.011, z, 1.4 + 1.2 * k, 'ring', a, 1); }, scuff(x, z, a, k) { hdec(x, 0.011, z, 1.5 + 0.9 * k, 'scuff', a, 1); }, chips(x, z, a, k) { hdec(x, 0.012, z, 0.8 + 0.5 * k, 'chips', a, 1); },
  };
  const LIES = ['paper', 'line', 'ring', 'pouch', 'paper', 'scuff', 'tool', 'cup', 'chips', 'coil', 'paper', 'lid', 'ring', 'scuff', 'pouch'], FLATS = new Set(['paper', 'ring', 'scuff', 'chips']);
  function litter(w, P, side) {
    const D = w._stDrop || []; delete w._stDrop; if (w.batch === SILENT) return; const clear = (x, z, r) => w.boxFree(x - r, 0.03, z - r, x + r, 0.9, z + r), shut = (P.block || []);
    const fits = (R, x, z, r) => x > R.x0 + r && x < R.x1 - r && z > R.z0 + r && z < R.z1 - r && !shut.some((q) => x > q[0] - 1 && x < q[2] + 1 && z > q[1] - 2 && z < q[3] + 2) && !(w.stHole && x > w.stHole[0] - r && x < w.stHole[2] + r && z > w.stHole[1] - r && z < w.stHole[3] + r) && clear(x, z, r * 0.7);
    inB(w, () => {
      for (const [x, z, kind, k] of D) { const R = P.rooms.find((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1); if (!R) continue; LUM = [R.lum, R.lum, R.lum]; const near = Math.min(x - R.x0, R.x1 - x, z - R.z0, R.z1 - z); if (side && near > side) continue; for (let i = 0; i < 4; i++) { const a = k * 9 + i * 1.7, px = x + Math.cos(a) * 0.5 * (i ? 1 : 0.4), pz = z + Math.sin(a) * 0.5 * (i ? 1 : 0.4); if (!fits(R, px, pz, 0.7)) continue; FALL[kind ? 'ring' : 'board'](px, pz, a, k); break; } }
      for (const R of P.rooms) {
        LUM = [R.lum, R.lum, R.lum]; const W = R.x1 - R.x0, Z = R.z1 - R.z0, n = Math.round(side ? (W + Z) / 5 : W * Z / 15 + 3);
        for (let i = 0; i < n; i++) { const k1 = hsh(R.x0 + i * 3, R.z0, 291), k2 = hsh(R.x0, R.z0 + i * 3, 292), k3 = hsh(R.x1 + i, R.z1, 293), e = side || k3 < 0.66 ? 0.45 + Math.abs(k2 - 0.5) * 1.6 : 0, per = k1 * 2 * (W + Z); let x = R.x0 + k1 * W, z = R.z0 + k2 * Z; if (e) { if (per < W) { x = R.x0 + per; z = R.z0 + e; } else if (per < W * 2) { x = R.x0 + per - W; z = R.z1 - e; } else if (per < W * 2 + Z) { x = R.x0 + e; z = R.z0 + per - W * 2; } else { x = R.x1 - e; z = R.z0 + per - W * 2 - Z; } }
          let t = LIES[(k3 * 977 | 0) % LIES.length]; if (!e && !FLATS.has(t)) t = 'scuff'; if (!fits(R, x, z, FLATS.has(t) ? 0.5 : 0.4)) continue; FALL[t](x, z, k2 * 40, (k3 * 313) % 1); }
        // (the dust in the foot of the walls)
        for (const s of ST.sides) { const S = sideOf(R, s); for (let u = S.a0 + 0.9; u < S.a1 - 0.9; u += 1.9) { const k = hsh(u, S.at, 294); if (k > 0.5) continue; const p = PT(S, u, 0, 0.5); if (!w.boxFree(p[0] - 0.4, 0.03, p[2] - 0.4, p[0] + 0.4, 0.5, p[2] + 0.4) || shut.some((q) => p[0] > q[0] && p[0] < q[2] && p[2] > q[1] - 1 && p[2] < q[3] + 1) || ST.opens(P, R, s).some((q) => u > q[0] - 1 && u < q[1] + 1)) continue; const a = PT(S, u - 0.9, 0.0105, -0.03), b = PT(S, u + 0.9, 0.0105, -0.03), c = PT(S, u + 0.9, 0.0105, 0.7 + 0.5 * k), d = PT(S, u - 0.9, 0.0105, 0.7 + 0.5 * k); quad('stDec', [a, b, c, d], [0, 1, 0], DK('drift', k < 0.25), WHITE); } }
      }
      LUM = [1, 1, 1];
    });
  }
  // (and in the air of it)
  const dusty = (w, P) => G.Aged.motes(w, P.rooms.map((R) => [R.x0 + 0.3, 0.3, R.z0 + 0.3, R.x1 - 0.3, Math.min(R.h - 0.5, 6), R.z1 - 0.3, Math.round((R.x1 - R.x0) * (R.z1 - R.z0) * 0.2), 0.3 + 0.5 * R.lum]), '#dce6f0');

  // ================================================================ the ways out and the way in
  // fn with nothing drawn: the shared builders (the gates of every field: levelgen.js perimeter) lay their boxes and set down what else
  // counts on them, and draw into nothing. Gives what they had put off to the end of the making
  const SILENT = new Proxy({}, { get: () => noop });
  function silent(w, fn) {
    const b = w.batch, df = w.deferred, vb = w.visBoxes.length, pv = w.paved ? w.paved.length : 0, ind = w.indoor, nd = LG._noDress;
    w.batch = SILENT; w.deferred = []; w.indoor = true; LG._noDress = true;
    try { fn(); return w.deferred; } finally { w.batch = b; w.deferred = df; w.visBoxes.length = vb; if (w.paved) w.paved.length = pv; if (ind === undefined) delete w.indoor; else w.indoor = ind; LG._noDress = nd; delete w._mason; }
  }
  // a door of the locks, wd wide and h high, its foot at 0, seen from +z: two leaves that meet in a step, ribs across them, a window with a light in it
  function lockDoor(wd, h, hot) {
    const hw = wd / 2, S = { ax: 'x', at: 0, n: 1 }, c = lin(hot || ACC.hub); cham('stDark', -hw, 0, -0.12, hw, h, 0.02, 0.03, WHITE); for (const s of [-1, 1]) { const a = s > 0 ? 0.03 : -hw + 0.1, b = s > 0 ? hw - 0.1 : -0.03; cham('stPlain', a, 0.12, -0.05, b, h * 0.36, 0.1, 0.05, WHITE); cham('stPlain', a, h * 0.36 + 0.04, -0.05, b, h * 0.7, 0.1, 0.05, WHITE); cham('stPlain', a, h * 0.7 + 0.04, -0.05, b, h - 0.12, 0.1, 0.05, WHITE); const m = (a + b) / 2; box('stBlack', m - 0.42, h * 0.45, 0.1, m + 0.42, h * 0.61, 0.106, DIM); lamp(m - 0.34, h * 0.475, 0.106, m + 0.34, h * 0.585, 0.11, mul(c, 0.7)); box('stSteel', s > 0 ? 0.16 : -0.24, h * 0.16, 0.1, s > 0 ? 0.24 : -0.16, h * 0.32, 0.16, WHITE); box('stDark', a + 0.12, h * 0.8, 0.1, b - 0.12, h * 0.84, 0.115, GREY); } lampS(S, -0.012, 0.15, 0.09, 0.012, h - 0.15, 0.102, mul(c, 1.6)); void S;
  }
  // the gates of a place: the boxes and the rules of every field's, drawn as this field has them. Call .draw() once its walls stand
  function gates(w, rng, W, D, h, o) {
    const n0 = w.colliders.length, got = silent(w, () => H.perimeter(w, rng, W, D, Object.assign({ beams: 0, walls: false, stub: 0, h: Math.max(8, h + 1) }, o)));
    for (let i = n0; i < w.colliders.length; i++) { const c = w.colliders[i]; c.vis = true; c.noFire = true; if (c.surf === 'stone' || c.surf === 'wood') c.surf = 'metal'; }
    if (o && o.noSouth) for (let i = n0; i < w.colliders.length; i++) { const c = w.colliders[i]; if (c.gateFrame && c.z0 > D - 2) w.removeCollider(c); }   // (the frame at a road's south end is not drawn: nothing of it stops anyone)
    const cx = W / 2, cove = w.arrCove, ex = w.exits.slice(), top = h - 0.02;
    for (const e of ex) { stop(w, e.x - 2.5, DOOR, -12, e.x + 2.5, h + 1, 0, 'metal', { over: true }); stop(w, e.x - 4.2, DOOR, 0, e.x + 4.2, h, 1.3, 'metal', { over: true }); for (const s of [-1, 1]) { stop(w, e.x + s * 2.6, 0, 0, e.x + s * 4.2, h, 1.3); stop(w, e.x + s * 2.5, 0, 0, e.x + s * 2.6, DOOR, 1.3); } }
    if (!(o && o.noSouth)) stop(w, cx - 4.2, DOOR, D - 1.3, cx + 4.2, h, D, 'metal', { over: true }); if (!(o && o.noSouth)) for (const s of [-1, 1]) { stop(w, cx + s * 2.6, 0, D - 1.3, cx + s * 4.2, h, D); stop(w, cx + s * 2.5, 0, D - 1.3, cx + s * 2.6, DOOR, D); }
    // (the frame round a lock: two piers up to the ceiling and what is over them, a line of light round the opening)
    const frame = (x, z, n, c) => {
      const f = { ax: 'x', at: z, n }, hi = Math.min(h - 0.05, 9); for (const s of [-1, 1]) { const a = x + s * 2.5, b = x + s * 4.2; scham(f, a, 0, 0, b, hi, 1.3, 'stPlain', 0.09, WHITE); scham(f, x + s * 2.95, 0.5, 1.2, x + s * 3.85, hi - 0.9, 1.33, 'stDark', 0.03, WHITE); scham(f, a - 0.03, 0, 0.02, b + 0.04, 0.42, 1.36, 'stDark', 0.05, GREY); lampS(f, x + s * 2.56, 0.45, 1.3, x + s * 2.66, DOOR + 0.02, 1.312, mul(c, 1.8)); for (let y = 1.2; y < hi - 1.4; y += 1.15) lampS(f, x + s * 3.28, y, 1.33, x + s * 3.52, y + 0.05, 1.338, mul(c, 1.2)); }
      scham(f, x - 2.55, DOOR, 0, x + 2.55, hi, 1.24, 'stPlain', 0.07, mul(WHITE, 0.94)); if (n > 0) { scham(f, x - 2.95, DOOR + 0.3, 1.2, x + 2.95, 8.32, 1.42, 'stDark', 0.05, GREY); sbox(f, x - 2.8, DOOR + 0.42, 1.42, x + 2.8, 8.2, 1.43, 'stBlack', [0.02, 0.024, 0.032]); } lampS(f, x - 2.66, DOOR + 0.02, 1.24, x + 2.66, DOOR + 0.12, 1.312, mul(c, 1.8)); scham(f, x - 4.3, hi - 0.5, 0, x + 4.3, hi, 1.38, 'stDark', 0.06, GREY); if (hi < h - 0.1) scham(f, x - 4.2, hi, 0, x + 4.2, top, 1.24, 'stPanel', 0.05, mul(WHITE, 0.9), 2.4);
      sbox(f, x - 2.5, 0, 0.0, x + 2.5, 0.005, 1.3, 'stGrate', WHITE, { uv: 1 });
    };
    return { ex, draw() {
      const c = lin('#7ab8ff');
      for (const e of ex) {
        frame(e.x, 0, 1, c); const x0 = e.x - 2.5, x1 = e.x + 2.5, S0 = { ax: 'z', at: x0, n: 1 }, S1 = { ax: 'z', at: x1, n: -1 }; flq('stGrate', x0, -12, x1, 0, 0.004, 1, WHITE); clq('stCeil', x0, -12, x1, 0, DOOR, 2.4, mul(WHITE, 0.8)); for (const S of [S0, S1]) { splane(S, -12, 0, 0, DOOR, 0.004, 'stPanel', tile(-12, 0, 0, DOOR, 2.4), mul(WHITE, 0.85)); for (let z = -11; z < 0; z += 2.75) scham(S, z - 0.16, 0, 0, z + 0.16, DOOR, 0.14, 'stPlain', 0.04, GREY); lampS(S, -12, 0.5, 0.004, -0.4, 0.56, 0.02, mul(c, 1.6)); } splane({ ax: 'x', at: -12, n: 1 }, x0, 0, x1, DOOR, 0.004, 'stDark', tile(x0, 0, x1, DOOR, 2), WHITE); for (const z of [-3, -7.5]) { box('stPlain', e.x - 1.3, DOOR - 0.06, z - 0.3, e.x + 1.3, DOOR, z + 0.3, WHITE); lamp(e.x - 1.2, DOOR - 0.065, z - 0.22, e.x + 1.2, DOOR - 0.058, z + 0.22); }
      }
      if (!(o && o.noSouth)) frame(cx, D, -1, lin('#ffb45a')); if (!cove) { const M = M4(cx, 0, D - 0.12, 0, PI, 0), Bt = new G.Batch(), B0 = B; B = Bt; lockDoor(5.0, DOOR, '#ffb45a'); B = B0; for (const k in Bt.g) mergeG(k, Bt.g[k], M); }
      w.deferred.push((grp) => {
        const tmp = new THREE.Group(); for (const f of got) f(tmp);
        for (const e of ex) { const pc = e.portcullis; if (!pc) continue; while (pc.children.length) pc.remove(pc.children[0]); const Bt = new G.Batch(), B0 = B; B = Bt; lockDoor(5.0, DOOR + 0.02); B = B0; Bt.build(w.mats, pc, true, null); grp.add(pc); if (e.glow) { e.glow.scale.y = DOOR / 6; e.glow.position.y = DOOR / 2; grp.add(e.glow); } }
      });
    } };
  }
  // what a batch of its own holds, laid into the one being drawn, moved by m
  function mergeG(k, g, m) { const G0 = B._grp(k), b = G0.p.length / 3, P = g.p.out(), N = g.n.out(), U2 = g.u.out(), C = g.c.out(), v = V(), nm = new THREE.Matrix3().getNormalMatrix(m); for (let i = 0; i < P.length; i += 3) { v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(m); G0.p.push(v.x, v.y, v.z); v.set(N[i], N[i + 1], N[i + 2]).applyMatrix3(nm).normalize(); G0.n.push(v.x, v.y, v.z); G0.c.push(C[i], C[i + 1], C[i + 2]); } for (let i = 0; i < U2.length; i++) G0.u.push(U2[i]); for (let i = 0; i < g.i.length; i++) G0.i.push(b + g.i.a[i]); }

  // ---- what is seen of the station outside of its windows: wings of cells on their booms, a mast in the ring's court, dishes. No boxes: nobody gets there
  function outside(w, P) {
    const { W, D } = P; LUM = WHITE;
    for (const s of [-1, 1]) for (const z of [30, D - 22]) { const x0 = s < 0 ? 2 : W - 2, y = 3.2; const at = (d) => x0 + s * d; for (const [a, b] of [[-0.4, -0.4], [-0.4, 0.4], [0.4, -0.4], [0.4, 0.4]]) rod('stSteel', [at(0), y + a, z + b], [at(46), y + a, z + b], 0.05, WHITE, 5); for (let d = 0; d < 46; d += 1.6) { rod('stSteel', [at(d), y - 0.4, z - 0.4], [at(d + 1.6), y + 0.4, z - 0.4], 0.03, WHITE, 4); rod('stSteel', [at(d), y + 0.4, z + 0.4], [at(d + 1.6), y - 0.4, z + 0.4], 0.03, WHITE, 4); }
      for (let i = 0; i < 5; i++) for (const k of [-1, 1]) { if (hsh(x0 + i * 3, z + k, 295) < 0.16) continue; const d0 = 8 + i * 7.6, d1 = d0 + 6.8, z0 = z + k * 1.2, z1 = z + k * 13, dy = k * 5.2, n = [0, 0.915, -0.4]; for (const f of [1, -1]) quad(f > 0 ? 'stSolar' : 'stHull', [[at(d0), y, z0], [at(d1), y, z0], [at(d1), y + dy, z1], [at(d0), y + dy, z1]], mul(n, f), [[0, 0], [6.8, 0], [6.8, 12], [0, 12]], WHITE); rod('stFoil', [at(d0), y, z0], [at(d0), y + dy, z1], 0.06, WHITE, 5); rod('stFoil', [at(d1), y, z0], [at(d1), y + dy, z1], 0.06, WHITE, 5); } }
    if (P.layout === 'ring') { const q = P.mid[2], e = P.mid[3], x = (q.x1 + e.x0) / 2, z = (q.z0 + q.z1) / 2; cyl('stHull', x, -26, z, 1.5, 20, WHITE, 24); for (const y of [-14, -6, 2, 9]) { cyl('stFoil', x, y, z, 1.7, y + 1.6, WHITE, 24); cyl('stDark', x, y + 1.6, z, 1.85, y + 1.9, WHITE, 24); } for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.785, c = Math.cos(a), s = Math.sin(a); for (const y of [4.2, -8]) { rod('stSteel', [x + c * 1.4, y, z + s * 1.4], [x + c * 5.6, y, z + s * 5.6], 0.09, WHITE, 7); B.geo('stHull', gk('dish', () => { const L = []; for (let j = 0; j <= 9; j++) L.push(new THREE.Vector2(j / 9, j * j / 81 * 0.34)); return new THREE.LatheGeometry(L, 26); }), M4(x + c * 5.4, y + 0.2, z + s * 5.4, 0.7 * s, 0, -0.7 * c, 1.25), { tint: WHITE }); } lamp(x + c * 1.5 - 0.08, 6.2, z + s * 1.5 - 0.08, x + c * 1.5 + 0.08, 6.36, z + s * 1.5 + 0.08, [3, 0.5, 0.2]); } }
  }

  // ================================================================ the area
  function start(w) { mats(w); w.gravK = ST.GRAV; w.station = true; w.dry = true; w._dressed = true; if (w._fmask) w._fmask.fill(1); B = w.batch; LUM = [1, 1, 1]; LITE = liteOf(w); }
  const doneAll = (w) => { glassDone(w); tanksDone(w); dome(w); if (w._stP) dusty(w, w._stP); B = null; LUM = [1, 1, 1]; LITE = null; };
  // foes come in on the floor itself, clear of what stands on it (as in the works: field_plant.js)
  function spawnOnFloor(ww) {
    const R = 0.5, ok = (w, x, y, z) => w.boxFree(x - R, y + 0.05, z - R, x + R, y + 1.9, z + R) && Math.abs(w.floorBelow(x, y + 0.3, z) - y) < 0.06, base = ww.randomOpenCell;
    ww.randomOpenCell = function (rng, filter) { return base.call(this, rng, (x, z, i) => (!filter || filter(x, z, i)) && Math.abs(this.nf[i]) < 0.3 && ok(this, x, this.nf[i], z)); };
    ww.spawnClear = (x, y, z) => ok(ww, x, y, z);
  }
  function genStation(area, seed, extraChests, gateN, kind) {
    hooks();
    const rng = new G.RNG(seed), layout = F.pickLayout(rng, 'station', ST.LAYOUTS), W = ST.W, D = 96 + rng.int(0, 2) * 2, P = ST.plan(rng.fork('plan'), { D, layout }), gxs = LG.gateXs(W, gateN || 1), cx = W / 2;
    const w = new G.World(W, D, 'station'); w._fmask = new Uint8Array(W * D); w._floorDone = {}; w.platTops = []; start(w); w._stP = P; Object.defineProperty(w, '_stP', { enumerable: false, value: P, writable: true });
    P.block = gxs.map((x) => [x - 4.6, -13, x + 4.6, 0]).concat([[cx - 7, D, cx + 7, D + 16]]);
    const occ = H.Occ(W, D); occ.mark(0, 0, W, D, 2); for (const r of P.rooms) if (!r.tube) occ.mark(r.x0 + 0.1, r.z0 + 0.1, r.x1 - 0.1, r.z1 - 0.1, 0); const base = H.Occ(W, D); FB.reserve(base, W, D, gateN); for (let i = 0; i < occ.a.length; i++) if (base.a[i]) occ.a[i] = 2;
    const gh = P.rooms[0], gt = gates(w, rng, W, D, gh.h, { gates: gateN }), cove = w.arrCove; B = w.batch;
    const hub = P.rooms.find((r) => r.kind === 'hub'), hole = hub ? [cx - 5, Math.round((hub.z0 + hub.z1) / 2) - 5, cx + 5, Math.round((hub.z0 + hub.z1) / 2) + 5] : null;
    for (const R of P.rooms) {
      if (R.kind === 'dock') { gt.dock = R; }
      const g = R === gh ? { N: gxs.map((x) => [x - 2.5, x + 2.5, DOOR]) } : R.kind === 'dock' ? { S: [cove ? [cx - 4.6, cx + 4.6, DOOR] : [cx - 2.5, cx + 2.5, DOOR]] } : null;
      room(w, P, R, { gaps: g, hole: R === hub ? hole : null });
    }
    for (const q of P.doors) portal(w, P, q);
    if (!cove) { stop(w, cx - 2.6, 0, D, cx + 2.6, DOOR, D + 1); }
    gt.draw();
    if (hole) { glassFloor(w, hole); holo(w, cx, 5.4, (hole[1] + hole[3]) / 2, 1.9); }
    for (const R of P.rooms) dress(w, rng, occ, P, R);
    outside(w, P); doneAll(w);
    w.navLayers = 2; w.stLayout = layout; w.stInfo = { layout, rooms: P.rooms.map((r) => r.kind), hole }; w.stHole = hole;   // (for the tools)
    // ---- what every area has (fieldgen.js finish; not its fire trays over the gates)
    w.fireRects = w.fireRects || [];
    if (G.Graves) G.Graves.scatter(w, rng, occ, W, D, 2);
    H.placeChests(w, rng, occ, LG.chestCount(rng, area, kind, extraChests), area);
    w.miniSlots = [-6, -2, 2].map((dx) => ({ x: W / 2 + dx, y: 1.15, z: 12, face: 1 })); w.miniHeal = V(W / 2 + 6, 0, 12);
    w.spawn = { x: W / 2, y: 0, z: D - 4.5, yaw: 0 };
    litter(w, P); spawnOnFloor(w);
    return w;
  }
  F.gen.station = (...a) => within(() => genStation(...a));

  // ================================================================ the other places of a run through this field
  // the lamps of a wall or a floor where only the room's own box is known: a plan of one room, or of a few, drawn as the area's are
  const meet = (L) => { const doors = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], dz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0); if (dz > 1 && (a.x1 === b.x0 || a.x0 === b.x1)) { const q = { ax: 'z', at: a.x1 === b.x0 ? a.x1 : a.x0, u0: Math.max(a.z0, b.z0), u1: Math.min(a.z1, b.z1), lo: a.x1 === b.x0 ? a : b, hi: a.x1 === b.x0 ? b : a }; q.big = a.h >= b.h ? a : b; q.small = q.big === a ? b : a; q.top = Math.min(a.h, b.h) - 0.8; q.dir = q.small === q.hi ? 1 : -1; doors.push(q); } } return doors; };

  // ---- the merchant's hall and the rooms (LG.shop, LG.room: what stands in them is theirs)
  function roomShell(w0, rng, RW, RD, o) {
    start(w0); const gxs = LG.gateXs(RW, o.gates || 1), cx = RW / 2, R = { id: 'shop', kind: 'shop', x0: 0, z0: 0, x1: RW, z1: RD, h: 9, lum: 0.98 }, P = { W: RW, D: RD, rooms: [R], doors: [], block: gxs.map((x) => [x - 4.6, -13, x + 4.6, 0]).concat([[cx - 7, RD, cx + 7, RD + 16]]) };
    const gt = gates(w0, rng, RW, RD, R.h, { gates: o.gates }), cove = w0.arrCove; B = w0.batch; w0._stLum = 0.98; w0._stP = P;
    room(w0, P, R, { gaps: { N: gxs.map((x) => [x - 2.5, x + 2.5, DOOR]), S: [cove ? [cx - 4.6, cx + 4.6, DOOR] : [cx - 2.5, cx + 2.5, DOOR]] } }); if (!cove) stop(w0, cx - 2.6, 0, RD, cx + 2.6, DOOR, RD + 1);
    gt.draw(); doneAll(w0); litter(w0, P, 1.3);
  }

  // ---- the way to the guardian: a passage of windows with the shop's bay half way down it, a pair of leaves that slide aside at its end;
  // the guardian's hall, as wide as every field's, 18 m high, eight columns, a floor of glass in its middle and a great ring in the ceiling over it
  const GATE = 3.2, RHW = 5.5, BH = 18, RH = 7;
  F.SHELL.station = Object.assign({}, F.SHELL.hall, {
    outdoor: false, shafts: false, perim: () => ({}),
    ring: noop,
    road(w0, rng, RW, AD, RD) {
      const cx = RW / 2, gz0 = AD, gz1 = AD + 3, dh = 3.8, nz = Math.round(gz1 + (RD - gz1) * 0.5), HL = { id: 'hall', kind: 'boss', x0: 0, z0: 0, x1: RW, z1: AD, h: BH, lum: 0.95 }, ro = { id: 'road', kind: 'road', x0: cx - RHW, z0: gz1, x1: cx + RHW, z1: RD, h: RH, lum: 0.95 }, bay = { id: 'bay', kind: 'shop', x0: cx - RHW - 6, z0: nz - 5, x1: cx - RHW, z1: nz + 5, h: 5.4, lum: 1 };
      const P = { W: RW, D: RD, rooms: [HL, ro, bay], block: w0.exits.map((e) => [e.x - 4.6, -13, e.x + 4.6, 0]).concat([[cx - 7, RD, cx + 7, RD + 16]]) }; P.doors = meet([ro, bay]); start(w0); w0._stP = P; w0._stLum = 0.95; const cove = w0.arrCove, C = AD / 2 - 2, hole = [cx - 7, C - 7, cx + 7, C + 7];
      room(w0, P, HL, { gaps: { N: w0.exits.map((e) => [e.x - 2.5, e.x + 2.5, DOOR]), S: [[cx - GATE, cx + GATE, dh]] }, hole }); glassFloor(w0, hole);
      room(w0, P, ro, { gaps: { N: [[cx - GATE, cx + GATE, dh]], S: [cove ? [cx - 4.6, cx + 4.6, DOOR] : [cx - 2.5, cx + 2.5, DOOR]] } }); room(w0, P, bay); for (const q of P.doors) portal(w0, P, q); if (!cove) stop(w0, cx - 2.6, 0, RD, cx + 2.6, DOOR, RD + 1);
      // the lock between them: its sides, its head, its leaves
      stop(w0, cx - GATE - 1, -1, gz0, cx + GATE + 1, 0, gz1, 'metal', { mk: 'stDeck' }); for (const s of [-1, 1]) { stop(w0, cx + s * GATE, 0, gz0, cx + s * (GATE + 1), BH, gz1); const S = { ax: 'z', at: cx + s * GATE, n: -s }; splane(S, gz0 - 0.02, 0, gz1 + 0.02, dh, 0.004, 'stPanel', tile(gz0, 0, gz1, dh, 2.4), WHITE); for (const z of [gz0, gz1]) scham(S, z - 0.3, 0, -0.5, z + 0.3, dh + 0.3, 0.06, 'stPlain', 0.04, WHITE); lampS(S, gz0 + 0.4, 1.6, 0.004, gz1 - 0.4, 1.68, 0.02, [2.6, 0.7, 0.2]); } stop(w0, cx - GATE, dh, gz0, cx + GATE, BH, gz1, 'metal', { over: true }); clq('stDark', cx - GATE, gz0, cx + GATE, gz1, dh, 2, WHITE); flq('stGrate', cx - GATE, gz0, cx + GATE, gz1, 0.004, 1, WHITE); for (const [z, n] of [[gz0, -1], [gz1, 1]]) scham({ ax: 'x', at: z, n }, cx - GATE - 0.5, dh, -0.3, cx + GATE + 0.5, dh + 0.5, 0.08, 'stPlain', 0.05, WHITE);
      splane({ ax: 'x', at: gz1, n: 1 }, cx - 1.1, dh + 0.7, cx + 1.1, dh + 1.8, 0.03, 'stSign', cellUV(SIGN.eye), mul(WHITE, 1.4), true);
      const col = w0.addCollider(cx - GATE, 0, gz0 + 1.2, cx + GATE, dh, gz1 - 0.6, { surf: 'metal' }); col.vis = true; col.noFire = true;
      const door = { x: cx, gate: GATE, dh, z: (gz0 + gz1) / 2 + 0.3, col, k: 0, mesh: null, state: 'closed' }; col.follow = () => door.mesh; w0.slideDoor = door; w0.bossGate = { x: cx, z0: gz0, z1: gz1, w: GATE * 2, pc: null, slide: door };
      w0.deferred.push((grp) => { const g = new THREE.Group(), Bt = new G.Batch(), B0 = B; B = Bt; lockDoor(GATE * 2, dh, '#ff7a4a'); B = B0; const f = new THREE.Group(), b = new THREE.Group(); Bt.build(w0.mats, f, true, null); for (const m of f.children) { const q = m.clone(); q.receiveShadow = true; b.add(q); } b.rotation.y = PI; f.position.z = 0.36; b.position.z = -0.36; g.add(f, b); const Bs = new G.Batch(); B = Bs; box('stDark', -GATE, 0, -0.32, GATE, dh, 0.32, WHITE); B = B0; Bs.build(w0.mats, g, true, null); g.position.set(cx, 0, door.z); grp.add(g); door.mesh = g; });
      // (cover along the way: packs and beds by turns, against alternate sides)
      const occ = H.Occ(RW, RD); void occ; for (let z = RD - 15, s = 1; z > gz1 + 9; z -= 9, s = -s) { if (Math.abs(z - nz) < 9) continue; const a = s > 0 ? cx + RHW - 1.9 : cx - RHW + 0.5; LUM = [0.95, 0.95, 0.95]; if (rng.chance(0.5)) IT.pack(w0, a, z - 2, a + 1.4, z + 2, '#5aa2ff'); else IT.bed(w0, a, z - 2.4, a + 1.4, z + 2.4, hsh(a, z, 141), 0.9); }
      LUM = [1, 1, 1]; w0.ceilingRoad = RH; const bx = cx - RHW - 6 + 0.95; return { nz, side: -1, stands: [-3.2, -1.2, 0.8].map((dz) => [bx, nz + dz]), heal: [bx, nz + 3.6] };
    },
    dress(w0, rng, RW, AD) {
      const cx = RW / 2, C = AD / 2 - 2, R = w0._stG; delete w0._stG; B = w0.batch; LUM = [0.95, 0.95, 0.95];
      // (the ring in the ceiling, over the glass: what hangs there comes down out of it)
      { const r0 = 7.2, N = 40; for (let i = 0; i < N; i++) { const a = i / N * 2 * PI, b = (i + 1) / N * 2 * PI, pt = (r, y, t) => [cx + Math.cos(t) * r, y, C + Math.sin(t) * r], m = (a + b) / 2, n = [Math.cos(m), 0, Math.sin(m)]; for (const [ra, ya, rb, yb, mk, c, nn, gl] of [[r0, BH - 1.5, r0 + 1.5, BH - 1.5, 'stPlain', WHITE, [0, -1, 0]], [r0 + 1.5, BH - 1.5, r0 + 1.5, BH, 'stPanel', WHITE, n], [r0, BH - 1.5, r0, BH - 0.02, 'stDark', WHITE, mul(n, -1)], [r0 + 0.5, BH - 1.51, r0 + 0.8, BH - 1.51, 'stLamp', LAMP, [0, -1, 0], true]]) quad(mk, [pt(ra, ya, a), pt(ra, ya, b), pt(rb, yb, b), pt(rb, yb, a)], nn, [[a * 3, 0], [b * 3, 0], [b * 3, 0.7], [a * 3, 0.7]], c, gl); if (i % 5 === 0) scham({ ax: 'x', at: C + Math.sin(a) * (r0 + 1.5), n: 1 }, cx + Math.cos(a) * (r0 + 1.5) - 0.3, BH - 1.6, -0.3, cx + Math.cos(a) * (r0 + 1.5) + 0.3, BH, 0.3, 'stSteel', 0.05, GREY); } cyl('stBlack', cx, BH - 0.06, C, r0, BH - 0.03, mul(DIM, 0.4), 40); }
      // (the floor: a darker ring round the glass and another out by the columns, threads of light between them, ways of grating to the doors, a plate about
      // every column. All of it dark and flat: what is to be seen on this floor is where the next blow lands)
      { const rg = (r0, r1, mk, c, y) => B.geo(mk, gk('hallR' + r0 + '_' + r1, () => { const g = new THREE.RingGeometry(r0, r1, 96, 1), p = g.attributes.position, q = g.attributes.uv; for (let i = 0; i < p.count; i++) q.setXY(i, p.getX(i) / 2, p.getY(i) / 2); g.rotateX(-PI / 2); return g; }), M4(cx, y, C, 0, 0, 0, 1), { tint: tm(c) }), ln = mul(lin(ACC.hub), 0.5);
        rg(11.2, 13.4, 'stDark', mul(WHITE, 0.8), 0.006); rg(13.4, 13.52, 'stPlain', ln, 0.009); rg(11.08, 11.2, 'stPlain', ln, 0.009); rg(24.6, 25.8, 'stDark', mul(WHITE, 0.8), 0.006); rg(24.48, 24.6, 'stPlain', ln, 0.009);
        for (let i = 0; i < 24; i++) { const a = (i + 0.5) / 24 * 2 * PI, c = Math.cos(a), s = Math.sin(a), t = 0.045, L = i % 3 === 1 ? 24.48 : 15.2, p = (r, k) => [cx + c * r - s * t * k, 0.008, C + s * r + c * t * k]; quad('stPlain', [p(13.52, -1), p(13.52, 1), p(L, 1), p(L, -1)], [0, 1, 0], tile(0, 0, 1, 1, 1), ln); }
        for (const [x, z0, z1] of [[cx, C + 13.52, C + 24.48], [cx, C + 25.8, AD - 0.9]].concat(w0.exits.map((e) => [e.x, 0.9, Math.min(13, C - Math.sqrt(Math.max(0, 25.8 * 25.8 - (e.x - cx) * (e.x - cx))) - 1.2)]))) { if (z1 - z0 < 1) continue; flq('stGrate', x - 1.5, z0, x + 1.5, z1, 0.006, 1, mul(WHITE, 0.85)); for (const k of [-1, 1]) flq('stPlain', x + k * 1.56 - 0.05, z0, x + k * 1.56 + 0.05, z1, 0.008, 1, ln); }
        for (const q of w0.bossPillars) B.geo('stDark', gk('hallP', () => { const g = new THREE.RingGeometry(1.2, 2.5, 8, 1); g.rotateX(-PI / 2); return g; }), M4(q.x, 0.007, q.z, 0, PI / 8, 0, 1), { tint: tm(GREY) }); }
      // (two great ducts under the ceiling, their saddles)
      for (const s of [-1, 1]) { const x = cx + s * 27, y = BH - 1.5; stop(w0, x - 0.62, y - 0.62, 1, x + 0.62, y + 0.62, AD - 1, 'metal', { over: true }); rod('stFoil', [x, y, 0.9], [x, y, AD - 0.9], 0.62, mul(WHITE, 0.8), 18); for (let z = 5; z < AD - 3; z += 6) { rod('stDark', [x, y, z - 0.14], [x, y, z + 0.14], 0.68, WHITE, 18); box('stDark', x - 0.1, y + 0.6, z - 0.1, x + 0.1, BH, z + 0.1, GREY); } }
      // (between the columns, low packs: something to stand behind)
      for (const [x, z] of [[cx - 26, C - 12], [cx + 26, C + 12], [cx - 26, C + 14], [cx + 26, C - 14]]) IT.pack(w0, x - 0.7, z - 2.2, x + 0.7, z + 2.2, '#5aa2ff');
      R.draw(); P_out(w0, RW, AD); doneAll(w0); w0.stHole = [cx - 7, C - 7, cx + 7, C + 7]; if (w0._stP) litter(w0, w0._stP, 1.5); w0.ceilingY = BH; const base = w0.randomOpenCell; void base;
    },
    text: { sub: '— 管制区画へ —', icon: '🛰️', obj: '窓の続く通路を進め' },
  });
  const P_out = (w0, RW, AD) => { LUM = WHITE; for (const s of [-1, 1]) { const x0 = s < 0 ? -1 : RW + 1, at = (d) => x0 + s * d, y = 6, z = AD * 0.5; for (const [a, b] of [[-0.5, -0.5], [-0.5, 0.5], [0.5, -0.5], [0.5, 0.5]]) rod('stSteel', [at(0), y + a, z + b], [at(50), y + a, z + b], 0.06, WHITE, 5); for (let i = 0; i < 4; i++) for (const k of [-1, 1]) { if (hsh(x0 + i * 3, z + k, 295) < 0.16) continue; const d0 = 14 + i * 9, d1 = d0 + 8, z0 = z + k * 1.5, z1 = z + k * 17, dy = k * 7; for (const f of [1, -1]) quad(f > 0 ? 'stSolar' : 'stHull', [[at(d0), y, z0], [at(d1), y, z0], [at(d1), y + dy, z1], [at(d0), y + dy, z1]], [0, 0.915 * f, -0.4 * f], [[0, 0], [8, 0], [8, 16], [0, 16]], WHITE); } } };
  H.ARENA.station = function (w0, rng, RW, AD, cx) { B = w0.batch; for (const z of [14, 28, 44, 60]) for (const q of [-1, 1]) { const x = cx + q * 16; column(w0, x, z, 0, BH, 1.15); w0.bossPillars.push(V(x, 0, z)); } };
  // (LG.boss in this field: the shared floor, walls, gates and dressing put aside for the time it is built)
  function bossHall(f0, self, args) {
    const fl = H.floors, pe = H.perimeter, ad = H.arenaDressing, st = LG.bossStyle;
    H.floors = (w0) => start(w0);
    const mine = (H.perimeter = function (w0, rng, W0, D0, o) { H.perimeter = pe; try { w0._stG = gates(w0, rng, W0, D0, BH, { gates: o.gates, noExits: o.noExits, noSouth: true }); } finally { H.perimeter = mine; } });
    H.arenaDressing = noop; LG.bossStyle = function () { return Object.assign({}, st.apply(this, arguments), { arena: 'station' }); };
    try { return f0.apply(self, args); } finally { H.floors = fl; H.perimeter = pe; H.arenaDressing = ad; LG.bossStyle = st; }
  }

  // ================================================================ into the shared code (put in once, when the first place of this field is made: what is
  // wrapped is loaded after this file)
  // what climbs out of the ground (graves.js): here a hatch of the under-floor burst from below. The same rules, its light on the floor only; nothing
  // stands up out of it to bump into
  function burst(k) {
    const h = 0.62, F = (a, b, c, d, y, mk, t, gl) => flq(mk, a, b, c, d, y, 1, t); F(-h, -h, h, h, 0.012, 'stBlack', [0.004, 0.005, 0.008]); for (const [r, v] of [[0.62, 0.05], [0.5, 0.022]]) for (const [a, b, c, d] of [[-r, -r, r, -r + 0.1], [-r, r - 0.1, r, r], [-r, -r, -r + 0.1, r], [r - 0.1, -r, r, r]]) F(a, b, c, d, r > 0.55 ? 0.016 : 0.014, 'stSteel', [v, v, v]);
    for (const [a, b, c, d] of [[-h - 0.12, -h - 0.12, h + 0.12, -h], [-h - 0.12, h, h + 0.12, h + 0.12], [-h - 0.12, -h, -h, h], [h, -h, h + 0.12, h]]) cham('stSteel', a, 0, b, c, 0.045, d, 0.012, GREY); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lamp(x * (h + 0.06) - 0.035, 0.045, z * (h + 0.06) - 0.035, x * (h + 0.06) + 0.035, 0.052, z * (h + 0.06) + 0.035, [1.6, 0.35, 0.1]);
    // (its lid, thrown back on its hinge and bent; bits of it about)
    const q = 0.55 + k * 0.25, c = Math.cos(q), s = Math.sin(q), P = (x, u, o) => [x, 0.05 + u * s + o, -h - 0.06 - u * c]; const L = [[-h, 0], [h, 0], [h * 0.94, 0.66], [h * 0.9, 1.15], [-h * 0.82, 1.24], [-h * 0.98, 0.6]]; for (const [f, o] of [[1, 0.03], [-1, 0]]) { const m = [0, 0.62]; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length], lift = (v) => (v[1] > 1 ? 0.1 + k * 0.1 : 0); quad(f > 0 ? 'stDark' : 'stDeck', [P(m[0], m[1], o), P(a[0], a[1], o + lift(a)), P(b[0], b[1], o + lift(b)), P(b[0], b[1], o + lift(b))], [0, c * f, s * f], [[m[0], m[1]], a, b, b], GREY); } }
    for (let i = 0; i < 7; i++) { const a = hsh(k * 90, i, 151) * 6.283, r = 0.85 + hsh(k * 90, i, 152) * 0.4, x = Math.cos(a) * r, z = Math.sin(a) * r, d = 0.03 + hsh(k * 90, i, 153) * 0.07; cham(i % 2 ? 'stDark' : 'stSteel', x - d, 0.002, z - d * 0.6, x + d, 0.022, z + d * 0.6, 0.006, GREY); }
  }
  function hookGraves() {
    const Gr = G.Graves; if (!Gr || !Gr.build || Gr.build._st) return; const b0 = Gr.build;
    Gr.build = function (w0) {
      const r = b0.apply(this, arguments); if (!w0 || w0.biome !== 'station') return r;
      for (const o of Gr.list || []) {
        for (const m of o.g.children) if (m !== o.ring && m !== o.glow) m.visible = false;
        Gr.bare(o); const hg = thing(w0, 0, 0.004, 0, 0, () => { LUM = mul([1, 1, 1], lumAt(w0, o.x, o.z)); burst(hsh(o.x, o.z, 150)); }); hg.scale.setScalar(1 / 1.3); o.g.add(hg);
        o.wisp = [0.5, 0.75, 1]; o.glow.visible = false; o.ring.material.color.set(0x7ab8ff); o.ring.position.z = 0; o.say = '🕳️ 床下で何かがうごめいている… 範囲にとどまると敵が湧く';
      }
      return r;
    };
    Gr.build._st = true;
  }
  let hooked = false;
  // the anomaly that takes the light (depth.js, 暗黒): the lamps and the screens go out with it; the sky stays
  function lampsOut(on) { const M = G.Tex.materials('station'); if (!M.stLamp) return; for (const k of ['stLamp', 'stScreen']) for (const m of [M[k], M.vc[k]]) m.color.setScalar(on ? 0.03 : 1); if (domeMat) domeMat.uniforms.uK.value = on ? 0.35 : 1; if (holoM) holoM.opacity = on ? 0.05 : 0.3; }
  function hooks() {
    if (hooked) return; hooked = true; hookBreak(); hookGraves();
    const GM = G.game; if (GM && GM.setDarkness && !GM.setDarkness._st) { const d0 = GM.setDarkness; GM.setDarkness = function (on) { const r = d0.apply(this, arguments); lampsOut(!!on && !!G.world && G.world.biome === 'station'); return r; }; GM.setDarkness._st = true; }
    // (a gate's sign on the dark panel its lintel keeps for it, between the door's head and the frame's: areas.js signPlace)
    const S = G.Areas; if (S && S.signPlace && !S.signPlace._st) { const s0 = S.signPlace; S.signPlace = function (w0) { return w0 && w0.biome === 'station' ? { y: 6.86, k: 0.93, z: 1.62, low: false } : s0.apply(this, arguments); }; S.signPlace._st = true; }
    // (the sign is a plate on that panel, not a picture that turns to you: turned, its edges and its lower line went into the lintel)
    if (S && S.openGates && !S.openGates._st) { const o0 = S.openGates; S.openGates = function () { const r = o0.apply(this, arguments), w0 = G.world; if (w0 && w0.biome === 'station') for (const e of w0.exits || []) { const l = e.label; if (!l || !l.isSprite) continue; const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: l.material.map, transparent: true, depthWrite: false })); m.scale.copy(l.scale); m.position.set(l.position.x, l.position.y, 1.47); m.renderOrder = 1; l.parent.add(m); l.parent.remove(l); l.material.dispose(); e.label = m; } return r; }; S.openGates._st = true; }
    const A = G.Arrival; if (A && A.build && !A.build._st) { const b0 = A.build; A.build = function (w0) { return w0 && w0.biome === 'station' ? within(() => b0.apply(this, arguments)) : b0.apply(this, arguments); }; A.build._st = true; }
  }
  for (const k of ['shop', 'room', 'boss']) { const f0 = LG[k]; if (!f0) continue; LG[k] = function (area, ...r) { if (!(G.Tex && G.Tex.biomeFor && G.Tex.biomeFor(area) === 'station') || r[1] === 'casino' || [].concat(r[1])[0] === 'sovereign') return f0.call(this, area, ...r);   // (the casino is a hall of its own, and so is the last king's: fieldgen.js finalArena)
    hooks(); return within(() => (k === 'boss' ? bossHall(f0, this, [area, ...r]) : f0.call(this, area, ...r))); }; }
  { const base = LG.shellFor; LG.shellFor = (w0) => (w0 && w0.biome === 'station' ? roomShell : base ? base(w0) : null); }
  ST.mats = mats; ST.within = within; ST.IT = IT; ST.column = column; ST.draw = (w0, fn) => inB(w0, fn);
  ST.T = { cham, box, rod, cyl, quad, lamp, lin, splane, cellUV, WHITE, GREY, DIM };
})();
