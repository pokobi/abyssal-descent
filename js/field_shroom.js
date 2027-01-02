'use strict';
// 光るキノコの森 (shroom, the deep tier), on a framework of its own: a great cave that has never seen the sun, grown full of mushrooms as
// high as houses. It is dark, and what gives light in it is alive: the undersides of the great caps, the threads in the ground, the water
// that throws both back, the gold-white little ones along the trodden ways, which mark the way to the gates and nothing else does.
// The one thing the place does: tread on a cap, any cap at any time, and it throws you up (SR.BOUNCE m over it). Nothing needs it: every gate,
// every chest, every shelf of rock is walked to. The foes' ways do not know of it (js/nffoes_shroom.js has its own use for the caps).
// Every round thing is made from one function of its outline: the skin that is drawn and the boxes that stop you are both cut from it.
(function () {
  const LG = G.LevelGen, H = LG._, F = G.FieldGen, FB = F._, U = G.U;
  const SR = (G.Shroom = { BOUNCE: 7 });
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const T0 = G.Backroom.T, MM = T0.MM, quad = T0.quad;
  const noop = () => {}, PI = Math.PI, TAU = PI * 2;
  // a number from 0 to 1 by place (the field's dice are not thrown for looks)
  const hsh = (x, z, k) => { let h = Math.imul(Math.round(x * 97) | 0, 374761393) ^ Math.imul(Math.round(z * 89) | 0, 668265263) ^ Math.imul((k | 0) + 1, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k], tin = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]], mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], lerp = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, v) => { const t = cl((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // a smooth unevenness between -1 and 1
  const wav = (x, y, k) => Math.sin(x * 1.31 + 2.1 * Math.sin(y * 0.73 + k)) * 0.5 + Math.sin(y * 1.17 + x * 0.57 + k * 1.7) * 0.5;
  const CEIL = 30;   // (the cave's roof over an area and the guardian's place; the rooms have a lower one)

  // ================================================================ the look of the place
  // (the open light is weak and blue: what is built of the cave takes half of it again and the lights of the caps, K.light; what walks in it takes all, and stands out)
  G.Tex.BIOMES.shroom = { name: '光るキノコの森', stone: '#59606c', stone2: '#4b5260', floor: '#39423e', trim: '#78808a', rock: '#474e5a', wood: '#6c5c48', fog: '#050a12', fogD: 0.0125, hemiS: '#93a6d6', hemiG: '#3a3450', hemiI: 1.4, amb: 0.7, moon: '#a4b6ff', moonI: 0.42, sunDir: [0.22, 1, 0.16], torch: '#ffd890', flame: 0xffd890, cloth: '#5a4a5e', accent: 'bones', floorTex: 'earth' };
  if (G.Run && G.Run.NO_BLUE) G.Run.NO_BLUE.add('shroom');   // (gold-white is the way out here, the blue the ground's own)
  // the great caps by their colours: the skin, and the light that comes from under them
  const PAL = SR.PAL = [
    { cap: [0.66, 0.13, 0.27], gill: [1.0, 0.30, 0.50], spot: [1.0, 0.72, 0.80] },   // crimson
    { cap: [0.36, 0.17, 0.58], gill: [0.60, 0.40, 1.0], spot: [0.80, 0.74, 1.0] },   // violet
    { cap: [0.14, 0.40, 0.43], gill: [0.18, 0.95, 0.80], spot: [0.66, 1.0, 0.94] },   // blue-green
    { cap: [0.74, 0.22, 0.07], gill: [1.0, 0.25, 0.06], spot: [1.0, 0.62, 0.44] },   // amber, so deep that it is never the gold-white of a way out
    { cap: [0.56, 0.16, 0.50], gill: [0.95, 0.34, 0.92], spot: [1.0, 0.76, 0.98] },   // magenta
  ];
  const GOLD = SR.GOLD = [1.0, 0.80, 0.46], THREAD = [0.20, 0.58, 1.0], PALE = [0.62, 0.84, 1.0];

  // ---------------------------------------------------------------- surfaces (baked on the GPU by gfx.js, X.tex)
  const SURF = SR.SURF = {
    // the cave's rock: dark, wet, in ragged beds, fine pale threads grown over it (4 m a tile)
    srRock: [1024, 1.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 w = vec2(fbm(uv, 4., 1.) - .5, fbm(uv, 4., 2.) - .5); float n1 = fbm(uv + w * .1, 4., 3.), n2 = fbm(uv, 22., 4.), n3 = vnoise(uv * 340., 340., 5.), a = fbmA(uv + w * .09, vec2(4., 13.), 6.), b = fbmA(uv + w * .05, vec2(9., 30.), 7.);
  vec3 v = voro(uv + w * .07, 7., 8.), v2 = voro(uv + w * .04, 24., 9.); float cr = smoothstep(.045, .0, v.y - v.x), pit = smoothstep(.22, .05, v2.x), th = smoothstep(.955, .995, 1. - abs(fbmA(uv + w * .22, vec2(7., 7.), 11.) * 2. - 1.)) * smoothstep(.44, .60, fbm(uv, 5., 12.));
  vec3 c = mix(vec3(.27, .285, .33), vec3(.46, .47, .52), a * .6 + n1 * .4) * (.72 + b * .34 + (n2 - .5) * .3 + (n3 - .5) * .12); c = mix(c, c * .36, cr); c = mix(c, c * .55, pit * .6); float mo = smoothstep(.56, .70, fbm(uv, 6., 13.) * .75 + n2 * .25); c = mix(c, vec3(.13, .21, .17) * (.7 + n2 * .7), mo * .72); c = mix(c, vec3(.60, .74, .82), th * .55);
  h = .42 + (a - .5) * .5 + (b - .5) * .22 + (n2 - .5) * .22 - cr * .42 - pit * .2 + mo * .1 + th * .05; col = S(c); rough = .62 + n2 * .22 + mo * .14; metal = 0.;
}`],
    // the cave's floor: black earth, rotten caps, moss in cushions, white threads through it (5 m a tile)
    srSoil: [1024, 1.2, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 24., 2.), n3 = vnoise(uv * 420., 420., 3.); vec2 w = vec2(n2 - .5, fbm(uv, 24., 9.) - .5); vec3 v = voro(uv + w * .03, 40., 4.);
  vec3 c = mix(vec3(.15, .135, .15), vec3(.27, .235, .225), n1 * .55 + n2 * .45) * (.8 + (n3 - .5) * .3); float cr = smoothstep(.44, .30, v.x) * step(.55, v.z); c = mix(c, vec3(.36, .29, .25) * (.7 + n3 * .4), cr * .6);
  float mo = smoothstep(.46, .62, fbm(uv, 5., 11.) * .74 + n2 * .26), mg = fbm(uv, 90., 12.); c = mix(c, mix(vec3(.085, .165, .135), vec3(.20, .335, .245), mg) * (.75 + n2 * .5), mo * .92);
  float th = smoothstep(.962, .995, 1. - abs(fbmA(uv + w * .05, vec2(9., 9.), 13.) * 2. - 1.)) + smoothstep(.97, .996, 1. - abs(fbmA(uv + w * .04 + .3, vec2(17., 17.), 14.) * 2. - 1.)) * .7; c = mix(c, vec3(.50, .60, .68), clamp(th, 0., 1.) * .30 * (1. - mo * .6));
  h = .34 + cr * .16 + mo * (.18 + mg * .28) + (n2 - .5) * .24 + th * .06; col = S(c); rough = .9 - (1. - mo) * .16; metal = 0.;
}`],
    // moss, deep and wet (2 m a tile)
    srMoss: [1024, 1.3, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 26., 2.), n3 = fbm(uv, 120., 3.); vec3 v = voro(uv, 24., 4.); float cu = 1. - smoothstep(.0, .62, v.x);
  vec3 c = mix(vec3(.075, .155, .125), vec3(.235, .385, .275), n3 * .55 + cu * .45) * (.74 + n1 * .5); c = mix(c, vec3(.20, .16, .20) * (.7 + n2 * .6), smoothstep(.62, .78, fbm(uv, 6., 7.)) * .6); h = .3 + cu * .32 + n3 * .34 + (n2 - .5) * .12; col = S(c); rough = .93; metal = 0.;
}`],
    // the flesh of a stem: pale, in long fibres, split and scaled toward its foot (2 m a tile, up is v)
    srStem: [1024, 1.1, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float w = (fbm(uv, 4., 1.) - .5) * .05, a = fbmA(uv + vec2(w, 0.), vec2(34., 2.), 2.), b = fbmA(uv + vec2(w, 0.), vec2(96., 4.), 3.), n1 = fbm(uv, 4., 4.), n2 = fbm(uv, 30., 5.), sp = smoothstep(.92, .99, 1. - abs(fbmA(uv + vec2(w, 0.), vec2(13., 1.), 6.) * 2. - 1.)); vec3 v = voro(uv * vec2(1., 1.) + vec2(w, 0.), 14., 7.); float sc = smoothstep(.30, .46, v.x) * step(.62, v.z);
  vec3 c = mix(vec3(.50, .47, .46), vec3(.80, .77, .72), a * .55 + b * .45) * (.82 + n1 * .3 + (n2 - .5) * .12); c = mix(c, vec3(.38, .31, .32) * (.8 + b * .4), sp * .55); c = mix(c, c * vec3(.74, .68, .70), sc * .6);
  h = .5 + (a - .5) * .4 + (b - .5) * .22 - sp * .34 + sc * .12; col = S(c); rough = .78 - a * .1; metal = 0.;
}`],
    // the skin of a cap: nearly white here, coloured where it is drawn; fine fibres from the middle out, a few warts, wet (v: out from the middle)
    srCap: [1024, 0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float w = (fbm(uv, 4., 1.) - .5) * .05, a = fbmA(uv + vec2(w, 0.), vec2(52., 3.), 2.), n1 = fbm(uv, 4., 3.), n2 = fbm(uv, 26., 4.), n3 = fbm(uv, 110., 5.); vec3 v = voro(uv + w, 12., 6.); float wr = smoothstep(.26, .15, v.x + (n2 - .5) * .12) * step(.60, v.z), ck = smoothstep(.95, .995, 1. - abs(fbm(uv + w, 9., 7.) * 2. - 1.));
  vec3 c = vec3(.72) * (.70 + a * .30 + n1 * .30 + (n3 - .5) * .16); c = mix(c, vec3(.98, .96, .92) * (.8 + n2 * .3), wr * .85); c = mix(c, c * .45, ck * .5);
  h = .4 + (a - .5) * .18 + wr * (.34 + (n3 - .5) * .2) - ck * .22 + (n2 - .5) * .1; col = S(c); rough = .40 + wr * .4 + n2 * .16; metal = 0.;
}`],
    // old timber of the people who were here: grey, split, green at the joints (2 m a tile, up is v)
    srWood: [512, 1.0, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float w = (fbm(uv, 4., 1.) - .5) * .07, a = fbmA(uv + vec2(w, 0.), vec2(36., 2.), 2.), b = fbmA(uv + vec2(w, 0.), vec2(90., 3.), 3.), n1 = fbm(uv, 4., 4.), sp = smoothstep(.93, .99, 1. - abs(fbmA(uv + vec2(w, 0.), vec2(12., 1.), 6.) * 2. - 1.)), mo = smoothstep(.55, .72, fbm(uv, 5., 7.));
  vec3 c = mix(vec3(.30, .26, .22), vec3(.50, .45, .385), a * .6 + b * .4) * (.8 + n1 * .32); c = mix(c, vec3(.12, .19, .14) * (.7 + b * .6), mo * .6); c = mix(c, vec3(.10, .085, .075), sp * .7); h = .5 + (a - .5) * .34 + (b - .5) * .2 - sp * .4; col = S(c); rough = .88; metal = 0.;
}`],
  };
  const regSurf = () => { const X = G.GFX; if (X && X.EXSRC) for (const k in SURF) if (!X.EXSRC[k]) X.EXSRC[k] = SURF[k]; };
  regSurf();

  // ---------------------------------------------------------------- pictures drawn on a canvas (no dice: a fixed sequence)
  const GC = {}, gk = (k, f) => GC[k] || (GC[k] = f());
  const canvasTex = (wd, ht, draw) => { const c = document.createElement('canvas'); c.width = wd; c.height = ht; const g = c.getContext('2d'); draw(g, wd, ht); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const prand = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // what grows too small to be made: four by two on one sheet: two fronds, two tufts, two hangings of fine root, a clump of little caps, twigs
  const CARD = { frond: [0, 1], tuft: [2, 3], root: [4, 5], clump: [6], twig: [7] };
  const cardUV = (i) => [(i % 4) / 4 + 0.004, i < 4 ? 0.504 : 0.004, (i % 4 + 1) / 4 - 0.004, i < 4 ? 0.996 : 0.496];
  const cardTex = () => canvasTex(2048, 1024, (g) => {
    const r = prand(51871), hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`; g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const X = (i % 4) * 512, Y = i < 4 ? 0 : 512; g.save(); g.beginPath(); g.rect(X + 4, Y + 4, 504, 504); g.clip(); g.translate(X + 256, Y);
      if (i < 2) for (let k = 0; k < 8; k++) { const a = (k / 7 - 0.5) * 2.3 + (r() - 0.5) * 0.2, L = 330 + r() * 130, n = 20; let x = 0, y = 508, an = a * 0.4; for (let s = 0; s < n; s++) { const nx = x + Math.sin(an) * L / n, ny = y - Math.cos(an) * L / n, wd = 30 * Math.sin(PI * Math.min(1, (s + 2) / n)); g.strokeStyle = hsl(154 + r() * 20, 26 + r() * 14, 22 + s * 1.1 + r() * 8); g.lineWidth = Math.max(4, wd * 0.55); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); if (s > 3) for (const q of [-1, 1]) { g.lineWidth = 5; g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + Math.cos(an) * q * wd - Math.sin(an) * -10, ny + Math.sin(an) * q * wd - 14); g.stroke(); } x = nx; y = ny; an += a * 0.055; } }
      else if (i < 4) for (let k = 0; k < 62; k++) { const x = (r() - 0.5) * 300, L = 150 + r() * 300, b = (r() - 0.5) * 170 + x * 0.35, l = 40 + r() * 28; g.strokeStyle = hsl(i === 2 ? 168 : 200, 14 + r() * 14, l * 0.7); g.lineWidth = 3.5 + r() * 4; g.beginPath(); g.moveTo(x, 512); g.quadraticCurveTo(x + b * 0.2, 512 - L * 0.7, x + b, 512 - L); g.stroke(); g.fillStyle = hsl(190, 40, 82); g.beginPath(); g.arc(x + b, 512 - L, 5 + r() * 6, 0, 7); g.fill(); }
      else if (i < 6) for (let k = 0; k < 90; k++) { const x = (r() - 0.5) * 430, L = (120 + r() * 380) * (1 - Math.abs(x) / 330), y0 = 4 + r() * 20; g.strokeStyle = hsl(210 + r() * 24, 10 + r() * 12, 40 + r() * 28); g.lineWidth = 2.5 + r() * 3.5; g.beginPath(); g.moveTo(x, y0); let px = x; for (let y = y0; y < y0 + L; y += 26) { px += (r() - 0.5) * 20; g.lineTo(px, y); } g.stroke(); }
      else if (i === 6) for (let k = 0; k < 15; k++) { const x = (r() - 0.5) * 380, L = 130 + r() * 290, R = 26 + r() * 34, b = (r() - 0.5) * 60; g.strokeStyle = hsl(32, 10, 62 + r() * 16); g.lineWidth = 9 + r() * 7; g.beginPath(); g.moveTo(x, 512); g.quadraticCurveTo(x + b, 512 - L * 0.5, x + b, 512 - L); g.stroke(); g.fillStyle = hsl(206, 20, 78); g.beginPath(); g.ellipse(x + b, 512 - L + 3, R, R * 0.28, 0, 0, 7); g.fill(); g.fillStyle = hsl(345 - r() * 70, 34, 42 + r() * 14); g.beginPath(); g.ellipse(x + b, 512 - L, R, R * 0.85, 0, PI, TAU); g.fill(); }
      else { const br = (x, y, a, L, w) => { if (L < 16) return; const x1 = x + Math.sin(a) * L, y1 = y - Math.cos(a) * L; g.strokeStyle = hsl(260, 8, 26 + r() * 14); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke(); const n = 2 + Math.floor(r() * 2); for (let q = 0; q < n; q++) br(lerp(x, x1, 0.55 + r() * 0.45), lerp(y, y1, 0.55 + r() * 0.45), a + (r() - 0.5) * 1.5, L * (0.55 + r() * 0.25), w * 0.66); }; for (let k = 0; k < 5; k++) br((r() - 0.5) * 120, 510, (r() - 0.5) * 1.2, 120 + r() * 60, 11); }
      g.restore();
    }
  });
  // light on a dark ground, added to what lies under it: a soft round one; threads running out from a middle; strings of beads that hang
  const haloTex = () => canvasTex(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.3, 'rgba(255,255,255,.42)'); q.addColorStop(0.65, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
  const netTex = () => canvasTex(1024, 1024, (g) => {
    const r = prand(9173); g.lineCap = 'round'; const br = (x, y, a, l, w, lev) => { for (let s = 0; s < l; s++) { const d = Math.hypot(x - 512, y - 512), k = Math.max(0, 1 - Math.pow(d / 500, 2)); if (k <= 0.01) return; const x1 = x + Math.cos(a) * 15, y1 = y + Math.sin(a) * 15; g.strokeStyle = `rgba(255,255,255,${(0.10 + 0.12 * k).toFixed(3)})`; g.lineWidth = w * 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke(); g.strokeStyle = `rgba(255,255,255,${(0.9 * k).toFixed(3)})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke(); x = x1; y = y1; a += (r() - 0.5) * 0.55; if (lev < 3 && r() < 0.13) br(x, y, a + (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.5), l - s, w * 0.72, lev + 1); } };
    for (let i = 0; i < 17; i++) { const a = (i + r() * 0.7) / 17 * TAU; br(512 + Math.cos(a) * 40, 512 + Math.sin(a) * 40, a, 20 + r() * 16, 3.6 + r() * 2.6, 0); }
  });
  const beadTex = () => canvasTex(256, 512, (g) => { const r = prand(3307); for (let i = 0; i < 13; i++) { const x = 12 + i * 19 + r() * 6, L = 190 + r() * 300; g.strokeStyle = 'rgba(255,255,255,.20)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, L); g.stroke(); for (let y = 16 + r() * 20; y < L; y += 17 + r() * 24) { const s = 1.8 + r() * 2.6, q = g.createRadialGradient(x, y, 0, x, y, s * 2.6); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.35, 'rgba(255,255,255,.6)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - s * 3, y - s * 3, s * 6, s * 6); } } });

  // ---------------------------------------------------------------- what moves in the light (the time is the game's own)
  const TIME = { value: 0 };
  const NOISE = `float h2(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }`;
  const VS = 'varying vec2 vQ; varying vec3 vK; varying vec3 vP; varying vec3 vE; void main(){ vQ = uv; vK = color; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vE = cameraPosition; gl_Position = projectionMatrix * viewMatrix * p; }';
  const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
  // in the stems: a pale light that runs up through a few veins of them, slowly, never all at once
  const veinMat = () => new THREE.ShaderMaterial({ uniforms: { uT: TIME }, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: VS, fragmentShader: `uniform float uT; varying vec2 vQ; varying vec3 vK; varying vec3 vP; varying vec3 vE; ${NOISE}
    void main(){ float w = vn(vec2(vQ.x * 2.3, vQ.y * .55)) * .9 + vn(vec2(vQ.x * 5.1 + 7., vQ.y * 1.7)) * .3, f = vQ.x * 3. + w, k = floor(f), e = abs(fract(f) - .5);
      float thin = smoothstep(.075, .0, e) + .30 * smoothstep(.32, .0, e), run = .5 + .5 * sin(vQ.y * 1.35 - uT * .8 + h2(vec2(k, 3.)) * 6.2832); run = .16 + .84 * run * run * run; float d = distance(vP, vE);
      gl_FragColor = vec4(vK * thin * run * exp(-d * .012), 1.); ${OUT} }` });
  // shallow water: black, and in it the lights that stand over it, drawn out and broken by its slow ripples. uv.x: how far from the shore (0: at it)
  const waterMat = () => new THREE.ShaderMaterial({ uniforms: { uT: TIME }, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, vertexShader: VS, fragmentShader: `uniform float uT; varying vec2 vQ; varying vec3 vK; varying vec3 vP; varying vec3 vE; ${NOISE}
    void main(){ vec3 e = vE - vP; float d = length(e), g = 1. - clamp(e.y / max(d, .001), 0., 1.), fr = .16 + .84 * g * g * g; vec2 p = vP.xz; float a = vn(p * .8 + vec2(uT * .10, uT * .06)), b = vn(p * 2.1 - vec2(uT * .09, uT * .13)), c = vn(p * 5.2 + vec2(a, b) * 2.4 + uT * .07);
      float rp = a * .5 + b * .3 + c * .2, gl = smoothstep(.50, .74, rp), li = smoothstep(.045, .0, abs(rp - .5)); vec3 col = vec3(.006, .016, .026) + vK * (.10 + 1.25 * gl * fr + .16 * li); float sh = smoothstep(.0, .30, vQ.x + (b - .5) * .12); col += vK * .34 * smoothstep(.16, .0, abs(vQ.x + (b - .5) * .12 - .07));
      gl_FragColor = vec4(col * exp(-d * .009), sh * (.62 + .34 * fr)); ${OUT} }` });
  // spores in the air, each on its own slow round; near the eye they fade out
  const moteMat = () => new THREE.ShaderMaterial({ uniforms: { uT: TIME, uS: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 aC; attribute float aS; uniform float uT; uniform float uS; varying vec3 vK; void main(){ float h = aS * 91.7; vec3 q = position; q.x += sin(uT * (.11 + .09 * fract(h)) + h) * 1.5; q.z += cos(uT * (.10 + .08 * fract(h * 1.7)) + h * 2.) * 1.5; q.y += sin(uT * (.13 + .07 * fract(h * 2.3)) + h * 3.) * 1.1; vec4 m = modelViewMatrix * vec4(q, 1.); float d = -m.z; vK = aC * (.45 + .55 * sin(uT * (.5 + fract(h * 3.1)) + h * 5.)) * smoothstep(.6, 2.6, d) * exp(-d * .022); gl_PointSize = clamp(uS * (.035 + .045 * aS) / max(d, .1), 1.5, 26.); gl_Position = projectionMatrix * m; }',
    fragmentShader: `varying vec3 vK; void main(){ float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; float a = exp(-r * r * 5.) * (1. - r); gl_FragColor = vec4(vK * a, 1.); ${OUT} }` });
  // a cap that has been trodden on gives under the foot and comes back: the four last ones (x, z, its radius, how deep now)
  const DIP = { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 0)) };
  const dips = (m) => { m.onBeforeCompile = (s) => { s.uniforms.uDip = DIP; s.vertexShader = 'uniform vec4 uDip[4];\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  for (int i = 0; i < 4; i++) { float dq = distance(transformed.xz, uDip[i].xy) / uDip[i].z; transformed.y -= uDip[i].w * (1. - smoothstep(.25, 1.15, dq)); }'); }; m.customProgramCacheKey = () => 'srDip'; return m; };

  const MK = ['srRock', 'srRockD', 'srSoil', 'srMoss', 'srStem', 'srCap', 'srWood', 'srCard', 'srGlow', 'srGill', 'srSpot', 'srHalo', 'srNet', 'srBead', 'srBeam', 'srVein', 'srWater', 'srBlack', 'srIron'];
  function mats(w) {
    const M = G.Tex.materials('shroom');
    if (!M.srRock) {
      regSurf();
      const X = G.GFX, t = G.Tex.tex || {};
      const tx = (n, fb) => { let r = null; try { r = X && X.tex ? X.tex(n) : null; } catch (e) { r = null; } return r || fb || {}; };
      const mat = (tex, ns, extra) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: tex.map || null, normalMap: tex.normalMap || null, color: new THREE.Color(0xffffff), roughness: 1, metalness: 0 }, tex.orm ? { roughnessMap: tex.orm, aoMap: tex.orm } : null, extra || {})); m.normalScale.set(ns, ns); return m; };
      const bare = (o) => new THREE.MeshBasicMaterial(Object.assign({ color: 0xffffff }, o)), add = (map, o) => bare(Object.assign({ map, blending: THREE.AdditiveBlending, fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, o));
      const L = {
        srRock: mat(tx('srRock', t.smooth), 1.3), srRockD: mat(tx('srRock', t.smooth), 1.0, { side: THREE.DoubleSide }), srSoil: mat(tx('srSoil', t.grass || t.smooth), 1.1), srMoss: mat(tx('srMoss', t.grass || t.smooth), 1.1), srStem: mat(tx('srStem', t.wood), 1.0), srCap: mat(tx('srCap', t.smooth), 0.9), srWood: mat(tx('srWood', t.wood), 1.0),
        srCard: new THREE.MeshStandardMaterial({ map: gk('cardT', cardTex), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 }),
        srGlow: bare({}), srGill: bare({ side: THREE.DoubleSide }), srSpot: bare({}), srHalo: add(gk('haloT', haloTex)), srNet: add(gk('netT', netTex)), srBead: add(gk('beadT', beadTex)), srBeam: add(null),
        srVein: veinMat(), srWater: waterMat(), srBlack: new THREE.MeshStandardMaterial({ color: 0x08080c, roughness: 1 }), srIron: new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.75, metalness: 0.4 }),
      };
      const OWN = new Set(['srVein', 'srWater']), DP = new Set(['srCap', 'srGill', 'srSpot']);
      for (const k of MK) { const m = L[k]; m.name = k; if (m.isMeshStandardMaterial) m.envMapIntensity = 0.3; if (DP.has(k)) dips(m); M[k] = m; if (OWN.has(k)) { M.vc[k] = m; continue; } const c = m.clone(); c.vertexColors = true; if (DP.has(k)) dips(c); M.vc[k] = c; }
      // the stone, the flags and the timber of what every field shares in this field's own
      const as = (k, from, color) => { const m = L[from].clone(); if (color) m.color.set(color); M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; };
      as('wall', 'srRock', '#c4cad8'); as('block', 'srRock', '#b8bece'); as('trim', 'srRock', '#dfe4f0'); as('rock', 'srRock', '#a8aebc'); as('floor', 'srSoil', '#c8ccd0'); as('cobble', 'srSoil', '#c8ccd0');
    }
    if (w && w.mats && w.mats.vc && w.mats.vc !== M.vc) for (const k of MK) if (!w.mats.vc[k]) w.mats.vc[k] = M.vc[k];
    return M;
  }

  // ================================================================ drawing kit
  // What is built is set down first, its boxes at once and its look put off (K.draw); what gives light says so (K.emit). Then K.flush draws it
  // all, every corner in the light that falls there: next to none of the cave's own, all of what shines near it
  const I4 = new THREE.Matrix4();
  const TUNE = (SR.TUNE = { lo: [0.78, 0.90, 1.23], hi: [0.29, 0.36, 0.61], y0: 1, y1: 16, knee: 1.8, em: 0.72 });
  function kit(w) {
    if (w._sr) return w._sr;
    const em = [], q = [], C = 9, cells = new Map(), key = (i, j) => (i + 500) * 4096 + j + 500;
    const K = { w, em, q, soft: new G.Batch(), dim: [] };
    K.emit = (x, y, z, c, k, r) => { em.push([x, y, z, c[0] * k, c[1] * k, c[2] * k, r || 5]); };
    // (a place under something: k of the open light is left there, out to r)
    K.shade = (x, z, r, k, y1) => { K.dim.push([x, z, r, k, y1 === undefined ? 99 : y1]); };
    K.draw = (fn) => { q.push(fn); };
    const SOFT = new Set(['srCard', 'srHalo', 'srNet', 'srBead', 'srBeam', 'srVein', 'srWater', 'srRockD']);
    K.g = (mk) => (w.batch._grp ? (SOFT.has(mk) ? K.soft : w.batch)._grp(mk) : null);
    const sort = () => { cells.clear(); const put = (e, R, v) => { for (let i = Math.floor((e[0] - R) / C); i <= Math.floor((e[0] + R) / C); i++) for (let j = Math.floor((e[1] - R) / C); j <= Math.floor((e[1] + R) / C); j++) { const k = key(i, j); let a = cells.get(k); if (!a) cells.set(k, a = { e: [], d: [] }); v(a); } }; for (const e of em) put([e[0], e[2]], e[6] * 2.5, (a) => a.e.push(e)); for (const d of K.dim) put(d, d[2], (a) => a.d.push(d)); K.done = em.length + K.dim.length; };
    const knee = (v) => (v < TUNE.knee ? v : TUNE.knee + (v - TUNE.knee) / (1 + (v - TUNE.knee) * 0.6));
    // the light at a point (nx, ny, nz: the way the face there looks, if it is one)
    K.light = (x, y, z, nx, ny, nz) => {
      if (K.done !== em.length + K.dim.length) sort();
      const t = ss(TUNE.y0, TUNE.y1, y), un = 1 + 0.10 * wav(x * 0.34, z * 0.34, 3), b = (1 + (ny || 0) * 0.10) * un; let k0 = 1; const a = cells.get(key(Math.floor(x / C), Math.floor(z / C)));
      if (a) for (const d of a.d) { if (y > d[4]) continue; const u = Math.hypot(x - d[0], z - d[1]) / d[2]; if (u < 1) k0 *= d[3] + (1 - d[3]) * ss(0.55, 1, u); }
      let r = lerp(TUNE.lo[0], TUNE.hi[0], t) * b * k0, g = lerp(TUNE.lo[1], TUNE.hi[1], t) * b * k0, l = lerp(TUNE.lo[2], TUNE.hi[2], t) * b * k0;
      if (a) for (const e of a.e) { const dx = e[0] - x, dy = e[1] - y, dz = e[2] - z, R = e[6] * 2.5, d2 = dx * dx + dy * dy + dz * dz, m = R * R; if (d2 >= m) continue; const f = 1 - d2 / m; let k = TUNE.em * f * f / (1 + d2 * 3.2 / (e[6] * e[6])); if (nx !== undefined) { const c = 0.5 + 0.5 * (dx * nx + dy * ny + dz * nz) / (Math.sqrt(d2) + 0.3); if (c <= 0) continue; k *= c; } r += e[3] * k; g += e[4] * k; l += e[5] * k; }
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
    K.halo = (x, y, z, n, s, c, k) => { const G0 = K.g('srHalo'); if (!G0) return; quad(G0, n[1] ? [[x - s, y, z + s], [x + s, y, z + s], [x + s, y, z - s], [x - s, y, z - s]] : n[0] ? [[x, y - s, z + s], [x, y - s, z - s], [x, y + s, z - s], [x, y + s, z + s]] : [[x - s, y - s, z], [x + s, y - s, z], [x + s, y + s, z], [x - s, y + s, z]], n, [[0, 0], [1, 0], [1, 1], [0, 1]], mul(c, k)); };
    K.card = (i, x, y, z, a, wd, h, lean, c) => { const G0 = K.g('srCard'); if (!G0) return; const q2 = cardUV(i), ux = Math.cos(a) * wd / 2, uz = Math.sin(a) * wd / 2, lx = -Math.sin(a) * (lean || 0), lz = Math.cos(a) * (lean || 0), y0 = Math.min(y, y + h), y1 = Math.max(y, y + h), t = h > 0, L = K.light(x, y + h * 0.5, z), C0 = tin(c || [1, 1, 1], L), lo = t ? mul(C0, 0.6) : mul(C0, 0.95), hi = t ? mul(C0, 1.15) : C0; quad(G0, [[x - ux + (t ? 0 : lx), y0, z - uz + (t ? 0 : lz)], [x + ux + (t ? 0 : lx), y0, z + uz + (t ? 0 : lz)], [x + ux + (t ? lx : 0), y1, z + uz + (t ? lz : 0)], [x - ux + (t ? lx : 0), y1, z - uz + (t ? lz : 0)]], [0, 1, 0], [[q2[0], q2[1]], [q2[2], q2[1]], [q2[2], q2[3]], [q2[0], q2[3]]], [lo, lo, hi, hi]); };
    // a picture of light laid on the ground (or flat under a roof: dn), turned by a
    K.flat = (mk, x, y, z, s, a, c, dn) => { const G0 = K.g(mk); if (!G0) return; const u = [Math.cos(a) * s, Math.sin(a) * s], v = [-u[1], u[0]], P = [[x - u[0] - v[0], y, z - u[1] - v[1]], [x + u[0] - v[0], y, z + u[1] - v[1]], [x + u[0] + v[0], y, z + u[1] + v[1]], [x - u[0] + v[0], y, z - u[1] + v[1]]]; if (!dn) { P.reverse(); } quad(G0, P, [0, dn ? -1 : 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], c); };
    // strings of beads hanging from y, l long, wd wide
    K.beads = (x, y, z, a, wd, l, c) => { const G0 = K.g('srBead'); if (!G0) return; const ux = Math.cos(a) * wd / 2, uz = Math.sin(a) * wd / 2; quad(G0, [[x - ux, y - l, z - uz], [x + ux, y - l, z + uz], [x + ux, y, z + uz], [x - ux, y, z - uz]], [0, 0, 1], [[0, 0], [wd / 1.6, 0], [wd / 1.6, 1], [0, 1]], c); };
    K.flush = () => { for (const f of q.splice(0)) f(); };
    w.deferred.push((grp) => { if (K.soft.g) for (const m of K.soft.build(w.mats, grp, false, null)) { m.receiveShadow = m.material.isMeshStandardMaterial; if (m.material.transparent) m.renderOrder = 3; } });
    Object.defineProperty(w, '_sr', { value: K, enumerable: false, configurable: true, writable: true });
    return K;
  }
  // a box that stops you: what is drawn on it is its own business. o.cap: the cap it is part of
  const stop = (w, x0, y0, z0, x1, y1, z1, surf, o) => { const c = w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'stone', tag: o && o.tag }); c.vis = true; c.noFire = true; c.mk = surf === 'wood' ? 'srStem' : surf === 'grass' ? 'srMoss' : 'srRock'; if (o && o.cap) { c.srCap = o.cap; c.noFire = true; } return c; };
  const both = (w, mk, x0, y0, z0, x1, y1, z1, o) => { const K = kit(w), c = stop(w, x0, y0, z0, x1, y1, z1, (o && o.surf) || (mk === 'srRock' ? 'stone' : 'wood'), o); K.draw(() => K.box(mk, x0, y0, z0, x1, y1, z1, o)); return c; };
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

  // ================================================================ mushrooms
  // the outline of a stem: how far its skin is from its middle, at the angle a and the height y over its foot. R its radius
  function trunkFn(R, seed, o) {
    const n = 4 + Math.floor(hsh(seed, 1, 20) * 3), ph = hsh(seed, 2, 21) * TAU, fl = (o && o.flare) === undefined ? 0.16 : o.flare, lob = (o && o.lobe) === undefined ? 0.05 : o.lobe;
    return (a, y) => R * (1 + fl * Math.exp(-Math.max(0, y) / (0.5 + R * 0.5)) + lob * Math.cos(n * a + ph + 0.3 * Math.sin(a * 2 + y * 0.2)) + 0.018 * Math.sin(a * 9 + ph * 3 + y * 0.5));
  }
  // the boxes of a round thing that stands: f(a, y) its outline, through the heights ys
  function roundStop(w, x, z, f, ys, surf, o) {
    for (let k = 0; k < ys.length - 1; k++) { const y0 = ys[k], y1 = ys[k + 1], ym = (y0 + y1) / 2; let R = 0; for (let i = 0; i < 48; i++) R = Math.max(R, f(i / 48 * TAU, ym)); raster(w, x - R, z - R, x + R, z + R, (px, pz) => { const r = Math.hypot(px - x, pz - z); return r < R * 0.8 || r <= f(Math.atan2(pz - z, px - x), ym); }, k === 0 && y0 < 0.1 ? -1 : y0, y1, surf || 'wood', Math.max(0.25, Math.min(0.5, R / 4)), o); }
  }
  // ---- a cap: o { x, z, R its radius, y0 the height of its rim, h how much higher its middle is, pal, seed, kind }. Its face: y0 + h * dome(q), q from
  // the middle (0) to the rim (1). Every one of them is in w.srCaps
  const dome = (q) => Math.pow(Math.max(0, 1 - Math.pow(q, 2.3)), 0.62), domeQ = (v) => Math.pow(Math.max(0, 1 - Math.pow(cl(v, 0, 1), 1 / 0.62)), 1 / 2.3);
  const rimFn = (c) => { const ph = hsh(c.seed, 3, 22) * TAU; return (a) => c.R * (1 + 0.028 * Math.sin(3 * a + ph) + 0.018 * Math.sin(5 * a + ph * 2.3)); };
  // the height of a cap's face over (x, z); -1 off it
  SR.capY = (c, x, z) => { const dx = x - c.x, dz = z - c.z, q = Math.hypot(dx, dz) / rimFn(c)(Math.atan2(dz, dx)); return q > 1 ? -1 : c.y0 + c.h * dome(q); };
  // which way its face looks there (level part; 0 in the middle)
  SR.capN = (c, x, z) => { const e = 0.15, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d < 0.05) return { x: 0, z: 0, s: 0 }; const q = Math.min(0.92, d / c.R), s = (dome(q) - dome(q + e / c.R)) * c.h / e; return { x: dx / d, z: dz / d, s: s / Math.sqrt(1 + s * s) }; };
  function cap(w, o) {
    const K = kit(w), c = Object.assign({ kind: 'mid', r: 0.5, seed: Math.round(o.x * 31 + o.z * 17 + o.R * 7) }, o), P = PAL[c.pal || 0], rim = rimFn(c), sm = c.kind === 'small', lip = Math.min(0.55, 0.1 + c.R * 0.05); c.top = c.y0 + c.h; (w.srCaps || (w.srCaps = [])).push(c);
    // the boxes: the foot of a low one goes down to the ground and is too high to step up (a foe goes round it); the rest in steps of half a metre
    const ys = sm ? [c.gy, c.y0 + c.h * 0.62, c.top] : (() => { const n = Math.max(2, Math.round(c.h / 0.5)); return Array.from({ length: n + 1 }, (q, i) => c.y0 + c.h * i / n); })();
    for (let k = 0; k < ys.length - 1; k++) { const ya = ys[k], yb = ys[k + 1], q = k === 0 ? (sm ? 0.97 : domeQ((yb - c.y0) / c.h * 0.45)) : domeQ(((ya + yb) / 2 - c.y0) / c.h), R = c.R * 1.05 * q; raster(w, c.x - R, c.z - R, c.x + R, c.z + R, (px, pz) => { const dx = px - c.x, dz = pz - c.z, d = Math.hypot(dx, dz); return d < c.R * 0.94 * q || d <= rim(Math.atan2(dz, dx)) * q; }, k === 0 ? (sm ? c.gy - 0.5 : c.y0 - lip * 0.6) : ya, yb, 'grass', cl(c.R / 7, 0.3, 0.9), { cap: c }); }
    const big = c.kind === 'giant', lit = o.lit === undefined ? 1 : o.lit;
    if (!sm) { const g = P.gill; K.emit(c.x, c.y0 - 0.5, c.z, g, (big ? 3.6 : 2.1) * lit, c.R * 0.9); if (big) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + c.seed, q = c.R * 0.62; K.emit(c.x + Math.cos(a) * q, c.gy + 3.2, c.z + Math.sin(a) * q, g, 3.6 * lit, 5.6); } else if (c.y0 - c.gy > 2.5) K.emit(c.x + c.r * 1.6, c.gy + 1.8, c.z + c.r, g, 3.2 * lit, 3.8); w.addLight(c.x + (big ? c.r + 1.4 : 0.9), c.y0 - (big ? 2.6 : 0.9), c.z + 0.6, { flame: 0, emit: false, steady: true, intensity: (big ? 20 : 10) * lit, range: big ? c.R * 2.3 : 8 + c.R, color: '#' + new THREE.Color(...g).getHexString(), prio: big ? 1.05 : 0.85 }); }
    else K.emit(c.x, c.y0 + 0.1, c.z, P.gill, 1.5, 2.2);
    { const t = P.cap, m = Math.max(t[0], t[1], t[2]); K.emit(c.x, c.top + (sm ? 0.9 : 1.6), c.z, [t[0] / m, t[1] / m, t[2] / m], sm ? 0.9 : 1.5, sm ? 1.5 : c.R * 0.75); }
    K.draw(() => {
      const N = Math.round(cl(c.R * 7, 28, 76)), qs = big ? [0, 0.14, 0.28, 0.42, 0.55, 0.67, 0.78, 0.87, 0.94, 0.985, 1] : sm ? [0, 0.3, 0.55, 0.78, 0.93, 1] : [0, 0.2, 0.4, 0.58, 0.74, 0.88, 0.96, 1], m = qs.length - 1, rep = Math.max(2, Math.round(c.R * 1.3)), low = (a) => c.y0 - lip * (0.72 + 0.28 * Math.sin(a * 7 + c.seed));
      const at = (a, q) => { const r = rim(a) * q; return [c.x + Math.cos(a) * r, c.y0 + c.h * dome(q), c.z + Math.sin(a) * r]; };
      // the skin: dark over its middle, the light from under it coming through where it is thin
      K.skin('srCap', N, m + 1, (i, j) => { const a = (i % N) / N * TAU; if (j > m) { const p = at(a, 1.012); p[1] = lerp(c.y0, low(a), 0.62); return p; } return at(a, qs[j]); }, { wrap: true, uv: (i, j) => [i / N * rep, (j > m ? 1.06 : qs[j]) * c.R / 2.6], c: (i, j, x, y, z) => { const q = j > m ? 1.05 : qs[j], th = ss(0.62, 1.04, q), k = (0.72 + 0.34 * ss(0.1, 0.9, q)) * (0.92 + 0.14 * wav(x * 1.1, z * 1.1, c.seed % 9)); return mix3(mul(P.cap, k * 1.5), mul(P.gill, 2.1), th * 0.55); } });
      // (and the thin edge of it, alight: by it every cap is seen as what it is, in the dark and from above)
      K.skin('srSpot', N, 2, (i, j) => { const a = (i % N) / N * TAU, p = at(a, [1.014, 1.0, 0.965][j]); p[1] = [lerp(c.y0, low(a), 0.60), low(a), low(a) + 0.05][j]; return p; }, { wrap: true, raw: true, uv: () => [0, 0], c: (i, j) => mul(P.gill, [0.95, 1.55, 1.2][j] * (sm ? 0.8 : 1)) });
      // the spots on it: what was left of its veil, pale and faintly alight
      const ns = sm ? 6 : big ? 24 : 12; for (let i = 0; i < ns; i++) { const a = i * 2.399 + c.seed, q = Math.sqrt((i + 0.6) / ns) * 0.88, s = (sm ? 0.07 : big ? 0.26 : 0.14) * (0.6 + 0.9 * hsh(i, c.seed, 23)), p = at(a, q), nn = SR.capN(c, p[0], p[2]), up = Math.sqrt(1 - nn.s * nn.s), e1 = V(-nn.z, 0, nn.x), e2 = V(nn.x * up, -nn.s, nn.z * up), n0 = [nn.x * nn.s, up, nn.z * nn.s]; if (e1.lengthSq() < 0.5) { e1.set(1, 0, 0); e2.set(0, 0, -1); } K.skin('srSpot', 7, 1, (u, v) => { const b = u / 7 * TAU, r = v ? s * (1 + 0.2 * Math.sin(b * 3 + i)) : 0, h = v ? -0.01 : s * 0.45; return [p[0] + n0[0] * h + (e1.x * Math.cos(b) + e2.x * Math.sin(b)) * r, p[1] + n0[1] * h + (e1.y * Math.cos(b) + e2.y * Math.sin(b)) * r, p[2] + n0[2] * h + (e1.z * Math.cos(b) + e2.z * Math.sin(b)) * r]; }, { flip: true, raw: true, uv: () => [0, 0], c: (u, v) => mul(P.spot, (v ? 0.34 : 0.72) * (sm ? 1.1 : 1)) }); }
      if (sm) { K.skin('srStem', N, 1, (i, j) => { const a = (i % N) / N * TAU, r = rim(a) * (j ? 0.9 : 0.97); return [c.x + Math.cos(a) * r, j ? c.gy - 0.05 : low(a) + 0.04, c.z + Math.sin(a) * r]; }, { wrap: true, uv: (i, j) => [i / N * 2, j * 0.2], c: [0.5, 0.46, 0.5] }); K.flat('srHalo', c.x, c.gy + 0.05, c.z, c.R * 2.1, 0, mul(P.gill, 0.16)); return; }
      // under it: the light itself, and the gills that stand in it
      const r0 = c.r * 1.04, yi = (q) => low(0) * 0 + c.y0 - lip * 0.5 + c.h * 0.16 * (1 - q), inn = (a, q) => { const r = lerp(r0, rim(a) * 0.968, q); return [c.x + Math.cos(a) * r, lerp(yi(q), low(a) + 0.04, ss(0.85, 1, q)), c.z + Math.sin(a) * r]; }, GQ = [0, 0.3, 0.6, 0.85, 1];
      K.skin('srGill', N, 4, (i, j) => inn((i % N) / N * TAU, GQ[j]), { raw: true, flip: true, uv: () => [0, 0], c: (i, j) => mul(P.gill, [1.9, 1.5, 1.05, 0.8, 0.95][j] * lit) });
      const nb = Math.round(cl(c.R * 10, 20, 84)), G0 = K.g('srGill'); if (G0) for (let i = 0; i < nb; i++) { const a = (i + 0.3 * hsh(i, c.seed, 24)) / nb * TAU, d = Math.min(0.55, 0.10 + c.R * 0.045), QQ = [0.02, 0.35, 0.7, 0.97], n = [-Math.sin(a), 0, Math.cos(a)]; for (let s = 0; s < 3; s++) { const A = inn(a, QQ[s]), B = inn(a, QQ[s + 1]), d0 = d * [0.5, 1, 1, 0.25][s], d1 = d * [0.5, 1, 1, 0.25][s + 1], hi = mul(P.gill, 0.85 * lit), lo = mul(P.gill, 0.16 * lit); quad(G0, [[A[0], A[1] - d0, A[2]], [B[0], B[1] - d1, B[2]], B, A], n, [[0, 0], [0, 0], [0, 0], [0, 0]], [lo, lo, hi, hi]); } }
      // what hangs from its edge; the light standing in the air under it
      if (big || c.R > 3) { const n = Math.round(c.R * (big ? 1.3 : 0.9)); for (let i = 0; i < n; i++) { const a = (i + hsh(i, c.seed, 25)) / n * TAU, p = at(a, 0.99), l = (big ? 1.0 : 0.5) + (big ? 2.2 : 0.9) * hsh(c.seed, i, 26); K.beads(p[0], low(a) + 0.05, p[2], a + PI / 2, 1.1, l, mul(P.gill, 0.9)); } }
      const H0 = Math.min(c.y0 - c.gy, big ? 8 : 3.4); K.skin('srBeam', 26, 2, (i, j) => { const a = (i % 26) / 26 * TAU, r = rim(a) * [0.90, 0.97, 1.02][j]; return [c.x + Math.cos(a) * r, c.y0 - lip - H0 * [0, 0.45, 1][j], c.z + Math.sin(a) * r]; }, { raw: true, wrap: true, uv: () => [0, 0], c: (i, j) => mul(P.gill, [0.075, 0.03, 0][j] * lit * (0.6 + 0.4 * Math.sin(i * 2.7 + c.seed))) });
      K.flat('srHalo', c.x, c.gy + 0.05, c.z, c.R * 1.5, 0, mul(P.gill, (big ? 0.13 : 0.15) * lit));
    });
    return c;
  }
  // a mushroom that stands, cap and stem. o: as cap's, and gy the ground it stands on, r the radius of its stem. Nobody walks up it
  function shroom(w, o) {
    const K = kit(w), c = cap(w, Object.assign({ gy: 0 }, o)), P = PAL[c.pal || 0], x = c.x, z = c.z, gy = c.gy; if (c.kind === 'small') return c;
    const f0 = trunkFn(c.r, c.seed, o), L = c.y0 - gy, f = (a, y) => f0(a, y) * (1 + 0.10 * Math.sin(PI * cl(y / L, 0, 1)) * (c.r > 1 ? 1 : 0)); c.f = f;
    raster(w, x - c.r * 1.3, z - c.r * 1.3, x + c.r * 1.3, z + c.r * 1.3, (px, pz) => Math.hypot(px - x, pz - z) <= f0(Math.atan2(pz - z, px - x), 1.6) * 1.01, gy - 1, c.y0, 'wood', Math.max(0.22, Math.min(0.5, c.r / 4)));
    K.draw(() => {
      const seg = Math.round(cl(c.r * 12, 9, 30)), ys = []; for (let y = -0.1; y < L - 0.3;) { ys.push(y); y += y < 1 ? 0.35 : y < 3 ? 0.9 : 1.7; } ys.push(L - 0.05); const n = ys.length - 1, rep = Math.max(1, Math.round(TAU * c.r / 2));
      K.skin('srStem', seg, n, (i, j) => { const a = (i % seg) / seg * TAU, r = f(a, ys[j]); return [x + Math.cos(a) * r, gy + ys[j], z + Math.sin(a) * r]; }, { wrap: true, uv: (i, j) => [i / seg * rep, ys[j] / 2], c: (i, j) => { const t = ys[j] / L; return mix3([0.62, 0.60, 0.70], mix3([1, 0.96, 0.98], P.gill, 0.25), ss(0.1, 1, t)).map((v) => v * (0.55 + 0.45 * ss(0, 1.6, ys[j]))); } });
      if (c.r >= 0.6) K.skin('srVein', seg, n, (i, j) => { const a = (i % seg) / seg * TAU, r = f(a, ys[j]) * 1.008 + 0.01; return [x + Math.cos(a) * r, gy + ys[j], z + Math.sin(a) * r]; }, { wrap: true, raw: true, uv: (i, j) => [i / seg * Math.max(2, Math.round(c.r * 2.4)), ys[j] / 2 + c.seed % 13], c: (i, j) => mul(mix3(THREAD, P.gill, ss(0.15, 0.8, ys[j] / L)), (c.r > 1.2 ? 0.95 : 0.7) * (0.35 + 0.65 * ss(0, 1.2, ys[j]))) });
      // (a skirt of its torn veil, high up on the great ones; moss at its foot; the threads it stands on run out over the ground)
      if (c.r > 1.2) { const y = L * 0.80; K.skin('srRockD', 30, 3, (i, j) => { const a = (i % 30) / 30 * TAU, r = f(a, y) * [1.0, 1.25, 1.55, 1.72][j] + (j > 1 ? 0.10 * Math.sin(a * 11 + c.seed) : 0); return [x + Math.cos(a) * r, gy + y - [0, 0.12, 0.55, 1.25][j] - (j === 3 ? 0.25 * Math.sin(a * 7 + c.seed * 2) : 0), z + Math.sin(a) * r]; }, { uv: (i, j) => [i / 30 * 3, j * 0.2], c: mix3([1.5, 1.45, 1.5], mul(P.gill, 1.7), 0.35) }); }
      K.skin('srMoss', seg, 2, (i, j) => { const a = (i % seg) / seg * TAU, r = f(a, 0.05) + [0.02, 0.16, 0.5][j] * (1 + 0.5 * Math.sin(a * 5 + c.seed)) * Math.min(1, 0.4 + c.r * 0.4), y = [0.42, 0.20, -0.03][j] * Math.min(1, 0.5 + c.r * 0.4); return [x + Math.cos(a) * r, gy + y, z + Math.sin(a) * r]; }, { wrap: true, uv: (i, j, px, py, pz) => [px / 2, pz / 2 + py], c: [1, 1, 1] });
      if (gy < 0.1) K.flat('srNet', x, 0.045, z, c.r * 1.6 + c.R * 0.72, c.seed, mul(THREAD, c.kind === 'giant' ? 0.60 : 0.42));
      const nt = Math.round(3 + c.r * 3); for (let i = 0; i < nt; i++) { const a = i * 2.4 + c.seed, r = f(a, 0) + 0.25 + 0.9 * hsh(i, c.seed, 27); tiny(K, x + Math.cos(a) * r, gy, z + Math.sin(a) * r, 0.14 + 0.28 * hsh(c.seed, i, 28), P.gill, i, 0.8); }
    });
    return c;
  }
  // a little one, no higher than the knee: nobody is stopped by it. c: its light, k how strong
  function tiny(K, x, y, z, s, c, seed, k) {
    const G0 = K.g('srGlow'); if (!G0) return; const l = (hsh(x, z, 29) - 0.5) * 0.5 * s, l2 = (hsh(z, x, 30) - 0.5) * 0.5 * s, h = s * 1.5, r = s * 0.62, x1 = x + l, z1 = z + l2, N = 7;
    K.skin('srStem', 5, 1, (i, j) => { const a = (i % 5) / 5 * TAU, q = s * (j ? 0.09 : 0.13); return [(j ? x1 : x) + Math.cos(a) * q, y - 0.03 + (h + 0.03) * j, (j ? z1 : z) + Math.sin(a) * q]; }, { wrap: true, raw: true, uv: (i, j) => [i / 5, j * 0.3], c: (i, j) => mul(c, (j ? 1.1 : 0.25) * k) });
    K.skin('srGlow', N, 3, (i, j) => { const a = (i % N) / N * TAU, q = r * [0, 0.62, 1, 0.9][j]; return [x1 + Math.cos(a) * q, y + h + s * [0.44, 0.30, -0.04, -0.10][j], z1 + Math.sin(a) * q]; }, { wrap: true, raw: true, uv: () => [0, 0], c: (i, j) => mul(c, [0.34, 0.48, 1.25, 1.6][j] * k) });
  }
  // a group of them round (x, z)
  function clump(K, x, y, z, n, s, c, k, seed) { for (let i = 0; i < n; i++) { const a = i * 2.399 + seed, r = s * 1.5 * Math.sqrt(i) * (0.7 + 0.5 * hsh(i, seed, 31)); tiny(K, x + Math.cos(a) * r, y, z + Math.sin(a) * r, s * (0.5 + 0.7 * hsh(seed, i, 32)), c, i, k); } }

  // ---- a great one that fell long ago: its stem along the ground from u0 to u1 (ax), its cap on its edge at the u1 end, half sunk. Cover
  function fallen(w, ax, u0, u1, c0, pal, seed) {
    const K = kit(w), X = ax === 'x', R = 1.0, yc = 0.72, P = PAL[pal], sg = u1 > u0 ? 1 : -1, RC = 2.9, cy = 0.15, th = 1.5, ho = (y) => Math.sqrt(Math.max(0, R * R - (y - yc) * (y - yc))), a0 = Math.min(u0, u1), a1 = Math.max(u0, u1);
    const put = (p0, p1, v0, v1, y0, y1, o, s) => stop(w, X ? p0 : c0 + v0, y0, X ? c0 + v0 : p0, X ? p1 : c0 + v1, y1, X ? c0 + v1 : p1, s || 'wood', o);
    put(a0, a1, -R * 0.96, R * 0.96, -0.6, yc + 0.5); put(a0, a1, -ho(yc + 0.72), ho(yc + 0.72), yc + 0.5, yc + R - 0.04);
    const C = { kind: 'fallen', x: X ? u1 + sg * 0.5 : c0, z: X ? c0 : u1 + sg * 0.5, R: 0.6, y0: cy + RC - 0.5, h: 0.5, top: cy + RC, pal, seed, r: 0, gy: 0 }; w.srCaps.push(C);
    // (its boxes: across it in strips, in each as thick as it is there)
    const nv = 8; for (let i = 0; i < nv; i++) { const v0 = -RC + 2 * RC * i / nv, v1 = -RC + 2 * RC * (i + 1) / nv, vm = (v0 + v1) / 2, yt = cy + Math.sqrt(Math.max(0.1, RC * RC - vm * vm)), ny = 3; for (let j = 0; j < ny; j++) { const y0 = j ? yt * j / ny : -0.5, y1 = yt * (j + 1) / ny, q = Math.hypot(vm, Math.max(0, yt * (j + 0.5) / ny - cy)) / RC, t = Math.max(0.3, th * dome(q)); put(Math.min(u1 - sg * 0.1, u1 + sg * t), Math.max(u1 - sg * 0.1, u1 + sg * t), v0, v1, y0, y1, { cap: C }, 'grass'); } }
    K.emit(X ? u1 - sg * 1.2 : c0, 1.5, X ? c0 : u1 - sg * 1.2, P.gill, 1.1, 3.2); w.addLight(X ? u1 - sg * 1.6 : c0 + 1.2, 1.5, X ? c0 + 1.2 : u1 - sg * 1.6, { flame: 0, emit: false, steady: true, intensity: 7, range: 9, color: '#' + new THREE.Color(...P.gill).getHexString(), prio: 0.7 });
    K.draw(() => {
      const L = a1 - a0, m = Math.max(4, Math.round(L / 1.1)), N = 18, at = (a, u, r) => (X ? [u, yc + Math.sin(a) * r, c0 + Math.cos(a) * r] : [c0 + Math.cos(a) * r, yc + Math.sin(a) * r, u]);
      K.skin('srStem', N, m, (i, j) => { const a = (i % N) / N * TAU, u = lerp(a0, a1, j / m); return at(a, u, R * (1 + 0.05 * wav(a * 3, u, seed % 11))); }, { wrap: true, uv: (i, j) => [i / N * 3, j / m * L / 2], c: (i, j, x, y) => mul([0.72, 0.66, 0.68], 0.5 + 0.5 * ss(0, 1, y)) });
      K.skin('srMoss', N, 2, (i, j) => at((i % N) / N * TAU, u0 - sg * 0.04 * j, R * (1.03 - j * 0.5)), { flip: (sg > 0) !== X, uv: (i, j, x, y, z) => [(X ? z : x) / 2, y / 2], c: [0.9, 1, 0.95] });
      // (moss along its back, little ones on it)
      K.skin('srMoss', 6, m, (i, j) => { const a = PI / 2 + (i / 6 - 0.5) * (1.3 + 0.4 * Math.sin(j * 1.9 + seed)), u = lerp(a0 + 0.1, a1 - 0.1, j / m); return at(a, u, R * (1 + 0.05 * wav(a * 3, u, seed % 11)) + (i === 0 || i === 6 ? -0.02 : 0.05)); }, { flip: X, uv: (i, j, x, y, z) => [x / 2, z / 2], c: [1.05, 1.1, 1.05] });
      for (let i = 0; i < 5; i++) { const u = lerp(a0, a1, 0.1 + 0.17 * i), a = PI / 2 + (hsh(i, seed, 33) - 0.5) * 1.1, p = at(a, u, R * 0.97); tiny(K, p[0], p[1], p[2], 0.13 + 0.16 * hsh(seed, i, 34), P.gill, i, 0.9); }
      const F0 = (r, a, d) => { const v = Math.cos(a) * r, y = Math.max(-0.15, cy + Math.sin(a) * r); return X ? [u1 + sg * d, y, c0 + v] : [c0 + v, y, u1 + sg * d]; }, M = 30, qs = [0, 0.3, 0.55, 0.76, 0.91, 1];
      K.skin('srCap', M, 5, (i, j) => F0(RC * qs[j], (i % M) / M * TAU, th * dome(qs[j])), { flip: (sg > 0) !== X, uv: (i, j) => [i / M * 4, qs[j] * 1.1], c: (i, j) => mix3(mul(P.cap, 1.25), mul(P.gill, 1.4), ss(0.7, 1, qs[j]) * 0.4) });
      K.skin('srGill', M, 2, (i, j) => F0(RC * [0.34, 0.7, 1][j], (i % M) / M * TAU, -0.02), { raw: true, flip: (sg > 0) === X, uv: () => [0, 0], c: (i, j) => mul(P.gill, [1.0, 0.7, 0.9][j]) });
      const G0 = K.g('srGill'); if (G0) for (let i = 0; i < 46; i++) { const a = i / 46 * TAU, A = F0(RC * 0.34, a, -0.02), B = F0(RC * 0.97, a, -0.02), d = (X ? [-sg * 0.22, 0, 0] : [0, 0, -sg * 0.22]), lo = mul(P.gill, 0.12), hi = mul(P.gill, 0.55); quad(G0, [[A[0] + d[0], A[1], A[2] + d[2]], [B[0] + d[0] * 0.4, B[1], B[2] + d[2] * 0.4], B, A], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], [lo, lo, hi, hi]); }
    });
    return C;
  }
  // ---- rocks: too high to step up, low enough to shoot over
  function boulder(w, x, z, R, h, seed) {
    const K = kit(w), f = (a, y) => R * (1 + 0.13 * Math.sin(a * 2 + seed) + 0.08 * Math.sin(a * 5 + seed * 3 + y * 2)) * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, y) / h, 3.4)), 0.40), ys = [0, 0.72, 1];
    for (let k = 0; k < 2; k++) { const y0 = ys[k] * h, y1 = ys[k + 1] * h, ym = k ? h * 0.86 : h * 0.4; raster(w, x - R * 1.3, z - R * 1.3, x + R * 1.3, z + R * 1.3, (px, pz) => Math.hypot(px - x, pz - z) <= f(Math.atan2(pz - z, px - x), ym), k ? y0 : -0.5, y1 - (k ? 0.04 * h : 0), 'stone', Math.max(0.3, R / 4)); }
    K.draw(() => { const N = 18, yy = [-0.1, 0.2, 0.42, 0.62, 0.78, 0.9, 0.97, 1]; K.skin('srRock', N, 7, (i, j) => { const a = (i % N) / N * TAU, y = yy[j] * h, r = f(a, y) * (1 + 0.05 * wav(a * 4, y * 3, seed % 9)); return [x + Math.cos(a) * r, Math.min(y, h * 0.96), z + Math.sin(a) * r]; }, { wrap: true, uv: (i, j, px, y, pz) => [(px + pz * 0.6) / 2.4, (y + pz * 0.7) / 2.4], c: (i, j, px, y, pz, ny) => mul(mix3([1.1, 1.1, 1.15], [0.66, 1.0, 0.8], ss(0.35, 0.85, Math.abs(ny)) * 0.8), 0.66 + 0.34 * ss(0, 0.7, y)) }); if (hsh(x, z, 35) < 0.6) { const a = seed * 1.7, r = R * 1.15; clump(K, x + Math.cos(a) * r, 0, z + Math.sin(a) * r, 5, 0.16, hsh(z, x, 36) < 0.5 ? THREAD : [0.35, 1, 0.85], 0.75, seed); } });
  }
  // ---- a shelf of rock one walks up to: its top at y, a rounded square of half widths ax, az about (x, z); the way up runs along its side sz (-1 the
  // north one, 1 the south), rising toward dx
  function mesa(w, x, z, ax, az, y, dx, sz, seed) {
    const K = kit(w), E = 4.5, rf = (a) => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return Math.pow(Math.pow(c / ax, E) + Math.pow(s / az, E), -1 / E) * (1 + 0.022 * Math.sin(a * 5 + seed) + 0.014 * Math.sin(a * 11 + seed * 2)); };
    raster(w, x - ax * 1.1, z - az * 1.1, x + ax * 1.1, z + az * 1.1, (px, pz) => Math.hypot(px - x, pz - z) <= rf(Math.atan2(pz - z, px - x)), -1, y, 'stone', 0.5);
    const WD = 3.7, v0 = z + sz * (az - 0.7), v1 = z + sz * (az + WD), ua = x - dx * (ax + 1.9), ub = x + dx * ax * 0.36, uc = x + dx * ax * 0.86, n = Math.ceil(y / 0.24), lo = Math.min(v0, v1), hi = Math.max(v0, v1), hU = (u) => y * cl((u - ua) / (ub - ua), 0, 1);
    for (let i = 0; i < n; i++) { const p = lerp(ua, ub, i / n), q = lerp(ua, ub, (i + 1) / n); stop(w, Math.min(p, q), -1, lo, Math.max(p, q), y * (i + 0.5) / n, hi, 'stone', { tag: 'ramp' }); } stop(w, Math.min(ub, uc), -1, lo, Math.max(ub, uc), y, hi, 'stone', { tag: 'ramp' });
    w.srMesas.push({ x, z, ax, az, y, dx, sz, ua, ub, uc, lo, hi }); w.platTops.push({ x0: x - ax * 0.8, z0: z - az * 0.8, x1: x + ax * 0.8, z1: z + az * 0.8, y, cx: x, cz: z });
    K.draw(() => {
      const N = 60, ys = [-0.1, 0.5, 1.2, 2, 2.6, 1], st = (v) => mul([1, 1.02, 1.1], v); ys[5] = y - 0.06; ys[4] = Math.min(ys[4], y - 0.3);
      K.skin('srRock', N, 5, (i, j) => { const a = (i % N) / N * TAU, yy = ys[j], r = rf(a) + (j === 5 ? -0.03 : 0.10 * wav(a * 9, yy * 1.3, seed % 7) * (j === 0 ? 0.4 : 1)) + (j < 2 ? 0.12 - j * 0.08 : 0); return [x + Math.cos(a) * r, yy, z + Math.sin(a) * r]; }, { wrap: true, uv: (i, j) => [i / N * 11, ys[j] / 4], c: (i, j) => st(0.62 + 0.38 * ss(0, 1.4, ys[j])) });
      K.skin('srMoss', N, 5, (i, j) => { const a = (i % N) / N * TAU, q = [0, 0.35, 0.65, 0.88, 0.99, 1.012][j], r = rf(a) * q; return [x + Math.cos(a) * r, y + (j === 5 ? -0.10 : j === 4 ? 0.0 : 0.012 + 0.02 * wav(a * 3, q * 7, 2)), z + Math.sin(a) * r]; }, { uv: (i, j, px, py, pz) => [px / 2, pz / 2], c: (i, j, px, py, pz) => mix3([1, 1, 1], [1.1, 0.92, 0.9], ss(-0.2, 0.6, wav(px * 0.4, pz * 0.4, 3)) * 0.6) });
      // the way up: trodden, paler than what is beside it
      const m = 14, e = 0.03; K.skin('srSoil', 5, m, (i, j) => { const u = lerp(ua, uc, j / m), v = lerp(lo, hi, i / 5), q = i === 0 || i === 5 ? 0 : 0.03 * wav(u, v, 5); return [u, hU(u) + e + q, v]; }, { flip: dx < 0, uv: (i, j, px, py, pz) => [px / 5, -pz / 5], c: (i, j) => mul([1.65, 1.5, 1.4], i === 0 || i === 5 ? 0.8 : 1) });
      for (const v of [v1]) K.skin('srRock', m, 3, (i, j) => { const u = lerp(ua, uc, i / m), h = hU(u) + e; return [u, lerp(-0.1, h, j / 3), v + sz * (j === 3 ? -0.0 : 0.07 * wav(u * 1.3, j * 1.7, 8) * Math.min(1, h))]; }, { flip: dx * sz < 0, uv: (i, j, px, py) => [px / 4, py / 4], c: (i, j, px, py) => st(0.64 + 0.36 * ss(0, 1.2, py)) });
      for (const [u, s] of [[uc, 1]]) K.skin('srRock', 5, 3, (i, j) => [u + dx * 0.02 * s, lerp(-0.1, y + e, j / 3), lerp(lo, hi, i / 5)], { flip: dx > 0, uv: (i, j, px, py, pz) => [pz / 4, py / 4], c: (i, j, px, py) => st(0.64 + 0.36 * ss(0, 1.2, py)) });
      // (the gold-white ones stand along its edge: a way one can go)
      for (let i = 0; i < 6; i++) { const u = lerp(ua, uc, (i + 0.4) / 6), h = hU(u) + e; tiny(K, u, h, v1 - sz * 0.22, 0.18 + 0.12 * hsh(u, i, 37), GOLD, i, 0.72); }
      for (let i = 0; i < 9; i++) { const a = i * 0.7 + seed, r = rf(a) * (0.90 + 0.06 * hsh(i, seed, 38)); tiny(K, x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0.12 + 0.2 * hsh(seed, i, 39), THREAD, i, 0.8); }
      K.flat('srNet', x, y + 0.05, z, Math.min(ax, az) * 0.94, seed, mul(THREAD, 0.34));
    });
    K.emit(x, y + 0.5, z, THREAD, 0.35, 3.5); for (let i = 0; i < 3; i++) K.emit(lerp(ua, uc, (i + 0.5) / 3), y * (i + 0.5) / 3 + 0.7, v1 - sz * 0.4, GOLD, 0.34, 2.2);
  }
  // ---- shallow water: to the ankle at most, nobody is slowed by it. An outline of half widths rx, rz
  function pool(w, x, z, rx, rz, seed) {
    const K = kit(w), rf = (a) => { const c = Math.cos(a) / rx, s = Math.sin(a) / rz; return (1 + 0.10 * Math.sin(a * 3 + seed) + 0.06 * Math.sin(a * 5 + seed * 1.7)) / Math.sqrt(c * c + s * s); }; w.srPools.push({ x, z, rx, rz, f: rf }); K.emit(x, 0.3, z, THREAD, 0.5, Math.min(rx, rz) * 0.8);
    K.draw(() => { const N = 44, qs = [0, 0.3, 0.55, 0.74, 0.87, 0.95, 1], mR = Math.min(rx, rz); K.skin('srWater', N, 6, (i, j) => { const a = (i % N) / N * TAU, r = rf(a) * qs[j]; return [x + Math.cos(a) * r, 0.05, z + Math.sin(a) * r]; }, { raw: true, uv: (i, j) => [(1 - qs[j]) * mR / 2.2, 0], c: (i, j, px, py, pz) => { const c = [0.03, 0.08, 0.14]; for (const q of w.srCaps) { if (q.kind === 'small' || q.kind === 'fallen') continue; const d = Math.hypot(q.x - px, q.z - pz) / (q.R + 2.5), k = (q.kind === 'giant' ? 0.5 : 0.34) / (1 + d * d * 4), g = PAL[q.pal || 0].gill; c[0] += g[0] * k; c[1] += g[1] * k; c[2] += g[2] * k; } const m = Math.max(c[0], c[1], c[2]), e = m > 0.3 ? (0.3 + (m - 0.3) / (1 + (m - 0.3) * 2.2)) / m : 1; return c.map((v) => v * e); } });
      for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + 0.2 * hsh(i, seed, 40), r = rf(a) * (1.02 + 0.07 * hsh(seed, i, 41)), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (Math.abs(w.floorBelow(px, 0.8, pz)) > 0.1) continue; if (i % 3) K.card(CARD.tuft[i % 2], px, -0.03, pz, a * 3, 0.9, 0.55 + 0.4 * hsh(i, 2, 42), 0.1, [0.9, 1.0, 1.05]); else tiny(K, px, 0, pz, 0.12 + 0.16 * hsh(i, 5, 43), [0.35, 1, 0.9], i, 0.7); } });
  }
  // ---- what grows too low to stop anyone. taken(x, z): where none does
  function growth(w, W, D, n, taken, seed) {
    const K = kit(w); K.draw(() => { for (let i = 0; i < n; i++) { const x = 1.5 + hsh(i, seed, 44) * (W - 3), z = 1.5 + hsh(seed, i, 45) * (D - 3), k = hsh(i, seed, 46); if (wav(x * 0.5, z * 0.5, 6) + 0.35 * wav(x * 2, z * 2, 1) < -0.35 + k * 0.5 || taken(x, z)) continue; const y = w.floorBelow(x, 3.6, z); if (y < -0.1 || y > 3.3 || (y > 0.12 && !w.boxFree(x - 0.3, y + 0.1, z - 0.3, x + 0.3, y + 0.5, z + 0.3)) || (y > 0.12 && y < 2.8)) continue;
      if (k > 0.86) { clump(K, x, y, z, 3 + Math.floor(k * 37) % 4, 0.11 + 0.14 * hsh(i, 7, 47), [THREAD, [0.35, 1, 0.88], [0.72, 0.5, 1]][i % 3], 0.62, i % 50); continue; }
      const fr = k < 0.34, cm = k > 0.72, h = fr ? 0.45 + k : cm ? 0.36 : 0.24 + 0.3 * hsh(i, 3, 48), id = fr ? CARD.frond[i % 2] : cm ? CARD.clump[0] : CARD.tuft[i % 2], a = i * 1.7, m = fr ? 3 : 2; for (let q = 0; q < m; q++) K.card(id, x, y - 0.03, z, a + q * PI / m, h * (fr ? 1.9 : 1.3), h, (hsh(i, q, 49) - 0.5) * 0.25, [1.1 + 0.2 * k, 1.15, 1.15]); } });
  }
  // (between the legs of the lamp and under the table of the shed a shot goes through)
  // ---- what people left: a lamp of theirs that still burns low (a tripod, its glass yellowed), a shed of boards, things on the ground
  function lampOf(w, x, z, s, on) {
    const K = kit(w); w.openWork(stop(w, x - 0.22, -0.5, z - 0.22, x + 0.22, 1.63 * s, z + 0.22, 'metal'), [[x - 0.17 * s, 1.2 * s, z - 0.17 * s, x + 0.17 * s, 1.63 * s, z + 0.17 * s]]); if (on) { w.addLight(x, 1.5 * s, z, { flame: 0, emit: false, steady: true, intensity: 6, range: 9, color: '#ffcf86', prio: 0.9 }); K.emit(x, 1.6 * s, z, GOLD, 1.0, 3.2); }
    K.draw(() => { for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + x; K.pipe('srIron', [[x + Math.cos(a) * 0.42 * s, 0, z + Math.sin(a) * 0.42 * s, 0.022], [x, 1.25 * s, z, 0.022]], 5, [1, 0.9, 0.85], {}); } K.box('srIron', x - 0.15 * s, 1.22 * s, z - 0.15 * s, x + 0.15 * s, 1.3 * s, z + 0.15 * s, { g: 0 }); K.box(on ? 'srGlow' : 'srBlack', x - 0.11 * s, 1.3 * s, z - 0.11 * s, x + 0.11 * s, 1.56 * s, z + 0.11 * s, { c: on ? [1.9, 1.35, 0.66] : [1, 1, 1], raw: true, g: 0 }); K.box('srIron', x - 0.17 * s, 1.56 * s, z - 0.17 * s, x + 0.17 * s, 1.63 * s, z + 0.17 * s, { g: 0 }); if (on) K.flat('srHalo', x, 0.055, z, 2.2, 0, mul(GOLD, 0.2)); });
  }
  // a shed against the wall on the side s (-1 west, 1 east), open to the cave; its roof fallen in at one end
  function shed(w, W, z, s) {
    const K = kit(w), x0 = s < 0 ? 1.4 : W - 4.9, x1 = x0 + 3.5, z0 = z - 2.1, z1 = z + 2.1, c = [1.05, 1.0, 0.95], h = 2.25, bk = s < 0 ? x0 : x1 - 0.14; both(w, 'srWood', bk, 0, z0, bk + 0.14, h, z1, { c }); both(w, 'srWood', x0, 0, z0, x1, h, z0 + 0.14, { c }); both(w, 'srWood', x0, 0, z1 - 0.14, x1, h, z1, { c: mul(c, 0.9) }); both(w, 'srWood', x0 - 0.1, h, z0 - 0.15, x1 + 0.2, h + 0.14, z1 + 0.15, { c: mul(c, 0.8) });
    const tx = s < 0 ? x0 + 0.55 : x1 - 0.55; both(w, 'srWood', tx - 0.4, 0.72, z0 + 0.5, tx + 0.4, 0.8, z1 - 0.9, { c: mul(c, 1.1) }); w.openWork(stop(w, tx - 0.35, -0.5, z0 + 0.55, tx + 0.35, 0.72, z1 - 0.95, 'wood')); K.emit((x0 + x1) / 2, 1.5, z, GOLD, 0.5, 2.6);
    K.draw(() => { const fx = s < 0 ? x1 : x0; for (const zz of [z0 + 0.07, z1 - 0.07]) K.box('srWood', fx - 0.09, 0, zz - 0.09, fx + 0.09, h, zz + 0.09, { c: mul(c, 1.1) }); for (const e of [-1, 1]) for (const q of [-1, 1]) K.box('srWood', tx + e * 0.33 - 0.04, 0, (q < 0 ? z0 + 0.58 : z1 - 0.98) - 0.04, tx + e * 0.33 + 0.04, 0.72, (q < 0 ? z0 + 0.58 : z1 - 0.98) + 0.04, { c }); K.box('srIron', tx - 0.2, 0.8, z - 0.9, tx + 0.16, 1.08, z - 0.45, { g: 0 }); K.box('srGlow', tx - 0.06, 0.8, z + 0.2, tx + 0.06, 1.0, z + 0.32, { c: [1.5, 1.05, 0.5], raw: true, g: 0 }); for (let i = 0; i < 9; i++) tiny(K, lerp(x0, x1, hsh(i, z, 50)), h + 0.14, lerp(z0, z1, hsh(z, i, 51)), 0.12 + 0.22 * hsh(i, 3, 52), [0.72, 0.5, 1], i, 0.8); K.flat('srMoss', (x0 + x1) / 2, h + 0.145, z, 1.5, 0, [0.5, 0.6, 0.55]); });
  }
  // ================================================================ the bounds of a place
  const BAY_W = 4.9;
  PAL.push({ cap: [0.62, 0.52, 0.36], gill: GOLD, spot: [1.0, 0.92, 0.72] });   // (5: gold-white, over the gates and nowhere else)
  // the rock that closes a place, from a to b along a side, standing into it here more and there less; grown with shelves of fungus. o.at: where its
  // face is, o.back: how far it goes back, o.most: how far it stands out at the most, o.caps: how many shelves (none given: by its length)
  function wallOf(w, side, W, D, a, b, o) {
    if (b - a < 0.3) return; o = o || {}; const K = kit(w), TOP = w.srTop, X = side === 'W' || side === 'E', n = side === 'W' || side === 'N' ? 1 : -1, at0 = o.at !== undefined ? o.at : n > 0 ? 0 : X ? W : D, L = b - a, most = o.most === undefined ? 1.6 : o.most;
    const ends = (u) => Math.min(o.capA ? 1 : ss(a - 0.01, a + 1.4, u), o.capB ? 1 : ss(b + 0.01, b - 1.4, u));
    const prof = (u, y) => { const big = 0.5 + 0.5 * wav(u * 0.30 + at0, y * 0.10, 5), rib = Math.pow(0.5 + 0.5 * Math.sin(u * 0.95 + 1.3 * Math.sin(u * 0.31 + at0)), 2); return most * ends(u) * (0.12 + 0.56 * big + 0.32 * rib) + 0.16 * Math.exp(-Math.max(0, y) / 0.5) * (most > 0.3 ? 1 : 0) + (y > 3 ? 0.35 * wav(u * 0.7, y * 0.45, 7) * ss(3, 6, y) * Math.min(1, most) : 0) + 2.2 * ss(TOP - 7, TOP + 1, y); };
    // (the boxes: half a metre of wall each, alike ones in one)
    { const k = Math.max(1, Math.round(L / 0.5)), R = []; for (let i = 0; i < k; i++) { const u0 = a + L * i / k, u1 = a + L * (i + 1) / k, d = Math.max(0, prof((u0 + u1) / 2, 1.5)), q = R[R.length - 1]; if (q && Math.abs(q.d - d) < 0.09) q.u1 = u1; else R.push({ u0, u1, d }); } for (const r of R) { const p0 = o.back !== undefined ? o.back : at0 - n * 3, p1 = at0 + n * r.d, e0 = r.u0 - (r.u0 < a + 0.01 && o.capA ? 3 : 0), e1 = r.u1 + (r.u1 > b - 0.01 && o.capB ? 3 : 0); stop(w, X ? Math.min(p0, p1) : e0, -1, X ? e0 : Math.min(p0, p1), X ? Math.max(p0, p1) : e1, TOP + 1, X ? e1 : Math.max(p0, p1)); } }
    K.draw(() => {
      const nu = Math.max(3, Math.round(L / 0.55)), ys = [-0.1, 0.4, 1, 1.8, 3, 4.6, 6.6, 9, 12, 15.5, 19.5, 23.5, 27, 30, 33].filter((y) => y < TOP - 1.5).concat([TOP - 1, TOP + 1.5, TOP + 4.5]);
      K.skin('srRock', nu, ys.length - 1, (i, j) => { const u = a + L * i / nu, y = ys[j], d = prof(u, y); return X ? [at0 + n * d, y, u] : [u, y, at0 + n * d]; }, { flip: X ? n > 0 : n < 0, uv: (i, j) => { const u = a + L * i / nu, y = ys[j]; return [u / 4 + 0.18 * Math.sin(y * 0.4 + u * 0.19 + at0), y / 4 + 0.14 * wav(u * 0.42, y * 0.16, 11)]; }, c: (i, j, x, y, z) => { const u = X ? z : x, g = ss(0.1, 0.7, wav(u * 0.5, y * 0.4, 9)) * (1 - ss(2, 9, y)); return mul(mix3([1, 1.02, 1.1], [0.66, 0.98, 0.82], g * 0.8), (0.60 + 0.40 * ss(0, 1.8, y)) * (1 + 0.18 * wav(u * 0.37, y * 0.3, 13))); } });
      // threads that climb it, little shelves low down and the fine roots that hang from its ledges
      for (let u = a + 2; u < b - 1.5; u += 3.1) { const k = hsh(u, at0, 53), y = 0.3 + 5 * hsh(at0, u, 54), d = prof(u, y); if (k < 0.5) for (let q = 0; q < 4; q++) { const yq = y + q * 0.30 + 0.1, uq = u + 0.5 * Math.sin(q * 2.1 + k * 20), dq = prof(uq, yq); half(K, X ? [at0 + n * dq, yq, uq] : [uq, yq, at0 + n * dq], X ? [n, 0] : [0, n], 0.16 + 0.22 * hsh(uq, q, 55), k < 0.2 ? [0.35, 1, 0.88] : k < 0.36 ? [0.72, 0.5, 1] : THREAD, 0.75); } else { const yq = 4 + 7 * k, dq = prof(u, yq); K.card(CARD.root[k > 0.75 ? 1 : 0], X ? at0 + n * (dq + 0.12) : u, yq, X ? u : at0 + n * (dq + 0.12), X ? PI / 2 : 0, 1.7, -(1.2 + 2.6 * hsh(u, 3, 56)), 0, [0.95, 1.0, 1.15]); } void d; }
    });
    // (the great shelves: caps as any other, half of each in the rock)
    const nc = o.caps === undefined ? Math.floor(L / 11) : o.caps; for (let i = 0; i < nc; i++) { const u = a + L * (i + 0.3 + 0.4 * hsh(i, at0 + a, 57)) / nc, y = (TOP > 20 ? 5.2 : 4.2) + (i % 3) * (TOP > 20 ? 3.1 : 1.2) + 1.6 * hsh(at0, u, 58), R = 1.5 + 1.1 * hsh(u, i, 59), d = prof(u, y); cap(w, { kind: 'shelf', x: X ? at0 + n * (d + 0.15) : u, z: X ? u : at0 + n * (d + 0.15), R, y0: y, h: R * 0.42, r: 0.3, gy: 0, pal: [1, 2, 0, 4, 2, 1][Math.floor(hsh(u, 5, 60) * 6)], lit: 0.8 }); }
  }
  // a little shelf on a wall at p, which looks the way n (level): drawn only, a hand or two deep
  function half(K, p, n, s, c, k) { const N = 6, at = (i, r, y) => { const a = (i / N - 0.5) * PI, e = Math.cos(a) * r, t = Math.sin(a) * r * 1.25; return [p[0] + n[0] * e - n[1] * t, p[1] + y, p[2] + n[1] * e + n[0] * t]; }; K.skin('srGlow', N, 2, (i, j) => at(i, s * [0.2, 0.75, 1][j], s * [0.34, 0.24, 0.02][j]), { raw: true, uv: () => [0, 0], c: (i, j) => mul(c, [0.20, 0.34, 1.0][j] * k) }); K.skin('srGlow', N, 1, (i, j) => at(i, s * [0.2, 1][j], s * [-0.10, 0.0][j]), { raw: true, flip: true, uv: () => [0, 0], c: (i, j) => mul(c, [1.5, 1.2][j] * k) }); }
  // the roof of the cave over x0..x1, z0..z1: rock, teeth of it, roots; and, as far off as stars, what lives on it
  function roof(w, x0, z0, x1, z1) {
    const K = kit(w), TOP = w.srTop, c = stop(w, x0 - 3, TOP, z0 - 12, x1 + 3, TOP + 3, z1 + 3); c.noFire = true; c.navIgnore = true;
    const hy = (x, z) => TOP + 1.2 + 1.5 * wav(x * 0.10, z * 0.12, 4) + 0.5 * wav(x * 0.45, z * 0.4, 6), big = TOP > 20, A = (x1 - x0) * (z1 - z0);
    const nt = Math.round(A / 330), teeth = []; for (let i = 0; i < nt; i++) { const x = lerp(x0 + 3, x1 - 3, hsh(i, 1, 61)), z = lerp(z0 + 3, z1 - 3, hsh(i, 2, 62)), l = (big ? 2.5 : 1) + (big ? 5 : 1.2) * hsh(i, 3, 63), r = l * 0.24 + 0.2; teeth.push([x, z, l, r]); stop(w, x - r * 0.45, TOP - l * 0.6, z - r * 0.45, x + r * 0.45, TOP, z + r * 0.45).navIgnore = true; }
    K.draw(() => {
      const s = 3, nx = Math.ceil((x1 - x0 + 6) / s), nz = Math.ceil((z1 - z0 + 6) / s); K.skin('srRockD', nx, nz, (i, j) => { const x = x0 - 3 + (x1 - x0 + 6) * i / nx, z = z0 - 3 + (z1 - z0 + 6) * j / nz; return [x, hy(x, z), z]; }, { uv: (i, j, x, y, z) => [x / 6, z / 6], c: (i, j, x, y, z) => mul([0.8, 0.84, 1.0], 0.8 + 0.3 * wav(x * 0.3, z * 0.3, 2)) });
      teeth.forEach(([x, z, l, r], i) => K.skin('srRock', 8, 3, (u, j) => { const a = (u % 8) / 8 * TAU, t = j / 3, q = r * [1.5, 0.75, 0.38, 0.02][j] * (1 + 0.15 * Math.sin(a * 3 + i)); return [x + Math.cos(a) * q, TOP + 1.6 - (l + 1.6) * t, z + Math.sin(a) * q]; }, { wrap: true, uv: (u, j) => [u / 8, j * l / 12], c: [0.9, 0.94, 1.05] }));
      const G0 = K.g('srHalo'), ns = Math.round(A / (big ? 9 : 14)); if (G0) for (let i = 0; i < ns; i++) { const x = lerp(x0, x1, hsh(i, 4, 64)), z = lerp(z0, z1, hsh(i, 5, 65)), k = hsh(i, 6, 66), d = 0.5 + 0.5 * wav(x * 0.16, z * 0.14, 8); if (d < 0.25 + 0.3 * k) continue; const q = (big ? 0.14 : 0.07) * (0.6 + 1.3 * k * k), y = hy(x, z) - 0.25, c = mul(k > 0.8 ? [0.55, 1, 0.9] : k > 0.66 ? [0.8, 0.7, 1] : PALE, 0.8 + 1.1 * k); quad(G0, [[x - q, y, z - q], [x + q, y, z - q], [x + q, y, z + q], [x - q, y, z + q]], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], c); }
      for (let i = 0; i < A / 60; i++) { const x = lerp(x0 + 2, x1 - 2, hsh(i, 7, 67)), z = lerp(z0 + 2, z1 - 2, hsh(i, 8, 68)), k = hsh(i, 9, 69), l = (big ? 2.5 : 0.9) + (big ? 6 : 1.2) * k; for (let q = 0; q < 2; q++) if (i % 3) K.card(CARD.root[i % 2], x, hy(x, z), z, k * 9 + q * 1.57, l * 0.55, -l, 0, [0.7, 0.78, 1.0]); else K.beads(x, hy(x, z), z, k * 9 + q * 1.57, 1.4, l, mul(PALE, 0.30)); }
    });
  }
  // ---- the trodden ways: lines of points on the ground, softened; the gold-white ones stand along them on both sides, and on nothing else but what leads on
  const soften = (L) => { for (let k = 0; k < 3; k++) { const o = [L[0]]; for (let i = 0; i + 1 < L.length; i++) { const [a, b] = [L[i], L[i + 1]]; o.push([lerp(a[0], b[0], 0.25), lerp(a[1], b[1], 0.25)], [lerp(a[0], b[0], 0.75), lerp(a[1], b[1], 0.75)]); } o.push(L[L.length - 1]); L = o; } return L; };
  const toWays = (w, x, z) => { let m = 1e9; for (const L of w.srWays) for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = cl(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = (x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
  function markWays(w, step, off) {
    const K = kit(w), put = []; for (const L of w.srWays) { let s = step * 0.5, n = 0; for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let t = s; while (t < l) { const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, sd = n++ % 2 ? 1 : -1, x = a[0] + ux * t - uz * off * sd, z = a[1] + uz * t + ux * off * sd; if (!put.some((p) => Math.hypot(p[0] - x, p[1] - z) < step * 0.62) && toWays(w, x, z) > off * 0.7 && w.boxFree(x - 0.3, 0.05, z - 0.3, x + 0.3, 1, z + 0.3)) { put.push([x, z]); K.emit(x, 0.7, z, GOLD, 2.0, 2.7); } t += step; } s = t - l; } }
    K.draw(() => put.forEach(([x, z], i) => { clump(K, x, 0, z, 3 + i % 2, 0.25, GOLD, 1.0, i); K.flat('srHalo', x, 0.052, z, 1.7, 0, mul(GOLD, 0.20)); }));
  }
  function ground(w, W, D) {
    const K = kit(w), c = w.addCollider(0, -14, 0, W, 0, D, { surf: 'grass' }); c.vis = true; c.noFire = true; c.mk = 'srSoil';
    K.draw(() => { const s = 1.25, nx = Math.ceil(W / s), nz = Math.ceil(D / s); K.skin('srSoil', nx, nz, (i, j) => { const x = W * i / nx, z = D * j / nz, e = Math.min(1, Math.min(x, z, W - x, D - z) / 3); return [x, 0.03 * wav(x * 0.9, z * 0.9, 2) * e - 0.012, z]; }, { flip: true, uv: (i, j, x, y, z) => [x / 5, -z / 5], c: (i, j, x, y, z) => { const p = w.srWays.length ? 1 - ss(1.5, 3.3, toWays(w, x, z) + 0.5 * wav(x * 0.8, z * 0.8, 3)) : 0, k = ss(-0.3, 0.6, wav(x * 0.22, z * 0.22, 8)); let wet = 0; for (const q of w.srPools) { const d = Math.hypot(x - q.x, z - q.z) / q.f(Math.atan2(z - q.z, x - q.x)); wet = Math.max(wet, 1 - ss(0.95, 1.25, d)); } return mul(mix3(mix3([1.05, 1.0, 1.1], [0.84, 1.06, 0.98], k), [1.95, 1.72, 1.6], p), (1 + 0.1 * wav(x, z, 1)) * (1 - 0.55 * wet)); } }); });
  }
  // ---- the gates: the boxes and the rules of every field's (perimeter), drawn as this one has them: hewn posts and a beam the people set up, grown over,
  // a lamp of theirs on either side; over each, up the rock, three gold-white shelves one sees from the far end
  function gates(w, rng, W, D, h, o) {
    const n0 = w.colliders.length, K = kit(w), got = silent(w, () => H.perimeter(w, rng, W, D, Object.assign({ beams: 0, walls: false, stub: 0, h: 12 }, o)));
    for (let i = n0; i < w.colliders.length; i++) { const c = w.colliders[i]; c.vis = true; c.noFire = true; c.mk = 'srWood'; if (c.surf === 'stone' || !c.surf) c.surf = 'wood'; }
    const cx = W / 2, cove = w.arrCove, ex = w.exits.slice(), y = (o && o.southY) || 0, cc = [1.0, 0.94, 0.86];
    const frame = (x, z, n, lit) => {
      const Z = (a, b) => (n > 0 ? [z + a, z + b] : [z - b, z - a]), B = (mk, x0, y0, d0, x1, y1, d1, c, oo) => { const q = Z(d0, d1); K.box(mk, x + x0, y + y0, q[0], x + x1, y + y1, q[1], Object.assign({ c, uv: 2 }, oo)); };
      for (const s of [-1, 1]) { const q = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)], p = q(2.6, 4.2), k = q(1.9, 2.6), e = q(2.5, 4.3); B('srWood', p[0], 0, 0, p[1], 7.2, 1.3, cc); B('srWood', k[0], 6, 0, k[1], 7.2, 1.3, mul(cc, 0.9), { g: 0 }); B('srRock', e[0], 0, 0, e[1], 0.5, 1.4, [1, 1, 1.05], { uv: 4 }); for (const v of [2.3, 4.8]) B('srIron', e[0] + 0.03, v, 0, e[1] - 0.03, v + 0.16, 1.35, [1, 0.9, 0.8], { g: 0 }); }
      B('srWood', -4.9, 7.2, -0.1, 4.9, 8.0, 1.45, mul(cc, 0.95), { g: 0 }); B('srMoss', -4.92, 7.98, -0.12, 4.92, 8.08, 1.47, [1, 1, 1], { g: 0 });
      for (let i = 0; i < 9; i++) { const u = lerp(-4.6, 4.6, (i + 0.5 * hsh(i, x, 70)) / 8.6), q = Z(0.5 + 0.7 * hsh(x, i, 71), 1)[n > 0 ? 0 : 1]; tiny(K, x + u, y + 8.06, q, 0.22 + 0.28 * hsh(i, 4, 72), GOLD, i, lit ? 1.0 : 0.6); }
      if (lit) for (const s of [-1, 1]) { const q = Z(1.32, 1.66); K.box('srGlow', x + s * 3.4 - 0.15, y + 3.55, q[0] + 0.03, x + s * 3.4 + 0.15, y + 4.05, q[1] - 0.03, { c: [2.3, 1.72, 0.9], raw: true, g: 0 }); for (const v of [3.47, 4.05]) K.box('srIron', x + s * 3.4 - 0.2, y + v, q[0], x + s * 3.4 + 0.2, y + v + 0.08, q[1] + 0.02, { c: [1, 0.9, 0.8], g: 0 }); K.halo(x + s * 3.4, y + 3.8, Z(1.34, 1.34)[0], [0, 0, n], 1.3, GOLD, 0.4); K.halo(x + s * 3.4, y + 3.8, Z(1.7, 1.7)[0], [0, 0, n], 2.6, GOLD, 0.3); }
      if (lit) K.flat('srHalo', x, 0.053, Z(3.4, 3.4)[0], 4.6, 0, mul(GOLD, 0.34));
    };
    for (const e of ex) {
      const c = stop(w, e.x - 2.5, 6, -3, e.x + 2.5, h, 0); c.navIgnore = true; K.emit(e.x, 9.4, 3.4, GOLD, 1.2, 5); for (const s of [-1, 1]) K.emit(e.x + s * 3.0, 3.8, 3.4, GOLD, 1.25, 4.6); K.emit(e.x, 1.6, 4.5, GOLD, 0.8, 4.5); for (const z of [-3, -8]) K.emit(e.x, 4.2, z, GOLD, 1.1, 4); for (const s of [-1, 1]) w.addLight(e.x + s * 3.4, 3.8, 2.2, { flame: 0, emit: false, steady: true, intensity: 9, range: 13, color: '#ffd28a', prio: 1.15 });
      if (h > 20) for (const [u, v, R] of [[-1.9, 11.2, 1.9], [1.7, 13.6, 2.2], [-0.8, 16.4, 1.7]]) cap(w, { kind: 'shelf', x: e.x + u, z: 0.25, R, y0: v, h: R * 0.42, r: 0.3, gy: 0, pal: 5, lit: 1.1 });
    }
    if (!cove) K.emit(cx, 4, D - 2.4, GOLD, 0.9, 5);
    K.draw(() => {
      for (const e of ex) { frame(e.x, 0, 1, true); const x0 = e.x - 2.5, x1 = e.x + 2.5, dk = [0.9, 0.9, 0.95]; K.face('srSoil', [x0, 0.004, 0], [5, 0, 0], [0, 0, -12], [0, 1, 0], [0, 0, 1, 2.4], [1.7, 1.5, 1.4]); K.face('srRock', [x0, 0, 0], [0, 0, -12], [0, 6, 0], [1, 0, 0], [0, 0, 3, 1.5], dk); K.face('srRock', [x1, 0, 0], [0, 0, -12], [0, 6, 0], [-1, 0, 0], [0, 0, 3, 1.5], dk); K.face('srRock', [x0, 6, 0], [5, 0, 0], [0, 0, -12], [0, -1, 0], [0, 0, 1.2, 3], dk); K.face('srRock', [x0, 0, -12], [5, 0, 0], [0, 6, 0], [0, 0, 1], [0, 0, 1.2, 1.5], mul(dk, 0.7)); }
      frame(cx, D, -1, false); if (!cove) doorOf((mk, x0, y0, z0, x1, y1, z1, c) => K.box(mk, x0, y0, z0, x1, y1, z1, { c, g: 0.2 }, MM(cx, y, D - 0.1, 0, PI, 0)), [1, 1, 1]);
    });
    w.deferred.push((grp) => {
      const tmp = new THREE.Group(); for (const f of got) f(tmp);
      ex.forEach((e) => { const pc = e.portcullis; if (!pc) return; while (pc.children.length) pc.remove(pc.children[0]); const B = new G.Batch(), L = K.light(e.x, 2.4, 1.2); doorOf((mk, x0, y0, z0, x1, y1, z1, c) => T0.bxm(B, I4, mk, x0, y0, z0, x1, y1, z1, { uv: 2, tint: tin(c, L), g: 0.6 }), [1, 1, 1]); B.build(w.mats, pc, true, null); grp.add(pc); if (e.glow) grp.add(e.glow); });
    });
    return ex;
  }
  // a door of boards, 5 by 6 m, its foot at 0, its face at z = 0, three bands of iron on it
  function doorOf(bx, k) { const n = 10; for (let i = 0; i < n; i++) { const x = -2.5 + i * 5 / n, q = 0.84 + 0.3 * hsh(i, 1, 110), d = 0.03 * (i % 2); bx('srWood', x + 0.01, 0, -0.1 + d, x + 5 / n - 0.01, 6.0, 0.02 + d, [1.05 * q * k[0], 0.98 * q * k[1], 0.9 * q * k[2]]); } for (const y of [0.9, 3, 5.1]) bx('srIron', -2.5, y, 0.02, 2.5, y + 0.2, 0.1, [0.9 * k[0], 0.8 * k[1], 0.7 * k[2]]); }
  // the wall round a gate: rock, flat, nothing on it to be taken for anything else
  function bay(w, x, z, n, h, open) {
    const K = kit(w), T = 3, z0 = n > 0 ? z - T : z, z1 = n > 0 ? z : z + T; for (const s of [-1, 1]) stop(w, Math.min(x + s * open, x + s * BAY_W), -1, z0, Math.max(x + s * open, x + s * BAY_W), h, z1);
    K.draw(() => { const F0 = (x0, x1, ys) => { const nu = Math.max(2, Math.round((x1 - x0) / 0.8)); K.skin('srRock', nu, ys.length - 1, (i, j) => { const px = lerp(x0, x1, i / nu), y = ys[j]; return [px, y, z + n * (2.2 * ss(h - 7, h + 1, y) + 0.3 * wav(px * 0.7, y * 0.45, 7) * ss(9, 13, y))]; }, { flip: n < 0, uv: (i, j, px, y) => [px / 4, y / 4], c: (i, j, px, y) => mul([1, 1.02, 1.1], 0.62 + 0.38 * ss(0, 1.5, y)) }); }; F0(x - BAY_W - 0.3, x - 2.5, [0, 0.8, 2, 4, 6]); F0(x + 2.5, x + BAY_W + 0.3, [0, 0.8, 2, 4, 6]); F0(x - BAY_W - 0.3, x + BAY_W + 0.3, [6, 8, 10, 13, 16, 20, 24, 27, 30, 33].filter((y) => y < h - 1).concat([h - 0.5, h + 2, h + 4.5])); });
  }
  // the four sides of a place and its roof, its gates in them
  function bounds(w, rng, W, D, gxs, o) {
    const h = w.srTop; gates(w, rng, W, D, h, { gates: o.gates }); let x = 0; const few = h < 20 ? 0 : undefined; gxs.forEach((g, i) => { wallOf(w, 'N', W, D, x, g - BAY_W, { capA: i === 0, most: 1.2, caps: 0 }); bay(w, g, 0, 1, h, 2.5); x = g + BAY_W; }); wallOf(w, 'N', W, D, x, W, { capB: true, most: 1.2, caps: 0 });
    wallOf(w, 'S', W, D, 0, W / 2 - BAY_W, { capA: true, caps: few }); wallOf(w, 'S', W, D, W / 2 + BAY_W, W, { capB: true, caps: few }); bay(w, W / 2, D, -1, h, 4.6); stop(w, W / 2 - 4.6, w.arrCove ? 8.4 : 6, D, W / 2 + 4.6, h, D + 3).navIgnore = true;
    for (const s of ['W', 'E']) wallOf(w, s, W, D, 0, D, { caps: few }); roof(w, 0, 0, W, D);
  }
  // spores in the air over a place, each with the light of the cap it came from
  function motes(w, x0, z0, x1, z1, n, top) {
    w.deferred.push((grp) => { const p = [], c = [], s = []; for (let i = 0; i < n; i++) { const x = lerp(x0, x1, hsh(i, 11, 73)), z = lerp(z0, z1, hsh(i, 12, 74)), y = 0.4 + (top - 0.4) * Math.pow(hsh(i, 13, 75), 1.5); let b = null, bd = 1.5; for (const q of w.srCaps || []) { if (q.kind === 'small') continue; const d = Math.hypot(q.x - x, q.z - z) / q.R; if (d < bd) { bd = d; b = q; } } const k = b ? PAL[b.pal || 0].gill : THREAD; p.push(x, y, z); c.push(k[0] * (b ? 0.95 : 0.55), k[1] * (b ? 0.95 : 0.55), k[2] * (b ? 0.95 : 0.55)); s.push(hsh(i, 14, 76)); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 1)); const m = new THREE.Points(g, gk('moteM', moteMat)); m.name = 'srMotes'; m.frustumCulled = false; m.renderOrder = 5; m.userData.noAudit = true; grp.add(m); });
  }
  // ================================================================ the area
  // Three by three places, twenty-seven metres apart across and twenty-four along; the lanes between them stay open. What may stand at one:
  // 'K' the greatest of all (only in the middle), 'G' a great one, 'M' three of middle height about a low one, 'T' a shelf of rock with one on it,
  // 'F' a great one that fell, 'P' shallow water with thin ones in it
  SR.LAYOUTS = ['grove', 'mere', 'shelves'];
  function plan(rng, layout) {
    const fl = rng.chance(0.5), fz = rng.chance(0.5), N = {}, put = (rows) => rows.forEach((s, r) => [...s].forEach((c, k) => { N[(fz && layout !== 'x' ? 2 - r : r) + '' + (fl ? 2 - k : k)] = c; }));
    if (layout === 'grove') put(rng.pick([['GFM', 'PKT', 'MGF'], ['TGF', 'MKP', 'FMG'], ['GPT', 'FKM', 'MGF']]));
    else if (layout === 'mere') put(rng.pick([['GMF', 'TPG', 'FGM'], ['MGT', 'GPF', 'TMG'], ['GFT', 'MPG', 'GTM']]));
    else put(rng.pick([['TGM', 'FGP', 'MGT'], ['TMG', 'GFM', 'PGT'], ['GTF', 'MPG', 'GFT']]));
    return N;
  }
  const inCap = (w, x, z, g, low) => (w.srCaps || []).some((c) => (low || c.kind !== 'small') && Math.hypot(c.x - x, c.z - z) < c.R + g);
  function genShroom(area, seed, extraChests, gateN, kind) {
    hooks();
    const rng = new G.RNG(seed), layout = F.pickLayout(rng, 'shroom', SR.LAYOUTS), W = 88, D = 98 + rng.int(0, 3), gxs = LG.gateXs(W, gateN || 1);
    const w = new G.World(W, D, 'shroom'); mats(w); const K = kit(w), N = plan(rng.fork('plan'), layout), gr = rng.fork('shape');
    w._fmask = new Uint8Array(W * D).fill(1); w._floorDone = {}; w.platTops = []; w._dressed = true; w.layout = layout; w.srTop = CEIL; w.movers = []; w.srCaps = []; w.srMesas = []; w.srPools = []; w.srPlan = N;
    const occ = H.Occ(W, D); FB.reserve(occ, W, D, gateN);
    // ---- the trodden ways: from where one comes in, by one lane or the other, to every gate
    const sd = gr.chance(0.5) ? 1 : -1, lane = W / 2 + sd * 13.5, j = () => gr.range(-1.2, 1.2); w.srWays = [soften([[W / 2, D - 3], [W / 2, D - 12], [lane + j(), D - 17], [lane + j(), 62 + j()], [lane + j(), 38 + j()], [lane, 20], [W / 2 + sd * 6, 14], [W / 2, 9], [W / 2, 2]])];
    if (gxs.length > 1) { w.srWays.push(soften([[lane, 24], [lane + sd * 2, 15], [W / 2 + sd * (W / 2 - gxs[0]), 11], [W / 2 + sd * (W / 2 - gxs[0]), 2]]), soften([[W / 2 + sd * 5, 13.5], [W / 2 - sd * 10, 14], [W / 2 - sd * (W / 2 - gxs[0]), 11], [W / 2 - sd * (W / 2 - gxs[0]), 2]])); }
    for (const L of w.srWays) for (const [x, z] of L) occ.mark(x - 3.6, z - 3.6, x + 3.6, z + 3.6, 1);
    bounds(w, rng, W, D, gxs, { gates: gateN }); ground(w, W, D);
    // ---- what stands at the nine places
    const X = [17, 44, 71], Z = [26, 50, 74], small = []; let pi = gr.int(0, 9); const pal = () => [0, 2, 1, 3, 4, 0, 2, 3, 1, 4][pi++ % 10], clear = (x, z, r) => occ.free(x - r, z - r, x + r, z + r), mark = (x, z, r) => occ.mark(x - r, z - r, x + r, z + r, 1);
    const low = (x, z, p) => { const R = gr.range(1.35, 1.75); if (x < 3.5 || z < 14 || x > W - 3.5 || z > D - 9 || !clear(x, z, R + 0.9) || inCap(w, x, z, R + 0.7)) return false; shroom(w, { kind: 'small', x, z, R, y0: 0.52, h: 0.53, pal: p === undefined ? pal() : p }); mark(x, z, R + 0.3); small.push([x, z]); return true; };
    const near = (x, z, r0, r1, p) => { const a0 = gr.range(0, TAU); for (let i = 0; i < 16; i++) { const a = a0 + i * 2.4, r = gr.range(r0, r1); if (low(Math.round((x + Math.cos(a) * r) * 2) / 2, Math.round((z + Math.sin(a) * r) * 2) / 2, p)) return true; } return false; };
    const todo = [];
    for (const k in N) {
      const t = N[k], x = X[+k[1]] + gr.int(-3, 3) * 0.5, z = Z[+k[0]] + gr.int(-3, 3) * 0.5, p = pal();
      if (t === 'K') { const r = gr.range(2.5, 2.9), c = shroom(w, { kind: 'giant', x, z, R: gr.range(10.6, 11.6), y0: gr.range(12, 13.2), h: gr.range(3.8, 4.5), r, pal: p }); mark(x, z, r * 1.2 + 0.6); for (let i = 0; i < 2; i++) { const a = gr.range(0, TAU), q = { kind: 'mid', x: x + Math.cos(a + i * PI) * 9, z: z + Math.sin(a + i * PI) * 8, R: gr.range(2.6, 3.2), y0: gr.range(4.0, 4.9), h: 1.4, r: 0.62, pal: pal() }; if (clear(q.x, q.z, 1.2)) { shroom(w, q); mark(q.x, q.z, 1.1); todo.push([q.x, q.z, q.R + 1.9, q.R + 4.4]); } } void c; }
      else if (t === 'G') { const r = gr.range(1.6, 2.1), R = gr.range(7, 8.8); shroom(w, { kind: 'giant', x, z, R, y0: gr.range(8.6, 10.6), h: gr.range(2.8, 3.6), r, pal: p }); mark(x, z, r * 1.2 + 0.6); const a0 = gr.range(0, TAU); for (let i = 0; i < 8; i++) { const a = a0 + i * 0.8, q = { kind: 'mid', x: x + Math.cos(a) * 7.2, z: z + Math.sin(a) * 6.6, R: gr.range(2.3, 2.9), y0: gr.range(3.9, 4.8), h: 1.3, r: 0.55, pal: pal() }; if (q.x < 6 || q.x > W - 6 || q.z < 15 || q.z > D - 10 || !clear(q.x, q.z, 1.2)) continue; shroom(w, q); mark(q.x, q.z, 1.0); todo.push([q.x, q.z, q.R + 1.9, q.R + 4.4]); break; } }
      else if (t === 'M') { const a0 = gr.range(0, TAU); for (let i = 0; i < 3; i++) { const a = a0 + i * TAU / 3, d = gr.range(4.6, 5.4), q = { kind: 'mid', x: x + Math.cos(a) * d, z: z + Math.sin(a) * d * 0.9, R: gr.range(2.9, 3.8), y0: 3.7 + i * 0.9 + gr.range(0, 0.5), h: gr.range(1.5, 1.9), r: gr.range(0.66, 0.9), pal: (p + i * (gr.chance(0.5) ? 1 : 0)) % 5 }; if (!clear(q.x, q.z, 1.3)) { q.x = lerp(q.x, x, 0.3); q.z = lerp(q.z, z, 0.3); } if (!clear(q.x, q.z, 1.1)) continue; shroom(w, q); mark(q.x, q.z, 1.3); } todo.push([x, z, 0, 0.6], [x, z, 7.4, 9.6]); }
      else if (t === 'T') { const ax = gr.range(5.8, 6.6), az = gr.range(4.3, 4.9), dx = gr.chance(0.5) ? 1 : -1, sz = gr.chance(0.5) ? 1 : -1, zc = z - sz * 1.6, y = 3.0; mesa(w, x, zc, ax, az, y, dx, sz, Math.round(x * 3 + z)); occ.mark(x - ax - 2.6, Math.min(zc - az, zc + sz * (az + 3.9)) - 0.6, x + ax + 2.6, Math.max(zc + az, zc + sz * (az + 3.9)) + 0.6, 1); shroom(w, { kind: 'mid', x: x + dx * ax * 0.42, z: zc - sz * az * 0.40, gy: y, R: gr.range(3.0, 3.7), y0: y + gr.range(3.7, 4.6), h: 1.7, r: 0.78, pal: p }); w.srMesas[w.srMesas.length - 1].sd = gr.next(); todo.push([x - dx * 2, zc - sz * (az + 2.9), 0, 1.2]); }
      else if (t === 'F') { const h = gr.chance(0.6), L = gr.range(9, 11.5), sg = gr.chance(0.5) ? 1 : -1, ax = h ? 'x' : 'z', m = h ? x : z, c0 = h ? z : x; fallen(w, ax, m - sg * L / 2, m + sg * (L / 2 - 1.2), c0, p, Math.round(x + z * 3)); occ.mark(h ? x - L / 2 - 1 : x - 3.3, h ? z - 3.3 : z - L / 2 - 1, h ? x + L / 2 + 1 : x + 3.3, h ? z + 3.3 : z + L / 2 + 1, 1); const q = { kind: 'mid', x: x + (h ? -sg * 2.2 : 5.2), z: z + (h ? 5.2 : -sg * 2.2), R: gr.range(2.7, 3.4), y0: gr.range(4.2, 5.2), h: 1.5, r: 0.66, pal: pal() }; if (clear(q.x, q.z, 1.1)) { shroom(w, q); mark(q.x, q.z, 1.1); todo.push([q.x, q.z, q.R + 1.9, q.R + 4.4]); } }
      else if (t === 'P') { const rx = gr.range(8, 9.5), rz = gr.range(5.6, 6.8); pool(w, x, z, rx, rz, Math.round(x + z)); for (let i = 0; i < 4; i++) { const a = i * 1.57 + gr.range(-0.4, 0.4), q = { kind: 'mid', x: x + Math.cos(a) * rx * 0.55, z: z + Math.sin(a) * rz * 0.6, R: gr.range(1.5, 2.3), y0: gr.range(3.6, 6.4), h: 1.0, r: 0.34, pal: [2, 1, 2, 4][i] }; if (!clear(q.x, q.z, 0.8)) continue; shroom(w, q); mark(q.x, q.z, 0.9); } todo.push([x, z, 0, 2.4], [x, z, rx + 1, rx + 3]); }
    }
    for (const [x, z, a, b] of todo) near(x, z, a, b);
    between(w, rng.fork('between'), occ, { W, D, gxs, low, mark, clear });
    growth(w, W, D, 1500, (x, z) => gxs.some((g) => Math.abs(g - x) < 3.4 && z < 8) || toWays(w, x, z) < 2.3 || w.srPools.some((q) => Math.hypot(x - q.x, z - q.z) < q.f(Math.atan2(z - q.z, x - q.x)) * 1.04), 7 + (W * D | 0) % 90);
    markWays(w, 4.6, 3.0); motes(w, 2, 2, W - 2, D - 2, 620, 15); K.flush();
    // ---- what every area has (fieldgen.js finish; not its fire trays over the gates)
    w.fireRects = w.fireRects || [];
    if (G.Fields) G.Fields.place(w, rng, occ, W, D, area);
    if (G.Graves) G.Graves.scatter(w, rng, occ, W, D, 2);
    H.placeChests(w, rng, occ, LG.chestCount(rng, area, kind, extraChests), area);
    w.miniSlots = [-6, -2, 2].map((dx) => ({ x: W / 2 + dx, y: 1.15, z: 12, face: 1 })); w.miniHeal = V(W / 2 + 6, 0, 12);
    w.spawn = { x: W / 2, y: 0, z: D - 4.5, yaw: 0 };
    spawnClear(w);
    return w;
  }
  // foes come in on the ground or on a shelf of rock, clear of what stands there
  function spawnClear(ww) {
    const R = 0.5, ok = (w, x, y, z) => w.boxFree(x - R, y + 0.45, z - R, x + R, y + 1.9, z + R) && Math.abs(w.floorBelow(x, y + 0.3, z) - y) < 0.06, base = ww.randomOpenCell;
    ww.randomOpenCell = function (rng, filter) { return base.call(this, rng, (x, z, i) => (!filter || filter(x, z, i)) && ok(this, x, this.nf[i], z)); };
    ww.spawnClear = (x, y, z) => ok(ww, x, y, z);
  }
  // ---- between the nine: rocks, more low caps to step on, what breaks, and what people left
  function between(w, rng, occ, o) {
    const { W, D, gxs, low, mark, clear } = o, P = G.Props, K = kit(w), tries = (n, most, fn) => { let k = 0; for (let t = 0; t < n && k < most; t++) { const x = Math.round(rng.range(4, W - 4) * 2) / 2, z = Math.round(rng.range(15.5, D - 8) * 2) / 2; if (fn(x, z)) k++; } return k; };
    tries(60, 1, (x, z) => { const s = x < W / 2 ? -1 : 1, x0 = s < 0 ? 0 : W - 6.4; if (z < 24 || z > D - 16 || !occ.free(x0, z - 3.4, x0 + 6.4, z + 3.4)) return false; occ.mark(x0, z - 2.8, x0 + 6.4, z + 2.8, 1); shed(w, W, z, s); const lx = s < 0 ? 5.9 : W - 5.9; lampOf(w, lx, z - 2.6, 1, true); return true; });
    tries(120, 12, (x, z) => { const R = rng.range(0.9, 1.7), h = Math.max(1.32, R * rng.range(0.95, 1.25)); if (!clear(x, z, R + 1.5)) return false; mark(x, z, R + 0.2); boulder(w, x, z, R, h, Math.round(x * 13 + z * 29)); return true; });
    tries(90, 4, (x, z) => low(x, z));
    let nx = 0; tries(170, 17, (x, z) => { if (!clear(x, z, 1.1) || w.srPools.some((q) => Math.hypot(x - q.x, z - q.z) < q.f(Math.atan2(z - q.z, x - q.x)) + 0.5)) return false; const k = rng.next(); if (k < 0.5) P.crate(w, x, z, 0, rng); else if (k < 0.68 && nx < 4) { P.barrel(w, x, z, 0, rng, rng.chance(0.6)); nx++; } else P.urn(w, x, z, 0, rng); mark(x, z, 0.5); return true; });
    for (const m of w.srMesas) if (rng.chance(0.75)) (rng.chance(0.5) ? P.crate : P.urn)(w, m.x - m.dx * m.ax * 0.62, m.z - m.sz * m.az * 0.45, m.y, rng);
    // (two of their lamps where one comes in: one still burns)
    for (const s of [-1, 1]) lampOf(w, W / 2 + s * 5.4, D - 7.6, 1.05, s > 0); void gxs; void K;
  }
  F.gen.shroom = genShroom;

  // ================================================================ the other places of a run through this field
  // ---- the merchant's place and the rooms (LG.shop, LG.room: what stands in them is theirs): a small cave off the great one
  const begin = (w0, top) => { mats(w0); w0.srTop = top; w0.movers = w0.movers || []; w0.srCaps = w0.srCaps || []; w0.srMesas = []; w0.srPools = w0.srPools || []; w0.srWays = w0.srWays || []; w0._dressed = true; };
  function roomShell(w0, rng, RW0, RD, o) {
    const gxs = LG.gateXs(RW0, o.gates || 1); begin(w0, 12); const K = kit(w0);
    bounds(w0, rng, RW0, RD, gxs, { gates: o.gates }); ground(w0, RW0, RD);
    // (in two corners a tall one stands into the place; its light, and two lamps of the people's, are enough to see by)
    for (const [x, z, R, p] of [[3.4, RD * 0.34, 3.0, 1], [RW0 - 3.3, RD * 0.68, 3.1, 0], [RW0 - 3.0, RD * 0.16, 2.2, 2], [3.0, RD * 0.86, 2.2, 4]]) shroom(w0, { kind: 'mid', x, z, R, y0: 4.4 + R * 0.5, h: 1.5, r: 0.28 + R * 0.14, pal: p });
    for (const [x, z] of [[2.2, RD * 0.62], [RW0 - 2.2, RD * 0.40]]) lampOf(w0, x, z, 1.1, true);
    for (const [x, z] of [[0.3, 0.35], [0.7, 0.35], [0.3, 0.72], [0.7, 0.72], [0.5, 0.5]]) K.emit(RW0 * x, 4.5, RD * z, [0.86, 0.84, 1], 1.5, 8);
    growth(w0, RW0, RD, 320, (x, z) => (x > 5.5 && x < RW0 - 5.5 && z > 5 && z < RD - 5) || gxs.some((g) => Math.abs(g - x) < 3.6 && z < 7) || (Math.abs(x - RW0 / 2) < 3.4 && z > RD - 7), 31);
    motes(w0, 2, 2, RW0 - 2, RD - 2, 150, 8); K.flush();
    for (const [x, z] of [[0.28, 0.3], [0.72, 0.3], [0.5, 0.55], [0.28, 0.78], [0.72, 0.78]]) w0.addLight(RW0 * x, 6.5, RD * z, { flame: 0, emit: false, steady: true, intensity: 17, range: 24, color: '#dcd6ff', prio: 1.2 });
  }
  // ---- the way to the guardian: a passage 11 m wide, gold-white ones along it, a bay for the merchant half way; at its end a door of boards slides aside.
  // The guardian's place: a round floor with nothing in its middle, eight tall ones about it
  const GATE = 3.2, RHW = 5.5;
  F.SHELL.shroom = Object.assign({}, F.SHELL.hall, {
    outdoor: true, wallH: 12, shafts: false, perim: () => ({}),
    ring(w0, rng, RW0, AD) {
      const TOP = w0.srTop, g = w0.exits.map((e) => e.x); let x = 0; g.forEach((v, i) => { wallOf(w0, 'N', RW0, w0.D, x, v - BAY_W, { capA: i === 0, most: 1.2, caps: 0 }); bay(w0, v, 0, 1, TOP, 2.5); x = v + BAY_W; }); wallOf(w0, 'N', RW0, w0.D, x, RW0, { capB: true, most: 1.2, caps: 0 });
      for (const s of ['W', 'E']) wallOf(w0, s, RW0, w0.D, 0, AD, { caps: 5 });
    },
    road(w0, rng, RW0, AD, RD) {
      const TOP = w0.srTop, cx = RW0 / 2, gz0 = AD, gz1 = AD + 3, nz = gz1 + Math.round((RD - gz1) * 0.5), K = kit(w0), xw = cx - RHW, xe = cx + RHW, xb = xw - 6;
      wallOf(w0, 'E', RW0, w0.D, gz1, RD, { at: xe, back: RW0, most: 0.9, caps: 0 }); wallOf(w0, 'W', RW0, w0.D, gz1, nz - 5, { at: xw, back: 0, most: 0.9, caps: 0 }); wallOf(w0, 'W', RW0, w0.D, nz + 5, RD, { at: xw, back: 0, most: 0.9, caps: 0 }); wallOf(w0, 'W', RW0, w0.D, nz - 5, nz + 5, { at: xb, back: 0, most: 0.35, caps: 0 });
      wallOf(w0, 'N', RW0, w0.D, xb - 0.2, xw, { at: nz - 5, back: nz - 8, most: 0.2, caps: 0 }); wallOf(w0, 'S', RW0, w0.D, xb - 0.2, xw, { at: nz + 5, back: nz + 8, most: 0.2, caps: 0 });
      bay(w0, cx, RD, -1, TOP, 4.6); for (const s of [-1, 1]) wallOf(w0, 'S', RW0, w0.D, s < 0 ? xw - 1 : cx + BAY_W, s < 0 ? cx - BAY_W : xe + 1, { capA: true, capB: true, most: 0.1, caps: 0 }); stop(w0, 0, 0, RD - 0.01, xw, TOP, RD + 3); stop(w0, xe, 0, RD - 0.01, RW0, TOP, RD + 3); stop(w0, cx - 4.6, w0.arrCove ? 8.4 : 6, RD, cx + 4.6, TOP, RD + 3).navIgnore = true;
      K.emit(xw - 1.5, 4.2, nz, [1, 0.94, 0.84], 1.9, 8); w0.addLight(xw - 1.6, 4.0, nz, { flame: 0, emit: false, steady: true, intensity: 11, range: 12, color: '#ffe6c0', prio: 1.2 });
      // the wall across, the door in it
      const dh = 4.2, rt = [1, 1.02, 1.1], tm = [1.0, 0.94, 0.86]; for (const [a, b] of [[0, cx - GATE], [cx + GATE, RW0]]) stop(w0, a, 0, gz0, b, TOP, gz1); stop(w0, cx - GATE, dh, gz0, cx + GATE, TOP, gz1).navIgnore = true;
      wallOf(w0, 'S', RW0, w0.D, 0, cx - BAY_W, { at: gz0, back: gz1, capA: true, caps: 2 }); wallOf(w0, 'S', RW0, w0.D, cx + BAY_W, RW0, { at: gz0, back: gz1, capB: true, caps: 2 });
      for (const z of [gz0 - 1.8, gz1 + 1.8]) { for (const s of [-1, 1]) K.emit(cx + s * 3.6, 3, z, GOLD, 1.3, 4.5); w0.addLight(cx, 3.6, z + (z < gz0 ? -1 : 1), { flame: 0, emit: false, steady: true, intensity: 12, range: 14, color: '#ffd28a', prio: 1.15 }); }
      K.draw(() => {
        for (const [z, n] of [[gz0, -1], [gz1, 1]]) {
          const q = n > 0 ? RHW + 0.2 : BAY_W + 0.3, f = (x0, x1, y0, y1) => K.face('srRock', n > 0 ? [x0, y0, z] : [x1, y0, z], [n > 0 ? x1 - x0 : x0 - x1, 0, 0], [0, y1 - y0, 0], [0, 0, n], [x0 / 4, y0 / 4, x1 / 4, y1 / 4], rt, { g0: 0.3 }); f(cx - q, cx - GATE, 0, TOP + 4); f(cx + GATE, cx + q, 0, TOP + 4); f(cx - GATE, cx + GATE, dh, TOP + 4);
          const Zb = (a, b) => [Math.min(z + n * a, z + n * b), Math.max(z + n * a, z + n * b)], zb = Zb(0, 0.24), zg = Zb(0.24, 0.5); for (const s of [-1, 1]) { K.box('srWood', Math.min(cx + s * GATE, cx + s * (GATE + 0.55)), 0, zb[0], Math.max(cx + s * GATE, cx + s * (GATE + 0.55)), dh + 0.1, zb[1], { c: tm }); K.box('srGlow', cx + s * (GATE + 0.28) - 0.13, 2.6, zg[0], cx + s * (GATE + 0.28) + 0.13, 3.0, zg[1], { c: [2.3, 1.72, 0.9], raw: true, g: 0 }); K.box('srIron', cx + s * (GATE + 0.28) - 0.18, 3.0, zg[0] - 0.02, cx + s * (GATE + 0.28) + 0.18, 3.08, zg[1] + 0.02, { g: 0 }); } K.box('srWood', cx - GATE - 0.9, dh + 0.1, zb[0], cx + GATE + 0.9, dh + 0.75, zb[1], { c: mul(tm, 1.1), g: 0 });
          for (let i = 0; i < 12; i++) tiny(K, lerp(cx - 3.9, cx + 3.9, (i + 0.5 * hsh(i, z, 77)) / 11.5), dh + 0.72, z + n * 0.13, 0.20 + 0.24 * hsh(i, 6, 78), GOLD, i, 1);
        }
        for (const s of [-1, 1]) K.face('srRock', [cx + s * GATE, 0, gz0], [0, 0, 3], [0, dh, 0], [-s, 0, 0], [0, 0, 0.75, 1.05], mul(rt, 0.9)); K.face('srRock', [cx - GATE, dh, gz0], [2 * GATE, 0, 0], [0, 0, 3], [0, -1, 0], [0, 0, 1.6, 0.75], mul(rt, 0.7));
      });
      const col = w0.addCollider(cx - GATE, 0, gz0 + 1.2, cx + GATE, dh, gz1 - 0.6, { surf: 'wood' }); col.vis = true; col.noFire = true;
      const door = { x: cx, gate: GATE, dh, z: (gz0 + gz1) / 2 + 0.3, col, k: 0, mesh: null, state: 'closed' }; col.follow = () => door.mesh; w0.slideDoor = door; w0.bossGate = { x: cx, z0: gz0, z1: gz1, w: GATE * 2, pc: null, slide: door };
      w0.deferred.push((grp) => { const g = new THREE.Group(), B = new G.Batch(), L = K.light(cx, 2, gz1 + 1), bx = (mk, ...q) => { const c = q.pop(); T0.bxm(B, I4, mk, ...q, { uv: 2, tint: tin(c, L), g: 0 }); }, n = 11; for (let i = 0; i < n; i++) { const x = -GATE + i * 2 * GATE / n, q = 0.8 + 0.3 * hsh(i, 2, 110); bx('srWood', x + 0.01, 0, -0.38 + 0.03 * (i % 2), x + 2 * GATE / n - 0.01, dh, 0.38 + 0.03 * (i % 2), [1.05 * q, 0.98 * q, 0.9 * q]); } for (const s of [-1, 1]) for (const y of [0.7, 2, 3.4]) bx('srIron', -GATE, y, s > 0 ? 0.41 : -0.5, GATE, y + 0.2, s > 0 ? 0.5 : -0.41, [1, 0.9, 0.8]); for (const m of B.build(w0.mats, g, true, null)) m.receiveShadow = true; g.position.set(cx, 0, door.z); grp.add(g); door.mesh = g; });
      // along the way: tall thin ones by the walls by turns, stones; the middle always open
      const near = (z) => Math.abs(z - nz) < 7; let i = 0; for (let z = RD - 12; z > gz1 + 5; z -= 6.4, i++) { const s = i % 2 ? 1 : -1, x = cx + s * (RHW - 1.1); if (near(z) && s < 0) continue; if (i % 3 === 2) boulder(w0, x, z, 0.8, 1.35, i * 7); else shroom(w0, { kind: 'mid', x, z, R: 2.1 + 0.7 * hsh(i, 1, 79), y0: 4.6 + 2.2 * hsh(i, 2, 80), h: 1.2, r: 0.42, pal: [1, 0, 2, 4][i % 4] }); }
      w0.srWays.push([[cx, RD - 2], [cx + 0.8, RD - 20], [cx - 0.5, nz], [cx + 0.6, gz1 + 18], [cx, gz1 + 1]]); roof(w0, xb, gz1, RW0 - xb, RD);
      const bx = xb + 1.25; return { nz, side: -1, stands: [-3.2, -1.2, 0.8].map((dz) => [bx, nz + dz]), heal: [bx, nz + 3.6] };
    },
    dress(w0, rng, RW0, AD) {
      const K = kit(w0), cx = RW0 / 2, cz = AD / 2 - 2, D = w0.D; growth(w0, RW0, D, 900, (x, z) => (z < AD + 1 ? Math.hypot(x - cx, z - cz) < 16 || w0.exits.some((e) => Math.abs(e.x - x) < 3.6 && z < 8) || (Math.abs(x - cx) < 4 && z > AD - 8) : Math.abs(x - cx) < 3.2 || Math.abs(x - cx) > RHW - 0.9), 51);
      markWays(w0, 4.6, 3.1); roof(w0, 0, 0, RW0, AD); motes(w0, 2, 2, RW0 - 2, AD - 2, 420, 14); K.flush();
      // (the floor of the fight is the best lit of all: what comes at you on it is seen)
      for (const [x, z] of [[cx - 12, 22], [cx + 12, 22], [cx - 12, 50], [cx + 12, 50], [cx, 36]]) w0.addLight(x, 7, z, { flame: 0, emit: false, steady: true, intensity: 15, range: 26, color: '#c8ccff', prio: 1.15 });
    },
    text: { sub: '— 光る森の奥へ —', icon: '🍄', obj: '森の奥へ進め' },
  });
  // where things stand about the middle: the eight tall ones, the six low caps, the four rocks (the guardian's own file reads them)
  SR.PILLARS = [[-22, -12], [22, -12], [-22, 12], [22, 12], [-9, -24], [9, -24], [-9, 24], [9, 24]]; SR.LOW = [[-29, 0], [29, 0], [-17, -27], [17, -27], [-17, 27], [17, 27]]; SR.ROCKS = [[-28, -20], [28, -20], [-28, 20], [28, 20]];
  H.ARENA.shroom = function (w0, rng, RW0, AD, cx) {
    const cz = AD / 2 - 2, K = kit(w0);
    SR.PILLARS.forEach(([dx, dz], i) => { shroom(w0, { kind: 'giant', x: cx + dx, z: cz + dz, R: 5, y0: 9.5 + (i % 3) * 0.5, h: 2.2, r: 1.3, pal: [0, 1, 2, 4, 1, 0, 4, 2][i], lit: 0.9 }); w0.bossPillars.push(V(cx + dx, 0, cz + dz)); });
    SR.LOW.forEach(([dx, dz], i) => shroom(w0, { kind: 'small', x: cx + dx, z: cz + dz, R: 1.6, y0: 0.52, h: 0.53, pal: [0, 1, 2, 4, 1, 0][i] }));
    SR.ROCKS.forEach(([dx, dz], i) => boulder(w0, cx + dx, cz + dz, 1.5, 1.45, 91 + i * 17));
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = i % 2 ? 9 : 17; K.emit(cx + Math.cos(a) * r, 2.6, cz + Math.sin(a) * r, [0.62, 0.68, 1], 0.62, 6.5); }
    K.draw(() => { for (const [r, n] of [[11, 5], [19, 8]]) for (let i = 0; i < n; i++) { const a = i / n * TAU + r; K.flat('srNet', cx + Math.cos(a) * r * 0.8, 0.045, cz + Math.sin(a) * r * 0.8, 6.5, a * 3, mul(THREAD, 0.30)); } });
  };
  // (LG.boss in this field: the shared floor, walls, gates and dressing put aside for the time it is built)
  function bossHall(f0, self, args) {
    const fl = H.floors, pe = H.perimeter, ad = H.arenaDressing, st = LG.bossStyle;
    H.floors = (w0, W0) => { begin(w0, CEIL); w0._fmask.fill(1); ground(w0, W0, w0.D); };
    const own1 = function (w0, rng, W0, D0, o) { H.perimeter = pe; try { gates(w0, rng, W0, D0, CEIL, { gates: o.gates, noExits: o.noExits }); } finally { H.perimeter = own1; } };
    H.perimeter = own1; H.arenaDressing = noop; LG.bossStyle = function () { return Object.assign({}, st.apply(this, arguments), { arena: 'shroom' }); };
    try { return f0.apply(self, args); } finally { H.floors = fl; H.perimeter = pe; H.arenaDressing = ad; LG.bossStyle = st; }
  }

  // ================================================================ the caps throw you up
  // Whoever comes down on a cap, or climbs on to one, is thrown SR.BOUNCE m over where he trod, always: crouched, sliding, aiming. What speed he had
  // along is kept, and the slope of the cap adds a little of its own, outward: nobody stays on one. Only the player; each screen for its own
  const capUnder = (P) => { const w = G.world, h = P.hw, a = w.query(P.pos.x - h - 0.01, P.pos.y - 0.12, P.pos.z - h - 0.01, P.pos.x + h + 0.01, P.pos.y + 0.02, P.pos.z + h + 0.01); let b = null; for (const c of a) if (c.srCap && Math.abs(c.y1 - P.pos.y) < 0.12) b = c.srCap; return b; };
  let nDip = 0; const dipT = [9, 9, 9, 9];
  SR.bounce = function (P, c, vx, vz, dt) {
    const n = SR.capN(c, P.pos.x, P.pos.z), g = 22 * (G.gravK ? G.gravK() : 1), out = 3.2 * n.s; if (P.sliding) P.endSlide(); if (P.mantle) P.mantle = null;
    P.pos.y += 0.05; P.grounded = false; P.coyote = 0; P.vel.x = vx + n.x * out; P.vel.z = vz + n.z * out; const v = Math.sqrt(2 * g * SR.BOUNCE); if (P.launchY) P.launchY(v, dt); else P.vel.y = v; P.fallFrom = P.pos.y; P.jumps = 0; P.airDashUsed = false;
    const i = nDip++ % 4; DIP.value[i].set(c.x, c.z, Math.max(0.6, c.R), 0); dipT[i] = 0; c.hitT = G.game.time; SR.puff(c, P.pos);
  };
  SR.puff = function (c, p) {
    const q = PAL[c.pal || 0].gill, hex = new THREE.Color(...q).getHex(), at = V(p.x, p.y + 0.05, p.z);
    try { G.fx.dust(at, V(0, 1, 0), hex, 12); G.fx.ring(at, Math.min(2.6, 0.8 + c.R * 0.4), hex, 0.35); } catch (e) { /* a picture */ }
    try { if (G.EngFx && G.EngFx.snd) G.EngFx.snd('spring', at); else G.sfx.whoosh(0.35, 0.6, true); } catch (e) { /* a sound */ }
  };
  function tick(w, dt) {
    TIME.value = (G.game.time || 0) % 3600;
    for (let i = 0; i < 4; i++) { const t = (dipT[i] += dt), v = DIP.value[i]; v.w = t > 1.1 ? 0 : Math.min(0.5, v.z * 0.14) * Math.exp(-t * 5) * Math.cos(t * 16) * ss(0, 0.05, t + 0.02); }
  }
  function hookPlayer() {
    const C = G.Player && G.Player.prototype; if (!C || C.physics._sr) return; const f0 = C.physics;
    C.physics = function (dt) {
      const w = G.world; if (!w || !w.srCaps || !w.srCaps.length) return f0.apply(this, arguments); const vx = this.vel.x, vy = this.vel.y, vz = this.vel.z, r = f0.apply(this, arguments);
      // (or caught by a hand's breadth of its rim: held up by it, and yet not on the ground)
      if ((this.grounded || (vy <= 0 && this.vel.y === 0 && !this.swim)) && !this.dead && !this.rewinding && !this.duelLock && this.liftVy == null && this.pileState !== 'charge') { const c = capUnder(this); if (c) { const sx = this.vel.x === 0 ? 0 : vx, sz = this.vel.z === 0 ? 0 : vz; SR.bounce(this, c, sx, sz, dt); } }
      return r;
    }; C.physics._sr = true;
  }

  // ---------------------------------------------------------------- into the shared code (put in once, when the first place of this field is made:
  // what is wrapped is loaded after this file)
  let hooked = false;
  function hooks() {
    if (hooked) return; hooked = true; hookPlayer();
    { const t0 = F.tickMovers; F.tickMovers = function (w, dt) { if (w && w.biome === 'shroom' && w.srCaps) { tick(w, dt); if (!w.movers.length) return; } return t0.apply(this, arguments); }; }
    const A = G.Arrival; if (A && A.build) { const b0 = A.build; A.build = function (w0, ...r) { const v = b0.call(this, w0, ...r); if (w0 && w0.biome === 'shroom' && w0._sr) w0._sr.flush(); return v; }; }
    // (each open gate has its mark on the screen too, as where a ceiling hides them, areas.js exitMarks: great stems stand between)
    const AR = G.Areas; if (AR && AR.openGates) { const f0 = AR.openGates; AR.openGates = function () { const v = f0.apply(this, arguments), w0 = G.world; if (w0 && w0.biome === 'shroom' && w0.srCaps) for (const e of w0.exits || []) if (e.open) e.lowSign = true; return v; }; }
    // (the shrine set up in some areas, shrine.js, keeps off the ground before the gates: its roof would hide one)
    const SH = G.Shrine; if (SH && SH.findSpot) { const f0 = SH.findSpot; SH.findSpot = function (w0) { if (!w0 || w0.biome !== 'shroom' || !w0.exits) return f0.apply(this, arguments); const g = w0.gims; w0.gims = (g || []).concat(Array.from({ length: Math.floor((w0.W - 10) / 6) }, (q, i) => ({ look: { x: 8 + i * 6, z: 9 } }))); try { return f0.apply(this, arguments); } finally { if (g) w0.gims = g; else delete w0.gims; } }; }
  }
  for (const k of ['shop', 'room', 'boss']) { const f0 = LG[k]; if (!f0) continue; LG[k] = function (area, ...r) { if (!(G.Tex && G.Tex.biomeFor && G.Tex.biomeFor(area) === 'shroom') || r[1] === 'casino' || [].concat(r[1])[0] === 'sovereign') return f0.call(this, area, ...r);   // (the casino is a hall of its own, and so is the last king's: fieldgen.js finalArena)
    hooks(); const w0 = k === 'boss' ? bossHall(f0, this, [area, ...r]) : f0.call(this, area, ...r); if (w0 && w0._sr) w0._sr.flush(); return w0; }; }
  { const base = LG.shellFor; LG.shellFor = (w0) => (w0 && w0.biome === 'shroom' ? roomShell : base ? base(w0) : null); }
  // for what is built in this field elsewhere (the duel's cover, js/coop/cover.js; the guardian and the foes), the same way and in the same light
  SR.T = { kit, stop, both, mats, cap, shroom, tiny, clump, half, trunkFn, roundStop, boulder, lampOf, raster, hsh, wav, CARD, PAL, GOLD, THREAD, toWays };
})();
