'use strict';
// 竜巻の中 (twister, the middle tier), on a framework of its own: the inside of a great whirlwind. What it has torn up hangs in the still air of
// its eye - lots with the house still on them, lengths of road, a yard, a piece of bridge - each level, joined by what fell across the gaps;
// the cloud wall and the wreckage it carries go round all of it without an end (drawn only, by the clock of the game, far out of reach: it is
// they that turn, and it reads as if you did). The field's one device is the updraft: who leaves the ground and falls is caught by the wind
// under it, thrown up past the edge and set down on firm ground (w.updraft; player.js, enemies.js, vsbot.js). No fall here costs anything
(function () {
  const LG = G.LevelGen, H = LG._, F = G.FieldGen, FB = F._, U = G.U;
  const TW = (G.Twister = {});
  if (G.Run && G.Run.NO_BLUE) G.Run.NO_BLUE.add('twister');   // (the light of its sky and its ways out is its own in every run)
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
  // (the eye's light from straight over it, pale; dust-coloured air; what is lit by lamps is warm)
  G.Tex.BIOMES.twister = { name: '竜巻の中', stone: '#8d8a84', stone2: '#7c7972', floor: '#8a8478', trim: '#a8a49a', rock: '#5c5044', wood: '#84694c', fog: '#9aa096', fogD: 0.0058, hemiS: '#cfd9dc', hemiG: '#857a68', amb: 0.80, moon: '#fff1d6', moonI: 2.1, torch: '#ffb060', cloth: '#8c3a2c', accent: 'rocks', outdoor: 'twister', sky: ['#9fb2b8', '#c4cbc4', '#9aa096'], sunDir: [0.34, 0.90, 0.28], sunCol: [1.0, 0.95, 0.84], stars: false, mtnCol: 0x8a8a80, leaf: 0x6c6c44 };

  // its weather: the eye over you, a rain of dust, hail-dark with faint lightning behind the cloud wall, an evening's gold. What flies goes round with the wind
  { const S = G.Sky, mote = (o, v, up) => { const r = Object.assign({ kind: 'dot', roof: true, col: 0xb8a888, a: 0.6, sway: 1.1, size: 0.05, max: 7, shape: 1, tone: 0.6 }, o); Object.defineProperty(r, 'vel', { enumerable: true, get() { const c = G.camera, w = G.world; if (!c || !w) return [v, up, 0]; const x = c.position.x - w.W / 2, z = c.position.z - w.D / 2, l = Math.hypot(x, z) || 1; return [-z / l * v, up, x / l * v]; } }); return r; };
    const few = mote({ n: 420 }, 4.5, 0.5), dust = mote({ n: 1300, col: 0xa8906c, a: 0.7 }, 7, 0.7), rain = { kind: 'rain', n: 700, col: 0xa8b4b8, a: 0.26, vel: [4.5, -15, 1.5], len: 0.6, splash: 60 };
    if (S && S.V) S.V.twister = [
      { id: 'eye', name: '竜巻の目', w: 4, p: [few], cl: [0.2, 0.1, 0.5, 0, 1.4, 1, 0] },
      { id: 'dust', name: '砂塵', w: 3, fogD: 1.35, fog: '#a8946c', k: 0.55, hemiS: '#dcc8a0', moon: '#ffe2b0', p: [dust], cl: [0.3, 0.2, 0.4, 0, 1.6, 1, 0] },
      { id: 'rain', name: '吹き降り', w: 2, fogD: 1.3, fog: '#747e80', k: 0.55, amb: 0.96, moonI: 0.66, sky: ['#6c7a80', '#8a9490', '#7c8684'], sunK: 0.4, p: [rain, few], el: 'water', cl: [0.7, 0.5, 0, 0.3, 2.0, 0.8, 0] },
      { id: 'gold', name: '夕映え', w: 1, moon: '#ffc888', fog: '#a88a68', k: 0.5, hemiS: '#d8c0b0', sky: ['#a89a9c', '#e0b88c', '#b0886a'], sunCol: [1.0, 0.72, 0.42], p: [few], cl: [0.25, 0.15, 0.5, 0, 1.2, 1, 0] },
    ]; }

  // ---------------------------------------------------------------- surfaces (baked on the GPU by gfx.js, X.tex)
  const HD = '\nvoid mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){\n  ';
  const SURF = {
    // soil where it was torn: bands of darker and paler earth, stones in it, fine roots hanging (4 m a tile, up is v)
    twSoil: [1024, 1.9, HD + `vec2 w = vec2(fbm(uv, 4., 1.) - .5, fbm(uv, 4., 2.) - .5); float n1 = fbm(uv, 4., 3.), n2 = fbm(uv, 24., 4.), n3 = vnoise(uv * 360., 360., 5.), n4 = fbm(uv, 70., 6.); vec3 st = voro(uv + w * .05, 15., 7.), s2 = voro(uv + w * .03, 42., 8.);
  float band = fbm(vec2(uv.x + w.x * .3, uv.y + w.y * .12), 3., 9.), stone = smoothstep(.30, .22, st.x) * step(.62, st.z), peb = smoothstep(.28, .18, s2.x) * step(.55, s2.z), rt = smoothstep(.955, .99, 1. - abs(fbmA(uv + w * .18, vec2(17., 5.), 10.) * 2. - 1.)) * smoothstep(.42, .6, n1);
  vec3 c = mix(vec3(.20, .142, .095), vec3(.40, .305, .205), clamp(band * .7 + n2 * .5 - .1, 0., 1.)) * (.80 + (n4 - .5) * .7 + (n3 - .5) * .22); c = mix(c, vec3(.44, .42, .385) * (.7 + st.z * .4 + (n4 - .5) * .4), stone); c = mix(c, vec3(.40, .36, .31) * (.75 + s2.z * .4), peb * .8); c = mix(c, vec3(.47, .38, .26), rt * .7);
  h = .30 + (n2 - .5) * .42 + (n4 - .5) * .22 + stone * .30 * (1. - st.x * 2.) + peb * .14 + rt * .16 + band * .12; col = S(c); rough = .95; metal = 0.;
}`],
    // a lawn under the wind: short grass laid over one way in swirls, worn to the earth in places (4 m a tile)
    twGrass: [1024, 1.1, HD + `vec2 w = vec2(fbm(uv, 3., 1.) - .5, fbm(uv, 3., 2.) - .5); float a = fbmA(uv + w * .16, vec2(40., 150.), 3.), b = fbmA(uv + w * .22 + .3, vec2(130., 46.), 4.), n1 = fbm(uv, 4., 5.), n2 = fbm(uv, 20., 6.), n3 = vnoise(uv * 420., 420., 7.); float k = smoothstep(.35, .65, fbm(uv, 7., 8.)), s = mix(a, b, k), bare = smoothstep(.60, .74, n1 * .7 + n2 * .35);
  vec3 c = mix(vec3(.15, .165, .065), vec3(.44, .43, .20), clamp((s - .28) * 1.9, 0., 1.)); c = mix(c, vec3(.52, .46, .27), smoothstep(.5, .75, fbm(uv, 9., 9.)) * .45 * s * 1.6); c *= .86 + (n3 - .5) * .3; c = mix(c, vec3(.31, .235, .155) * (.8 + n2 * .5 + (n3 - .5) * .2), bare * .85);
  h = .3 + s * .5 * (1. - bare) + (n2 - .5) * .14; col = S(c); rough = .96; metal = 0.;
}`],
    // asphalt: stone in tar, patched, cracked through, oil where cars stood (4 m a tile)
    twRoad: [1024, 1.0, HD + `vec2 w = vec2(fbm(uv, 5., 1.) - .5, fbm(uv, 5., 2.) - .5); float n1 = fbm(uv, 3., 3.), n2 = fbm(uv, 30., 4.), n3 = vnoise(uv * 300., 300., 5.); vec3 g = voro(uv, 120., 6.); float cr = smoothstep(.982, .997, 1. - abs(fbm(uv + w * .15, 3., 7.) * 2. - 1.)), c2 = smoothstep(.97, .995, 1. - abs(fbm(uv + w * .08, 9., 8.) * 2. - 1.)) * smoothstep(.55, .68, fbm(uv, 4., 9.)), ck = max(cr, c2), oil = smoothstep(.66, .8, fbm(uv, 5., 11.));
  vec3 c = mix(vec3(.145, .146, .150), vec3(.27, .268, .262), n1 * .55 + n2 * .35) * (.82 + n3 * .3); c = mix(c, vec3(.46, .45, .43) * (.6 + g.z * .6), smoothstep(.30, .16, g.x) * step(.55, g.z) * .6); c = mix(c, vec3(.34, .31, .26), smoothstep(.5, .75, fbm(uv, 6., 12.)) * .3); c *= 1. - oil * .35; c = mix(c, vec3(.05), ck * .85);
  h = .5 + (n3 - .5) * .14 + smoothstep(.3, .15, g.x) * .14 - ck * .5 + (n2 - .5) * .1; col = S(c); rough = .93 - oil * .2; metal = 0.;
}`],
    // concrete: cloudy, pitted, streaked by rain, a joint of the boards it was cast in (3 m a tile, up is v)
    twConc: [1024, 1.0, HD + `vec2 w = vec2(fbm(uv, 4., 1.) - .5, fbm(uv, 4., 2.) - .5); float n1 = fbm(uv, 3., 3.), n2 = fbm(uv, 26., 4.), n3 = vnoise(uv * 340., 340., 5.), st = fbmA(uv + w * .03, vec2(22., 2.), 6.), pit = smoothstep(.17, .08, voro(uv, 46., 7.).x) * step(.6, voro(uv, 46., 7.).z), j = smoothstep(.012, .004, abs(fract(uv.y * 3.) - .5) / 3.), cr = smoothstep(.984, .998, 1. - abs(fbm(uv + w * .2, 3., 8.) * 2. - 1.));
  vec3 c = mix(vec3(.40, .395, .38), vec3(.62, .61, .58), n1 * .6 + n2 * .35) * (.90 + (n3 - .5) * .18); c = mix(c, vec3(.33, .30, .26), smoothstep(.52, .78, st) * .5); c *= 1. - j * .25; c = mix(c, vec3(.16), max(pit * .6, cr * .6)); h = .5 + (n2 - .5) * .14 - pit * .3 - j * .22 - cr * .3 + (n3 - .5) * .05; col = S(c); rough = .88; metal = 0.;
}`],
    // brickwork in running bond, some bricks burnt darker, some spalled (2 m a tile, up is v)
    twBrick: [1024, 1.5, HD + `float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 40., 2.), n3 = vnoise(uv * 360., 360., 3.); vec2 q = vec2(uv.x * 8. + .5 * mod(floor(uv.y * 26.), 2.), uv.y * 26.), f = fract(q), id = vec2(mod(floor(q.x), 8.), floor(q.y)); float e = hash12(id + 3.), e2 = hash12(id + 17.); vec2 d = min(f, 1. - f) * vec2(3.2, 1.); float ed = min(d.x, d.y) + (n2 - .5) * .09, b = smoothstep(.07, .17, ed), sp = step(.90, e2) * smoothstep(.45, .6, n2);
  vec3 c = mix(vec3(.60, .60, .60), vec3(.95, .95, .95), e * .6 + n1 * .4) * (.84 + n2 * .24 + (n3 - .5) * .16); c = mix(c, c * vec3(.58, .56, .60), step(.85, e)); c = mix(c, vec3(1., .92, .86), sp * .5); vec3 mo = vec3(.66, .66, .64) * (.72 + n2 * .5); c = mix(mo, c, b); c *= .84 + .3 * fbm(uv, 3., 9.);
  h = .28 + b * (.42 + e * .12) - sp * .2 + (n2 - .5) * .14; col = S(c); rough = .92; metal = 0.;
}`],
    // painted boards, lapped; paint gone from some edges (1.6 m a tile: eight boards, up is v)
    twSide: [1024, 1.5, HD + `float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 30., 2.), y = uv.y * 8., k = floor(y), f = fract(y), a = fbmA(uv + vec2(hash12(vec2(k, 2.)), 0.), vec2(3., 110.), 3.), e = hash12(vec2(k, 5.)); float lip = smoothstep(.0, .07, f), wear = smoothstep(.55, .69, fbmA(uv, vec2(7., 24.), 4.) * .7 + (1. - f) * .18 + n2 * .18);
  vec3 c = vec3(.90) * (.86 + n1 * .14 + e * .08) * (.94 + (a - .5) * .25); c = mix(c, vec3(.47, .40, .32) * (.7 + a * .6), wear * .85); c *= mix(.45, 1., lip); c *= .93 + f * .07; c = mix(c, c * vec3(.80, .76, .68), smoothstep(.5, .8, fbmA(uv, vec2(18., 2.), 6.)) * .5); h = .15 + (1. - f) * .6 * lip + (a - .5) * .1 - wear * .08; col = S(c); rough = .74 + wear * .2; metal = 0.;
}`],
    // roof shingles in courses, each another grey (2 m a tile, up the roof is v)
    twRoof: [1024, 1.6, HD + `float n2 = fbm(uv, 40., 2.), n3 = vnoise(uv * 300., 300., 3.); float y = uv.y * 11., k = floor(y), f = fract(y), x = uv.x * 9. + hash12(vec2(k, 1.)) * 3., e = hash12(vec2(mod(floor(x), 9.), k)), fx = fract(x), cut = smoothstep(.03, .07, min(fx, 1. - fx)), lip = smoothstep(.0, .1 + e * .08, f);
  vec3 c = mix(vec3(.50, .48, .47), vec3(.88, .85, .82), e * .75 + n2 * .2) * (.8 + n3 * .3 + (n2 - .5) * .3); c *= mix(.38, 1., lip) * mix(.5, 1., cut); c = mix(c, vec3(.45, .46, .34), smoothstep(.58, .75, fbm(uv, 5., 6.)) * .35); h = .12 + (1. - f) * .5 * lip + e * .14 * cut + (n3 - .5) * .1; col = S(c); rough = .95; metal = 0.;
}`],
    // boards: grain, nail heads, gaps between them (2 m a tile, they run along u, ten across)
    twWood: [1024, 1.2, HD + `float y = uv.y * 10., k = floor(y), f = fract(y), e = hash12(vec2(k, 1.)), w = (fbm(uv, 4., 1.) - .5) * .05, a = fbmA(uv + vec2(e, w), vec2(2., 46.), 2.), b = fbmA(uv + vec2(e, w), vec2(4., 130.), 3.), n3 = vnoise(uv * 320., 320., 5.), gap = smoothstep(.05, .015, min(f, 1. - f)), jx = fract(uv.x + e), jt = smoothstep(.006, .002, min(jx, 1. - jx)); vec3 kn = voro(uv, 6., 7.); float kt = smoothstep(.15, .05, kn.x) * step(.74, kn.z);
  vec3 c = mix(vec3(.50, .41, .31), vec3(.80, .70, .56), a * .45 + b * .4 + e * .15) * (.80 + e * .26 + (n3 - .5) * .1); c = mix(c, vec3(.26, .18, .12), kt * .65); c *= 1. - max(gap, jt) * .8; h = .5 + (a - .5) * .2 + (b - .5) * .22 + e * .08 - max(gap, jt) * .5; col = S(c); rough = .86; metal = 0.;
}`],
    // a post or a pole: bare grain running up it, split by the weather (2 m a tile, up is v)
    twBeam: [512, 1.1, HD + `float w = (fbm(uv, 3., 1.) - .5) * .10, a = fbmA(uv + vec2(w, 0.), vec2(30., 2.), 2.), b = fbmA(uv + vec2(w, 0.), vec2(90., 5.), 3.), n = fbm(uv, 4., 4.), n3 = vnoise(uv * 256., 256., 5.), cr = smoothstep(.955, .99, 1. - abs(fbmA(uv + vec2(w, 0.), vec2(14., 1.), 6.) * 2. - 1.));
  vec3 c = mix(vec3(.47, .385, .29), vec3(.79, .69, .55), a * .55 + b * .45) * (.86 + n * .24 + (n3 - .5) * .1); c *= 1. - cr * .6; h = .5 + (a - .5) * .3 + (b - .5) * .26 - cr * .4; col = S(c); rough = .9; metal = 0.;
}`],
    // a room's wall: paper with a faint stripe of leaves over plaster, damp at the foot of it, torn (2 m a tile, up is v)
    twPaper: [1024, 0.7, HD + `float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 26., 2.), n3 = vnoise(uv * 340., 340., 3.); vec2 q = uv * vec2(10., 10.); q.y += .5 * mod(floor(q.x), 2.); vec2 f = fract(q) - .5; float lf = smoothstep(.23, .17, length(f * vec2(1.7, 1.)) + .05 * sin(atan(f.y, f.x) * 6.)), stem = smoothstep(.03, .012, abs(f.x)) * .6, tr = smoothstep(.615, .64, n1 * .75 + n2 * .3);
  vec3 c = vec3(.86) * (.9 + n1 * .12 + (n3 - .5) * .06); c *= 1. - max(lf, stem) * .17; c = mix(c, c * vec3(.80, .70, .54), smoothstep(.45, .75, fbm(uv, 3., 5.)) * .5); c = mix(c, vec3(.80, .78, .73) * (.8 + n2 * .3), tr); h = .6 - tr * .3 + lf * .05 + (n2 - .5) * .06; col = S(c); rough = .93; metal = 0.;
}`],
    // steel under paint: rust through it at the edges of runs, rivets in rows, dents (2 m a tile)
    twSteel: [1024, 1.1, HD + `vec2 w = vec2(fbm(uv, 4., 1.) - .5, fbm(uv, 4., 2.) - .5); float n1 = fbm(uv, 4., 3.), n2 = fbm(uv, 30., 4.), n3 = vnoise(uv * 360., 360., 5.), run = fbmA(uv + w * .04, vec2(26., 3.), 6.), r = smoothstep(.54, .66, n1 * .6 + n2 * .28 + run * .26), edge = smoothstep(.48, .56, n1 * .6 + n2 * .28 + run * .26) - r;
  vec3 c = vec3(.80) * (.84 + n1 * .2 + (n3 - .5) * .1); c = mix(c, vec3(.93), edge * .25); vec3 ru = mix(vec3(.24, .115, .06), vec3(.50, .27, .13), n2 * .8 + n3 * .2); c = mix(c, ru, r * .92); c = mix(c, c * vec3(.72, .62, .52), smoothstep(.5, .8, run) * .5); h = .5 + (n1 - .5) * .2 + r * (n2 - .5) * .4 - r * .1; col = S(c); rough = mix(.50, .92, r); metal = mix(.35, .05, r);
}`],
    // a car's paint: dust on it, scratches, a rust spot (2 m a tile)
    twPaint: [512, 0.35, HD + `float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 24., 2.), n3 = vnoise(uv * 200., 200., 3.), sc = smoothstep(.985, .998, 1. - abs(fbmA(uv, vec2(3., 24.), 4.) * 2. - 1.)), du = smoothstep(.35, .8, n1 * .7 + n2 * .3); vec3 c = vec3(.92); c = mix(c, vec3(.62, .56, .47), du * .62); c = mix(c, vec3(.96), sc * .3); float ru = smoothstep(.64, .72, n2 * .6 + n1 * .45); c = mix(c, vec3(.36, .18, .09), ru * .8); h = .5 - ru * .2 + sc * .1; col = S(c); rough = .30 + du * .42 + ru * .3; metal = .25 * (1. - du);
}`],
    // cloth, woven, worn (1 m a tile)
    twCloth: [512, 0.8, HD + `float a = .5 + .5 * sin(uv.x * 6.2832 * 64.), b = .5 + .5 * sin(uv.y * 6.2832 * 64.), ch = step(.5, fract(uv.x * 32. + step(.5, fract(uv.y * 32.)) * .5)), n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 24., 2.), t = mix(a, b, ch); vec3 c = vec3(.82) * (.72 + n1 * .34 + (n2 - .5) * .2) * (.86 + t * .16); h = .4 + t * .3 + (n1 - .5) * .3; col = S(c); rough = .96; metal = 0.;
}`],
  };
  const regSurf = () => { const X = G.GFX; if (X && X.EXSRC) for (const k in SURF) if (!X.EXSRC[k]) X.EXSRC[k] = SURF[k]; };
  regSurf();
  const GC = {}, gk = (k, f) => GC[k] || (GC[k] = f());
  const canvasTex = (wd, ht, draw) => { const c = document.createElement('canvas'); c.width = wd; c.height = ht; const g = c.getContext('2d'); draw(g, wd, ht); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const haloTex = () => canvasTex(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.3, 'rgba(255,255,255,.42)'); q.addColorStop(0.65, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
  // the boards with signs on them: a sheet of sixteen (four across), what a small town on a country road had to say, fifteen years out in the
  // weather: 0-7 over the shops, 8 the gate's, 9 the filling station's, 10-11 on what ran on rails, 12-15 by the road
  const SIGNS = [['#a8382a', '#f4e8cc', 'cup', 'DINER', 'HOT COFFEE'], ['#1f4f7a', '#e8f0f4', 'bed', 'MOTEL', 'VACANCY'], ['#d8a020', '#2a2018', 'loaf', 'BAKERY', 'BAKED DAILY'], ['#2c6a4a', '#eef0dc', 'hammer', 'HARDWARE', 'TOOLS & PAINT'],
    ['#e8e0cc', '#a03020', 'shears', 'BARBER', 'WALK IN'], ['#4a3a6a', '#f0d890', 'cross', 'PHARMACY', 'SINCE 1961'], ['#c86a24', '#fff0d8', 'star', 'TOYS', 'GAMES & HOBBIES'], ['#30343a', '#f0c040', 'ring', 'GARAGE', 'TIRES & REPAIRS'],
    ['#c86a24', '#fff0d8', 'up', 'MAIN ST', 'STRAIGHT ON'], ['#e8e0cc', '#a8301e', 'drop', 'GAS', 'SERVICE STATION'], ['#2c6a4a', '#eef0dc', 'corn', 'FEED', 'GRAIN & SEED'], ['#30343a', '#e8dcc0', 'ring', 'FREIGHT', 'COUNTY LINE'],
    ['#1f4f7a', '#e8f0f4', 'bed', 'MOTEL', '2 MILES AHEAD'], ['#a8382a', '#f4e8cc', 'cup', 'DINER', 'EAT HERE'], ['#d8a020', '#3a2014', 'star', 'COUNTY FAIR', 'EVERY AUGUST'], ['#e8e0cc', '#2c4a6a', 'corn', 'FARM SHOP', 'FRESH EGGS']];
  // (a picture of what is sold there, in strokes: p a line through points, 1 across)
  const PICT = {
    bed: (p) => p([[-0.48, -0.32], [-0.48, 0.34]], [[-0.48, 0.16], [0.48, 0.16], [0.48, 0.34]], [[-0.48, -0.04], [0.3, -0.04], [0.48, 0.16]], [[-0.34, -0.06], [-0.34, -0.18], [-0.1, -0.18], [-0.1, -0.06]]),
    loaf: (p) => p([[-0.4, 0.3], [-0.4, -0.06], [-0.48, -0.16], [-0.36, -0.3], [0.36, -0.3], [0.48, -0.16], [0.4, -0.06], [0.4, 0.3], [-0.4, 0.3]], [[-0.16, -0.26], [-0.22, -0.04]], [[0.04, -0.26], [-0.02, -0.04]], [[0.24, -0.26], [0.18, -0.04]]),
    hammer: (p) => p([[0.02, -0.2], [0.02, 0.5]], [[-0.34, -0.2], [0.28, -0.2], [0.44, -0.4], [0.2, -0.38], [-0.34, -0.38], [-0.34, -0.2]]),
    shears: (p) => p([[-0.24, 0.16], [0.26, -0.48]], [[0.24, 0.16], [-0.26, -0.48]], [0, 1, 2, 3, 4, 5, 6, 7, 8].map((a) => [-0.3 + Math.cos(a * PI / 4) * 0.15, 0.3 + Math.sin(a * PI / 4) * 0.15]), [0, 1, 2, 3, 4, 5, 6, 7, 8].map((a) => [0.3 + Math.cos(a * PI / 4) * 0.15, 0.3 + Math.sin(a * PI / 4) * 0.15])),
    corn: (p) => p([[0, 0.5], [0, -0.48]], [[-0.26, -0.3], [0, -0.1], [0.26, -0.3]], [[-0.28, -0.06], [0, 0.14], [0.28, -0.06]], [[-0.26, 0.18], [0, 0.36], [0.26, 0.18]]),
  };
  const signTex = () => canvasTex(2048, 1024, (g0) => { SIGNS.forEach((s, i) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'), blob = (x, y, r, n) => { g.beginPath(); for (let k = 0; k < 11; k++) { const a = k / 11 * TAU, q = r * (0.45 + 0.75 * hsh(k, n, i + 40)); g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q * 1.25, y + Math.sin(a) * q); } g.closePath(); g.fill(); };
    g.fillStyle = s[0]; g.fillRect(0, 0, 512, 256); g.strokeStyle = s[1]; g.lineWidth = 9; g.strokeRect(16, 16, 480, 224);
    g.lineCap = g.lineJoin = 'round';
    if (PICT[s[2]]) { const z = 124; g.lineWidth = z * 0.1; PICT[s[2]]((...ls) => { for (const l of ls) { g.beginPath(); l.forEach((q, k) => g[k ? 'lineTo' : 'moveTo'](102 + q[0] * z, 128 + q[1] * z)); g.stroke(); } }); } else if (G.Odd) G.Odd.mark(g, s[2], 102, 128, 118, s[1]);
    if (G.Odd) { G.Odd.text(g, s[3], 330, 106, 92, { col: s[1], w: 0.16, max: 292 }); G.Odd.text(g, s[4], 330, 200, 30, { col: s[1], max: 284 }); }
    // bleached by the sun, most at the top and in patches
    { const q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, 'rgba(188,180,162,.52)'); q.addColorStop(1, 'rgba(170,160,142,.26)'); g.fillStyle = q; g.fillRect(0, 0, 512, 256); } g.fillStyle = 'rgba(196,188,170,.13)'; for (let k = 0; k < 9; k++) blob(hsh(k, i, 21) * 512, hsh(i, k, 22) * 256, 40 + 60 * hsh(k, i, 23), k);
    // the paint come off down to the plate: in clusters, along the edges and here and there across the letters; rust round each
    for (let k = 0; k < 15; k++) { const e = k < 10, a = hsh(k, i, 24), x = e && k % 2 ? (hsh(i, k, 25) < 0.5 ? 8 : 504) : a * 512, y = e && !(k % 2) ? (hsh(i, k, 25) < 0.4 ? 6 : 250) : 30 + hsh(i, k, 26) * 200, r = (e ? 15 : 9) * (0.5 + 1.3 * hsh(k, i, 27));
      for (let m = 0; m < 6; m++) { const u = x + (hsh(m, k, i) - 0.5) * r * 5, v = y + (hsh(k, m, i + 9) - 0.5) * r * 3, z = r * (0.25 + 0.8 * hsh(m, i, k)); g.fillStyle = 'rgba(112,58,28,.8)'; blob(u, v, z + 3, m + k * 7); g.fillStyle = hsh(k, m, i) < 0.6 ? '#6a4028' : '#8a8478'; blob(u, v, z, m + k * 7); } }
    // rain run down it from there, rust up from its foot, specks
    for (let k = 0; k < 30; k++) { const a = hsh(k, i, 5) * 512, y = 120 * hsh(k, 3, i), l = 40 + 190 * hsh(i, k, 6), q = g.createLinearGradient(0, y, 0, y + l), t = k % 3 ? '58,44,32' : '118,62,30'; q.addColorStop(0, `rgba(${t},.44)`); q.addColorStop(1, `rgba(${t},0)`); g.fillStyle = q; g.fillRect(a, y, 2 + 8 * hsh(k, 7, i), l); }
    for (let k = 0; k < 20; k++) { const a = hsh(k, i, 8) * 512, r = 8 + 34 * hsh(i, k, 10), q = g.createRadialGradient(a, 252, 0, a, 252, r); q.addColorStop(0, 'rgba(104,54,26,.8)'); q.addColorStop(1, 'rgba(104,54,26,0)'); g.fillStyle = q; g.fillRect(a - r, 252 - r, r * 2, r + 4); }
    for (let k = 0; k < 90; k++) { const r = 1.5 + 6 * Math.pow(hsh(k, i, 3), 3); g.fillStyle = hsh(k, 4, i) < 0.5 ? 'rgba(70,50,36,.4)' : 'rgba(20,18,16,.2)'; g.beginPath(); g.ellipse(hsh(i, k, 1) * 512, hsh(k, i, 2) * 256, r, r * (1 + 2 * hsh(i, 9, k)), 0, 0, TAU); g.fill(); }
    // a corner or an edge broken away: what it was nailed to shows
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; { const q = Math.floor(hsh(i, 1, 31) * 4), x = q & 1 ? 512 : 0, y = q & 2 ? 256 : 0; blob(x, y, 34 + 34 * hsh(i, 2, 31), 3); blob(512 - x, y + (y ? -1 : 1) * 110 * hsh(i, 3, 31), 12 + 14 * hsh(i, 4, 31), 5); blob(90 + 330 * hsh(i, 5, 31), 256 - y, 12 + 16 * hsh(i, 6, 31), 6); } g.globalCompositeOperation = 'source-over';
    g0.drawImage(c, (i % 4) * 512, (i >> 2) * 256); }); });
  // what hangs or flies in the wind, by the time of the game: uv.x is how far from where it is held (0) to its free end (1)
  const WT = { value: 0 };
  function flying(m) { m.onBeforeCompile = (q) => { q.uniforms.uWT = WT; q.vertexShader = 'uniform float uWT;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  { float a = clamp(uv.x, 0., 1.), ph = dot(position.xz, vec2(.37, .53)), s = uWT * 7. + ph - a * 7.; transformed.xz += normalize(normal.xz + vec2(1e-4)) * (sin(s) * .26 + sin(s * 1.7 + 1.3) * .11) * a; transformed.y += sin(s * .8 + 2.) * .12 * a; }'); }; m.customProgramCacheKey = () => 'twFlying'; return m; }

  const MK = ['twSoil', 'twGrass', 'twRoad', 'twConc', 'twBrick', 'twSide', 'twRoof', 'twWood', 'twBeam', 'twPaper', 'twSteel', 'twPaint', 'twCloth', 'twFlag', 'twGlass', 'twLine', 'twSign', 'twGlow', 'twHalo', 'twBlack'];
  function mats(w) {
    const M = G.Tex.materials('twister');
    if (!M.twSoil) {
      regSurf();
      const X = G.GFX, t = G.Tex.tex || {};
      const tx = (n, fb) => { let r = null; try { r = X && X.tex ? X.tex(n) : null; } catch (e) { r = null; } return r || fb || {}; };
      const mat = (tex, ns, extra) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: tex.map || null, normalMap: tex.normalMap || null, color: new THREE.Color(0xffffff), roughness: 1, metalness: 0 }, tex.orm ? { roughnessMap: tex.orm, aoMap: tex.orm, metalnessMap: tex.orm } : null, extra || {})); m.normalScale.set(ns, ns); return m; };
      const bare = (o) => new THREE.MeshBasicMaterial(Object.assign({ color: 0xffffff }, o)), two = { side: THREE.DoubleSide };
      const L = {
        twSoil: mat(tx('twSoil', t.smooth), 1.5), twGrass: mat(tx('twGrass', t.smooth), 1.1), twRoad: mat(tx('twRoad', t.smooth), 1.0), twConc: mat(tx('twConc', t.smooth), 1.0), twBrick: mat(tx('twBrick', t.smooth), 1.2), twSide: mat(tx('twSide', t.wood), 1.0), twRoof: mat(tx('twRoof', t.smooth), 1.2), twWood: mat(tx('twWood', t.wood), 1.0), twBeam: mat(tx('twBeam', t.wood), 1.0), twPaper: mat(tx('twPaper', t.smooth), 0.6),
        twSteel: mat(tx('twSteel', t.smooth), 0.9, { metalness: 1 }), twPaint: mat(tx('twPaint', t.smooth), 0.5, { metalness: 1 }), twCloth: mat(tx('twCloth', t.smooth), 0.7, two), twFlag: mat(tx('twCloth', t.smooth), 0.5, two),
        twGlass: new THREE.MeshStandardMaterial({ color: 0x2a363a, roughness: 0.09, metalness: 0.35, envMapIntensity: 1.2 }),
        twLine: mat(tx('twConc', t.smooth), 0.4, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
        twSign: new THREE.MeshStandardMaterial({ map: gk('signT', signTex), roughness: 0.8, metalness: 0.1, alphaTest: 0.5 }),
        twGlow: bare({}), twHalo: bare({ map: gk('haloT', haloTex), blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide }), twBlack: new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: 1 }),
      };
      for (const k of MK) { const m = L[k]; m.name = k; if (m.isMeshStandardMaterial && !/Glass|Paint|Steel/.test(k)) m.envMapIntensity = 0.4; M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; if (k === 'twFlag') { flying(m); flying(c); } }
      // what every field shares, in this field's own
      const as = (k, from, color) => { const m = L[from].clone(); if (color) m.color.set(color); M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; };
      as('wall', 'twConc'); as('block', 'twConc', '#d8d4cc'); as('trim', 'twConc', '#f0ece4'); as('rock', 'twSoil'); as('floor', 'twRoad', '#e8e4dc'); as('cobble', 'twRoad'); as('wood', 'twWood', '#c8ac88'); as('woodDark', 'twWood', '#8a7058');
    }
    if (w && w.mats && w.mats.vc && w.mats.vc !== M.vc) for (const k of MK) if (!w.mats.vc[k]) w.mats.vc[k] = M.vc[k];
    return M;
  }

  // ================================================================ drawing kit
  // What is built is set down first, its boxes at once and its look put off (K.q); what gives light says so (K.emit). Then K.flush draws it
  // all, every corner in the light that falls there: the sun and the sky are the scene's own; here the warmth of lamps, the shade under what stands over a place
  const I4 = new THREE.Matrix4();
  const TUNE = { lo: [0.80, 0.80, 0.80], hi: [1.06, 1.05, 1.03], y0: -6, y1: 6 };
  function kit(w) {
    if (w._tw) return w._tw;
    const em = [], q = [], C = 9, cells = new Map(), key = (i, j) => (i + 500) * 4096 + j + 500;
    const K = { w, em, q, soft: new G.Batch(), dim: [] };
    K.emit = (x, y, z, c, k, r) => { em.push([x, y, z, c[0] * k, c[1] * k, c[2] * k, r || 5]); };
    // (a place under something: k of the open light is left there, out to r)
    K.shade = (x, z, r, k, y1) => { K.dim.push([x, z, r, k, y1 === undefined ? 99 : y1]); };
    K.draw = (fn) => { q.push(fn); };
    const SOFT = new Set(['twHalo', 'twFlag']);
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
      if (mk === 'twWood' && y1 - y0 > 0.5 && x1 - x0 < 0.5 && z1 - z0 < 0.5) mk = 'twBeam'; o = o || {}; const s = 1 / (o.uv || 2), c = o.c || [1, 1, 1], sk = o.sk || '', X = x1 - x0, Y = y1 - y0, Z = z1 - z0, oo = { raw: o.raw, g0: o.g === undefined ? (y0 < 0.3 && Y > 0.5 ? 0.3 : 0) : o.g, st: o.st, gy: m ? m.elements[13] : 0 }, e = m && m.elements;
      const P = (x, y, z) => (e ? [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]] : [x, y, z]), D = (x, y, z) => (e ? [e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z] : [x, y, z]);
      const f = (k, O, U, W, n, uv) => { if (!sk.includes(k)) K.face(mk, P(...O), D(...U), D(...W), D(...n), uv.map((q) => q * s), c, oo); };
      f('e', [x1, y0, z1], [0, 0, -Z], [0, Y, 0], [1, 0, 0], [-z1, y0, -z0, y1]); f('w', [x0, y0, z0], [0, 0, Z], [0, Y, 0], [-1, 0, 0], [z0, y0, z1, y1]); f('s', [x0, y0, z1], [X, 0, 0], [0, Y, 0], [0, 0, 1], [x0, y0, x1, y1]); f('n', [x1, y0, z0], [-X, 0, 0], [0, Y, 0], [0, 0, -1], [-x1, y0, -x0, y1]);
      f('t', [x0, y1, z1], [X, 0, 0], [0, 0, -Z], [0, 1, 0], [x0, -z1, x1, -z0]); if (y0 > 0.02 || m) f('b', [x0, y0, z0], [X, 0, 0], [0, 0, Z], [0, -1, 0], [x0, z0, x1, z1]);
    };
    K.geo = (mk, geo, m, c, raw) => { const e = m.elements, L = raw ? [1, 1, 1] : K.light(e[12], e[13] + 0.5, e[14]), B = SOFT.has(mk) ? K.soft : w.batch; if (B.geo) B.geo(mk, geo, m, { tint: tin(c, L) }); };
    // a tube along points, each [x, y, z, r]; len: metres a tile up its bark
    K.pipe = (mk, pts, seg, c, o) => {
      if (!w.batch._grp) return;
      const n = pts.length - 1, fr = []; let up = [0, 1, 0], L = 0; const Ls = [0];
      for (let j = 0; j <= n; j++) { const a = pts[Math.max(0, j - 1)], b = pts[Math.min(n, j + 1)], d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); if (j) { L += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1], pts[j][2] - pts[j - 1][2]); Ls.push(L); } const u = V(...up); if (j === 0 && Math.abs(d.y) > 0.9) u.set(1, 0, 0); u.addScaledVector(d, -u.dot(d)).normalize(); up = [u.x, u.y, u.z]; fr.push([u, V(0, 0, 0).crossVectors(d, u)]); }
      const rep = Math.max(1, Math.round(TAU * pts[0][3] / 1.5)) / 2;
      K.skin(mk === 'twWood' ? 'twBeam' : mk, seg, n, (i, j) => { const a = i / seg * TAU, p = pts[j], [u, v] = fr[j], cu = Math.cos(a) * p[3], cv = Math.sin(a) * p[3]; return [p[0] + u.x * cu + v.x * cv, p[1] + u.y * cu + v.y * cv, p[2] + u.z * cu + v.z * cv]; }, Object.assign({ wrap: true, c, uv: (i, j) => [i / seg * rep, Ls[j] / 3] }, o));
    };
    // a soft light over the ground or a wall round what shines
    K.halo = (x, y, z, n, s, c, k) => { const G0 = K.g('twHalo'); if (!G0) return; quad(G0, n[1] ? [[x - s, y, z + s], [x + s, y, z + s], [x + s, y, z - s], [x - s, y, z - s]] : n[0] ? [[x, y - s, z + s], [x, y - s, z - s], [x, y + s, z - s], [x, y + s, z + s]] : [[x - s, y - s, z], [x + s, y - s, z], [x + s, y + s, z], [x - s, y + s, z]], n, [[0, 0], [1, 0], [1, 1], [0, 1]], mul(c, k)); };
    K.flush = () => { for (const f of q.splice(0)) f(); };
    w.deferred.push((grp) => { if (K.soft.g) for (const m of K.soft.build(w.mats, grp, false, null)) { m.receiveShadow = m.material.isMeshStandardMaterial; if (m.material.transparent) m.renderOrder = 3; } });
    Object.defineProperty(w, '_tw', { value: K, enumerable: false, configurable: true, writable: true });
    return K;
  }
  // a box that stops you: what is drawn on it is its own business (no fire laid on its top)
  const stop = (w, x0, y0, z0, x1, y1, z1, surf, o) => { const c = w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'stone', tag: o && o.tag }); c.vis = true; c.noFire = true; c.mk = surf === 'wood' ? 'twWood' : surf === 'metal' ? 'twSteel' : surf === 'dirt' ? 'twSoil' : surf === 'cloth' ? 'twCloth' : 'twConc'; return c; };
  const SURFOF = (mk) => (mk === 'twWood' || mk === 'twSide' || mk === 'twRoof' ? 'wood' : mk === 'twSteel' || mk === 'twPaint' ? 'metal' : mk === 'twCloth' ? 'wood' : mk === 'twSoil' || mk === 'twGrass' ? 'dirt' : 'stone');
  const both = (w, mk, x0, y0, z0, x1, y1, z1, o) => { const K = kit(w), c = stop(w, x0, y0, z0, x1, y1, z1, (o && o.surf) || SURFOF(mk), o); K.draw(() => K.box(mk, x0, y0, z0, x1, y1, z1, o)); return c; };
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


  // ================================================================ what hangs in the air
  // A piece of ground: { f(x, z): how far inside its outline the point lies (m, about; under 0: outside), y its level, top(x, z): what lies
  // there, an index into TOP, side: what it is made of under that }. What stops you and what is drawn are cut from the same half-metre
  // squares (those whose middle lies inside); the drawn edge runs along f = 0 itself, its corners drawn to it. Its belly hangs 1.7 m and
  // deeper under it, more towards the middle, and its boxes with it
  const KILL = -26, RIM = 1.7;
  const TOP = ['twGrass', 'twRoad', 'twConc', 'twSoil', 'twWood'], TSURF = ['dirt', 'stone', 'stone', 'dirt', 'wood'], GRASS = 0, ROAD = 1, CONC = 2, SOIL = 3, WOOD = 4;
  const wob = (x, z, k) => 0.55 * nz2(x * 0.23 + k, z * 0.23 - k) + 0.40 * nz2(x * 0.71 - k, z * 0.71 + k * 2) + 0.14 * nz2(x * 1.7, z * 1.7 + k);
  // a slab broken off: a rectangle, its edge ragged by a, its corners gone
  const slabF = (x0, z0, x1, z1, k, a, cut) => (x, z) => { const u = Math.min(x - x0, x1 - x), v = Math.min(z - z0, z1 - z), c = cut === undefined ? 1.6 : cut; return Math.min(u, v, (u + v - c) * 0.72) + (a === undefined ? 1 : a) * wob(x, z, k) * 0.8 - 0.25; };
  const bellyD = (f, x, z) => RIM + cl(f, 0, 7) * 0.30 + 0.9 * NA(x * 0.33, z * 0.33) * Math.min(1, Math.max(0, f) / 1.6);
  function land(w, W, D, sh) {
    const K = kit(w), N2 = W * 2, M2 = D * 2, own = new Int8Array(N2 * M2).fill(-1), tp = new Uint8Array(N2 * M2), dp = new Uint8Array(N2 * M2);
    sh.forEach((s, k) => { const b = s.box || [0, 0, W, D], i0 = Math.max(0, Math.floor(b[0] * 2)), i1 = Math.min(N2, Math.ceil(b[2] * 2)), j0 = Math.max(0, Math.floor(b[1] * 2)), j1 = Math.min(M2, Math.ceil(b[3] * 2)); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (s.f(i / 2 + 0.25, j / 2 + 0.25) >= 0) own[j * N2 + i] = k; });
    // (a square hanging by one side only: gone. One with three sides to it: filled)
    for (let pass = 0; pass < 2; pass++) for (let j = 0; j < M2; j++) for (let i = 0; i < N2; i++) { const q = j * N2 + i, nb = [i ? own[q - 1] : own[q], i < N2 - 1 ? own[q + 1] : own[q], j ? own[q - N2] : own[q], j < M2 - 1 ? own[q + N2] : own[q]], on = nb.filter((v) => v >= 0).length; if (own[q] >= 0 && on <= 1) own[q] = -1; else if (own[q] < 0 && on >= 3) own[q] = nb.find((v) => v >= 0); }
    for (let q = 0; q < own.length; q++) if (own[q] >= 0) { const s = sh[own[q]], x = (q % N2) / 2 + 0.25, z = ((q / N2) | 0) / 2 + 0.25, f = s.f(x, z); tp[q] = s.top ? s.top(x, z) : 0; dp[q] = f < 1.2 ? 0 : f < 3.5 ? 1 : 2; }
    // ---- the boxes: runs alike along x, runs alike down z in one
    const BD = [RIM, 2.5, 3.3], open = []; const put = (r) => { const s = sh[r.o], c = w.addCollider(r.i0 / 2, s.y - BD[r.d], r.j0 / 2, r.i1 / 2, s.y, r.j1 / 2, { surf: TSURF[r.t] }); c.vis = true; c.noFire = true; c.mk = TOP[r.t]; };
    for (let j = 0; j <= M2; j++) { const runs = []; if (j < M2) for (let i = 0; i < N2;) { const q = j * N2 + i; if (own[q] < 0) { i++; continue; } let e = i + 1; while (e < N2 && own[j * N2 + e] === own[q] && tp[j * N2 + e] === tp[q] && dp[j * N2 + e] === dp[q]) e++; runs.push({ i0: i, i1: e, o: own[q], t: tp[q], d: dp[q], j0: j, j1: j + 1 }); i = e; }
      for (let k = open.length - 1; k >= 0; k--) { const r = open[k], n = runs.findIndex((u) => u.i0 === r.i0 && u.i1 === r.i1 && u.o === r.o && u.t === r.t && u.d === r.d); if (n >= 0) { r.j1 = j + 1; runs.splice(n, 1); } else { put(r); open.splice(k, 1); } } open.push(...runs); }
    const sub = (x, z) => { const a = Math.floor(x * 2), b = Math.floor(z * 2); return a < 0 || b < 0 || a >= N2 || b >= M2 ? -1 : own[b * N2 + a]; };
    const whole = (x, z) => { const a = Math.floor(x) * 2, b = Math.floor(z) * 2; if (a < 0 || b < 0 || a >= N2 || b >= M2) return false; const q = b * N2 + a, k = own[q]; return k >= 0 && own[q + 1] === k && own[q + N2] === k && own[q + N2 + 1] === k; };
    const A = { W, D, sh, own: sub, whole, h: (x, z) => { const k = sub(x, z); return k < 0 ? null : sh[k].y; } };
    K.draw(() => drawLand(w, K, A, own, tp)); return A;
  }
  // how it is made from the top down: [to this depth, of this, its colour]
  const LAYERS = { soil: [[0.12, 'top'], [0.62, 'twSoil', [0.62, 0.56, 0.5]], [RIM, 'twSoil', [1, 1, 1]]], road: [[0.16, 'top'], [0.40, 'twConc', [0.66, 0.62, 0.56]], [RIM, 'twSoil', [1, 0.96, 0.9]]], conc: [[0.55, 'twConc', [0.9, 0.9, 0.9]], [RIM, 'twSoil', [0.95, 0.9, 0.85]]], deck: [[1.1, 'twConc', [0.86, 0.86, 0.86]], [RIM, 'twConc', [0.6, 0.6, 0.6]]] };
  function drawLand(w, K, A, own, tp) {
    const { W, D, sh } = A, N2 = W * 2, M2 = D * 2, O = (i, j) => (i < 0 || j < 0 || i >= N2 || j >= M2 ? -2 : own[j * N2 + i]), e = 0.12;
    const VC = new Map(), corner = (i, j) => {
      const q = j * (N2 + 1) + i; let v = VC.get(q); if (v) return v; const k = [O(i - 1, j - 1), O(i, j - 1), O(i - 1, j), O(i, j)], x = i / 2, z = j / 2, S = new Set(k.filter((s) => s !== -2)); v = [x, z, 0, 0, 0];
      if (S.size > 1 && !k.includes(-2)) { const f = sh[Math.max(...k)].f, a = (f(x + e, z) - f(x - e, z)) / (2 * e), b = (f(x, z + e) - f(x, z - e)) / (2 * e), l = Math.hypot(a, b) || 1e-6, d = cl(f(x, z) / Math.max(0.5, l), -0.3, 0.3); v = [x - a / l * d, z - b / l * d, -a / l, -b / l, 1]; } else if (S.size > 1) v[4] = 1;
      VC.set(q, v); return v; };
    const US = [4, 4, 3, 4, 2], topC = (t, x, z) => { const v = nz2(x * 0.11, z * 0.11), u = nz2(x * 0.5 + 7, z * 0.5), k = 1 + (t === GRASS ? 0.14 : 0.10) * v + 0.05 * u; return t === GRASS ? [k * (1 + 0.05 * v), k, k * (1 - 0.06 * v)] : [k, k, k]; };
    // (a corner is shared by up to four squares: what it costs to work out is kept with it, p.t and p.b, for the last that asked)
    const vt = (G0, s, t, p) => { const x = p[0], z = p[1], m = p.t, c = m && m[0] === s && m[1] === t ? m[2] : (p.t = [s, t, tin(topC(t, x, z), K.light(x, s.y + 0.3, z, 0, 1, 0))])[2], d = p[4] ? 0.86 : 1; G0.p.push(x, s.y, z); G0.n.push(0, 1, 0); G0.u.push(x / US[t], -z / US[t]); G0.c.push(c[0] * d, c[1] * d, c[2] * d); return G0.p.length / 3 - 1; };
    const vbOf = (s, p) => { const x = p[0], z = p[1], f = p[4] ? 0 : s.f(x, z), d = p[4] ? RIM : bellyD(f, x, z), y = s.y - d, g = (a, b) => (p[4] ? 0 : bellyD(s.f(x + a, z + b), x + a, z + b)), nx = (g(0.5, 0) - g(-0.5, 0)), nz = (g(0, 0.5) - g(0, -0.5)), l = Math.hypot(nx, 1, nz), k = (0.62 + 0.3 * NB(x * 0.5, z * 0.5)) * lerp(1, 0.7, ss(0, 5, f)), c = tin(s.side === 'deck' ? [k, k, k] : [k, k * 0.96, k * 0.9], K.light(x, y - 0.3, z, 0, -1, 0)); return [s, x, y, z, nx / l, -1 / l, nz / l, c[0], c[1], c[2]]; };
    const vb = (G0, s, p) => { const m = p.b && p.b[0] === s ? p.b : (p.b = vbOf(s, p)); G0.p.push(m[1], m[2], m[3]); G0.n.push(m[4], m[5], m[6]); G0.u.push(m[1] / 4, m[3] / 4); G0.c.push(m[7], m[8], m[9]); return G0.p.length / 3 - 1; };
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const i = x * 2, j = z * 2, k = [O(i, j), O(i + 1, j), O(i, j + 1), O(i + 1, j + 1)]; if (k.every((v) => v < 0)) continue;
      const t = [tp[j * N2 + i], tp[j * N2 + i + 1], tp[(j + 1) * N2 + i], tp[(j + 1) * N2 + i + 1]]; let plain = k.every((v) => v === k[0]) && t.every((v) => v === t[0]); if (plain) for (let a = -1; a < 3 && plain; a++) for (const q of [O(i + a, j - 1), O(i + a, j + 2), O(i - 1, j + a), O(i + 2, j + a)]) if (q !== k[0] && q !== -2) { plain = false; break; }
      const quad4 = (a, b, n, s, tt) => { const q = [[0, 0], [n, 0], [0, n], [n, n]].map(([c, d]) => corner(a + c, b + d)), G0 = K.g(TOP[tt]), G1 = K.g(s.side === 'deck' ? 'twConc' : 'twSoil'); if (!G0) return; const p = q.map((v) => vt(G0, s, tt, v)); G0.i.push(p[0], p[3], p[1], p[0], p[2], p[3]); if (s.noBelly) return; const r = q.map((v) => vb(G1, s, v)); G1.i.push(r[0], r[1], r[3], r[0], r[3], r[2]); };
      if (plain) quad4(i, j, 2, sh[k[0]], t[0]); else k.forEach((v, e4) => { if (v >= 0) quad4(i + (e4 & 1), j + (e4 >> 1), 1, sh[v], t[e4]); });
    }
    // ---- the faces where it was torn off
    const edge = (i0, j0, i1, j1, ex, ez, s, t) => {
      const P = [corner(i0, j0), corner(i1, j1)], X = Math.abs(ex) > Math.abs(ez), flip = (P[1][0] - P[0][0]) * ez - (P[1][1] - P[0][1]) * ex > 0, N = P.map((p) => (p[2] * ex + p[3] * ez > 0.2 ? [p[2], p[3]] : [ex, ez])); let y0 = 0;
      for (const [y1, mk0, c0] of LAYERS[s.side || 'soil']) {
        const mk = mk0 === 'top' ? TOP[t] : mk0, cc = c0 || [0.8, 0.8, 0.8], G0 = K.g(mk); if (!G0) return; const n = Math.max(1, Math.round((y1 - y0) / 0.5)), sc = mk === 'twConc' ? 3 : 4, off = (x, z, d) => (d <= 0.001 || d >= RIM - 0.001 ? 0 : (s.side === 'deck' ? 0.06 : 0.22) * (NB(x * 1.3 + d * 2, z * 1.3 - d) - 0.35) * Math.min(1, d * 2.5));
        for (let r = 0; r < n; r++) { const d0 = lerp(y0, y1, r / n), d1 = lerp(y0, y1, (r + 1) / n), o = G0.p.length / 3; for (const [e2, d] of [[0, d0], [1, d0], [1, d1], [0, d1]]) { const p = P[e2], m = N[e2], f = off(p[0], p[1], d), x = p[0] + m[0] * f, z = p[1] + m[1] * f, y = s.y - d, k = (0.94 + 0.2 * (NA(x * 0.4 + y, z * 0.4) - 0.5)) * (1 - 0.18 * d / RIM), c = tin(mul(cc, k), K.light(x + m[0] * 0.3, y, z + m[1] * 0.3, m[0], 0, m[1])); G0.p.push(x, y, z); G0.n.push(m[0], 0, m[1]); G0.u.push((X ? z : x) / sc, y / sc); G0.c.push(c[0], c[1], c[2]); } if (flip) G0.i.push(o, o + 2, o + 1, o, o + 3, o + 2); else G0.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
        y0 = y1;
      }
      // (roots, or the bars and pipes that were in it, hang out of it)
      const mx = (P[0][0] + P[1][0]) / 2, mz = (P[0][1] + P[1][1]) / 2, h = hsh(mx, mz, 70); if (h < 0.17) { const rock1 = s.side === 'soil' || h < 0.05, L = 0.6 + 2.0 * hsh(mz, mx, 71), d0 = rock1 ? 0.35 + 0.9 * hsh(mx, mz, 72) : 0.25, r0 = rock1 ? 0.035 + 0.04 * hsh(mx, mz, 73) : 0.022, sw = nz2(mx, mz) * 0.8, pts = []; for (let q = 0; q <= 4; q++) { const u = q / 4; pts.push([mx + ex * (0.02 + 0.5 * Math.sin(u * 1.5) * L * 0.5) + ez * sw * u * u, s.y - d0 - L * u * u * 0.8, mz + ez * (0.02 + 0.5 * Math.sin(u * 1.5) * L * 0.5) + ex * sw * u * u, r0 * (rock1 ? 1 - u * 0.75 : 1)]); } K.pipe(rock1 ? 'twWood' : 'twSteel', pts, 5, rock1 ? [0.5, 0.42, 0.34] : [0.5, 0.34, 0.26], {}); }
    };
    for (let j = 0; j < M2; j++) for (let i = 0; i < N2; i++) { const a = own[j * N2 + i]; if (a < 0) continue; const s = sh[a], t = tp[j * N2 + i], g = (b) => b !== a && b !== -2; if (g(O(i + 1, j))) edge(i + 1, j, i + 1, j + 1, 1, 0, s, t); if (g(O(i - 1, j))) edge(i, j, i, j + 1, -1, 0, s, t); if (g(O(i, j + 1))) edge(i, j + 1, i + 1, j + 1, 0, 1, s, t); if (g(O(i, j - 1))) edge(i, j, i + 1, j, 0, -1, s, t); }
  }
  // ---- what fell across a gap, to walk on: along ax at c from u0 (level h0) to u1 (level h1), hw half its width. Level for LET m at its
  // higher end, then even down to the other. st: road (a strip of it on its slab), truss (a foot bridge of steel), planks (boards on two
  // poles), board (a billboard lying on its back), box (a long container)
  const LET = 1.1;
  TW.deck = (q, u) => { const t = (u - q.u0) / (q.u1 - q.u0), L = Math.abs(q.u1 - q.u0), hi = q.h1 > q.h0 ? 1 : 0, d = (hi ? 1 - t : t) * L, a = hi ? q.h1 : q.h0, b = hi ? q.h0 : q.h1; return 0.06 + (a === b ? a : lerp(a, b, cl((d - LET) / (L - LET - 0.3), 0, 1))); };
  function link(w, A, q) {
    const K = kit(w), X = q.ax === 'x', L = Math.abs(q.u1 - q.u0), sg = q.u1 > q.u0 ? 1 : -1, c = q.c, hw = q.hw, st = q.st, lo = Math.min(q.u0, q.u1), hi = Math.max(q.u0, q.u1), hy = (u) => TW.deck(q, u), P = (u, y, v) => (X ? [u, y, c + v] : [c + v, y, u]), flat = q.h0 === q.h1, th = st === 'road' ? 0.5 : st === 'box' ? 2.4 : 0.34, sf = st === 'road' ? 'stone' : st === 'planks' ? 'wood' : 'metal';
    const bx = (a, b, v0, v1, y0, y1, s, o) => stop(w, X ? a : c + v0, y0, X ? c + v0 : a, X ? b : c + v1, y1, X ? c + v1 : b, s, o);
    // its boxes: half a metre each where it slopes, down to the ground where it lies over ground (what broke off fills the space under it)
    const n = flat ? 1 : Math.round(L * 2); for (let i = 0; i < n; i++) { const a = lo + L * i / n, b = lo + L * (i + 1) / n, m = (a + b) / 2, y = hy(m), g = flat ? null : A && A.h(...(X ? [m, c] : [c, m])); bx(a, b, -hw, hw, g !== null && g !== undefined && g < y ? g - 0.2 : y - th, y, sf, { tag: 'bridge' }); }
    const rails = q.rail || []; // [side, from, to] of its length (0..1)
    for (const [s, t0, t1] of rails) { const k = flat ? 1 : Math.max(1, Math.round(L * (t1 - t0))); for (let i = 0; i < k; i++) { const a = lo + L * lerp(t0, t1, i / k), b = lo + L * lerp(t0, t1, (i + 1) / k), y = hy((a + b) / 2); bx(a, b, s > 0 ? hw - 0.10 : -hw, s > 0 ? hw : -hw + 0.10, y - 0.1, y + 1.05, 'metal').ghost = true; } }  // (open rails: shots go between them)
    K.draw(() => {
      const seg = flat ? [[lo, hi]] : (() => { const k = Math.ceil(L / 1.0), R = []; const br = q.h1 > q.h0 ? [q.u1 - sg * LET, q.u0 + sg * 0.3] : [q.u0 + sg * LET, q.u1 - sg * 0.3]; const cut = [lo, ...br.sort((a, b) => a - b), hi]; for (let i = 0; i + 1 < cut.length; i++) { const m = Math.max(1, Math.round((cut[i + 1] - cut[i]) / 1.2)); for (let j = 0; j < m; j++) R.push([lerp(cut[i], cut[i + 1], j / m), lerp(cut[i], cut[i + 1], (j + 1) / m)]); } void k; return R; })();
      // a slab between two heights, its top, sides, underside and ends
      const plate = (mk, v0, v1, y0, y1, col, uv, sk) => { const s1 = 1 / (uv || 3); seg.forEach(([a, b], i) => { const ya = hy(a), yb = hy(b), d = b - a, sl = (yb - ya) / d, l = Math.hypot(1, sl), up = X ? [-sl / l, 1 / l, 0] : [0, 1 / l, -sl / l], f = (O, U1, W1, nn, t) => K.face(mk, O, U1, W1, nn, t, col, { st: 1.6 }), run = (y) => { const p = P(a, ya + y, 0), r = P(b, yb + y, 0); return [r[0] - p[0], r[1] - p[1], r[2] - p[2]]; }, side = (v) => (X ? [0, 0, v] : [v, 0, 0]);
        f(P(a, ya + y1, v0), run(y1), side(v1 - v0), up, [a * s1, v0 * s1, b * s1, v1 * s1]); if (sk !== 'b') f(P(a, ya + y0, v0), run(y0), side(v1 - v0), up.map((v) => -v), [a * s1, v0 * s1, b * s1, v1 * s1]);
        for (const s of [-1, 1]) f(P(a, ya + y0, s > 0 ? v1 : v0), run(y0), [0, y1 - y0, 0], side(s), [a * s1, y0 * s1, b * s1, y1 * s1]);
        if (i === 0) f(P(a, ya + y0, v0), side(v1 - v0), [0, y1 - y0, 0], X ? [-1, 0, 0] : [0, 0, -1], [v0 * s1, y0 * s1, v1 * s1, y1 * s1]); if (i === seg.length - 1) f(P(b, yb + y0, v0), side(v1 - v0), [0, y1 - y0, 0], X ? [1, 0, 0] : [0, 0, 1], [v0 * s1, y0 * s1, v1 * s1, y1 * s1]); }); };
      const bar = (a, ya, va, b, yb, vb, r, mk, col) => K.pipe(mk || 'twSteel', [[...P(a, hy(a) + ya, va), r], [...P(b, hy(b) + yb, vb), r]], 6, col || [0.52, 0.56, 0.55], {});
      const h = hsh(q.u0, c, 74), tone = [[0.60, 0.66, 0.64], [0.66, 0.46, 0.30], [0.46, 0.55, 0.62]][Math.floor(h * 3)];
      if (st === 'road') { plate('twRoad', -hw, hw, -0.16, 0, [1, 1, 1], 4); plate('twConc', -hw + 0.05, hw - 0.05, -th, -0.16, [0.72, 0.68, 0.62], 3); const k = Math.floor(L / 2.4); for (let i = 0; i < k; i++) { const a = lo + (i + 0.3) * L / k, b = a + 1.1; if (flat) line(K, X ? a : c - 0.07, X ? c - 0.07 : a, X ? b : c + 0.07, X ? c + 0.07 : b, hy(a), [1.25, 1.02, 0.42]); } for (let i = 0; i < 5; i++) for (const e1 of [lo, hi]) { const v = lerp(-hw + 0.3, hw - 0.3, hsh(i, e1, 75)), out = e1 === lo ? -1 : 1; void out; K.pipe('twSteel', [[...P(e1, hy(e1) - 0.3, v), 0.016], [...P(e1 + (e1 === lo ? -0.3 : 0.3), hy(e1) - 0.34, v + 0.1), 0.016]], 4, [0.5, 0.3, 0.2], {}); } }
      else if (st === 'truss') { plate('twSteel', -hw, hw, -0.1, 0, mul(tone, 1.0), 2); for (const s of [-1, 1]) plate('twSteel', s > 0 ? hw - 0.16 : -hw, s > 0 ? hw : -hw + 0.16, -th, -0.1, mul(tone, 0.8), 2); const k = Math.max(2, Math.round(L / 1.6)); for (let i = 0; i < k; i++) { const a = lo + L * i / k, b = lo + L * (i + 1) / k; bar(a, -0.25, -hw + 0.1, b, -0.25, hw - 0.1, 0.04, null, mul(tone, 0.7)); for (let g = 0; g < 3; g++) { const u = lerp(a, b, (g + 0.5) / 3); K.pipe('twSteel', [[...P(u, hy(u) + 0.004, -hw + 0.12), 0.012], [...P(u, hy(u) + 0.004, hw - 0.12), 0.012]], 4, mul(tone, 0.6), {}); } } }
      else if (st === 'planks') { const k = Math.round(L / 0.27); for (const s of [-0.62, 0.62]) bar(lo, -0.2, s * hw, hi, -0.2, s * hw, 0.12, 'twWood', [0.6, 0.5, 0.42]); for (let i = 0; i < k; i++) { const u = lo + L * (i + 0.5) / k, e1 = hsh(i, c, 76), y = hy(u), sl = Math.atan((hy(Math.min(hi, u + 0.1)) - hy(Math.max(lo, u - 0.1))) / (Math.min(hi, u + 0.1) - Math.max(lo, u - 0.1))), q1 = P(u, y - 0.03, (e1 - 0.5) * 0.1); K.box('twWood', -hw - 0.06 * e1, -0.035, -0.122, hw + 0.05 * hsh(c, i, 77), 0.03, 0.122, { c: mul([0.92, 0.84, 0.72], 0.7 + 0.45 * e1), uv: 2, g: 0, st: 4 }, MM(q1[0], q1[1], q1[2], X ? 0 : -sl, X ? PI / 2 : (e1 - 0.5) * 0.04, X ? 0 : 0).multiply(X ? MM(0, 0, 0, sl, 0, 0) : MM(0, 0, 0, 0, 0, 0))); } }
      else if (st === 'board') { plate('twSteel', -hw, hw, -0.08, 0, [0.9, 0.9, 0.88], 2); for (let i = 0; i < 5; i++) { const v = lerp(-hw + 0.1, hw - 0.1, i / 4); plate('twSteel', v - 0.05, v + 0.05, -th, -0.08, [0.5, 0.42, 0.36], 2); } if (flat) { const G0 = K.g('twSign'), g = 12 + Math.floor(h * 97) % 4, u0 = (g % 4) / 4, v1 = 1 - (g >> 2) / 4, m = 0.06, y = hy(lo) + 0.012, a = lo + 0.25, b = hi - 0.25, l = K.light(...P((a + b) / 2, y, 0), 0, 1, 0), nn = 4; if (G0) for (let i = 0; i < nn; i++) { const s0 = lerp(a, b, i / nn), s1 = lerp(a, b, (i + 1) / nn), t0 = u0 + 0.25 * i / nn, t1 = u0 + 0.25 * (i + 1) / nn; quad(G0, X ? [P(s0, y, hw - m), P(s1, y, hw - m), P(s1, y, -hw + m), P(s0, y, -hw + m)] : [P(s0, y, -hw + m), P(s1, y, -hw + m), P(s1, y, hw - m), P(s0, y, hw - m)], [0, 1, 0], [[t0, v1 - 0.25], [t1, v1 - 0.25], [t1, v1], [t0, v1]], mul(l, 0.82)); } } }
      else { plate('twSteel', -hw, hw, -th, 0, tone, 2); for (let u = lo + 0.15; u < hi - 0.1; u += 0.3) for (const s of [-1, 1]) K.box('twSteel', ...(X ? [u, hy(u) - th + 0.15, c + (s > 0 ? hw : -hw - 0.05), u + 0.14, hy(u) - 0.12, c + (s > 0 ? hw + 0.05 : -hw)] : [c + (s > 0 ? hw : -hw - 0.05), hy(u) - th + 0.15, u, c + (s > 0 ? hw + 0.05 : -hw), hy(u) - 0.12, u + 0.14]), { c: mul(tone, 0.9), g: 0 }); }
      // (the heap under a slope where it comes down on ground)
      if (!flat && A) for (let i = 0; i < n; i++) { const a = lo + L * i / n, m = a + L / n / 2, g = A.h(...(X ? [m, c] : [c, m])), y = hy(m); if (g === null || g > y - 0.3) continue; for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const r = 0.18 + 0.22 * hsh(m, s + k, 78), yy = lerp(g, y - 0.35, k * 0.5); if (yy > y - 0.25) continue; const p = P(m, yy + r * 0.3, s * (hw - 0.18)); K.box(k ? 'twConc' : 'twSoil', -r, -r * 0.7, -r, r, r * 0.7, r, { c: mul([0.9, 0.86, 0.8], 0.7 + 0.4 * hsh(s, m, 79)), uv: 3, g: 0, st: 3 }, MM(p[0], p[1], p[2], 0.3 * s, m * 3, 0.2)); } }
      if (!flat && A) for (let i = 0; i < n; i++) { const a = lo + L * i / n, b = lo + L * (i + 1) / n, m = (a + b) / 2, g = A.h(...(X ? [m, c] : [c, m])), y = hy(m) - th; if (g !== null && g < y - 0.02) K.box('twSoil', ...(X ? [a, g - 0.05, c - hw + 0.22, b, y + 0.06, c + hw - 0.22] : [c - hw + 0.22, g - 0.05, a, c + hw - 0.22, y + 0.06, b]), { c: [0.62, 0.57, 0.52], uv: 4, g: 0 }); }
      for (const [s, t0, t1] of rails) { const k = Math.max(1, Math.round(L * (t1 - t0) / 1.5)), v = s > 0 ? hw - 0.05 : -hw + 0.05; for (let i = 0; i <= k; i++) { const u = lo + L * lerp(t0, t1, i / k); bar(u, -0.1, v, u, 1.04, v, 0.035, null, tone); if (i < k) { const u2 = lo + L * lerp(t0, t1, (i + 1) / k); bar(u, 1.02, v, u2, 1.02, v, 0.04, null, tone); bar(u, 0.55, v, u2, 0.55, v, 0.022, null, tone); bar(u, 0.1, v, u2, 0.55, v, 0.016, null, mul(tone, 0.8)); } } }
    });
    (w.twLinks = w.twLinks || []).push(q); { const e = 1.7, x = q.ax === 'x', u0 = Math.min(q.u0, q.u1) - e, u1 = Math.max(q.u0, q.u1) + e; (w.passes = w.passes || []).push(x ? { x0: u0, x1: u1, z0: q.c - q.hw, z1: q.c + q.hw } : { x0: q.c - q.hw, x1: q.c + q.hw, z0: u0, z1: u1 }); } /* (nothing is put on it or where it lands) */
  }
  // a painted line (or a patch) on level ground
  function line(K, x0, z0, x1, z1, y, c) { K.face('twLine', [x0, y + 0.006, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], [0, 1, 0], [x0 / 3, -z1 / 3, x1 / 3, -z0 / 3], c, { st: 3 }); }
  // light steel or wood from p to q, a by b
  const beam = (K, mk, p, q, a, b, c) => { const d = V(q[0] - p[0], q[1] - p[1], q[2] - p[2]), L = d.length(); d.normalize(); const m = new THREE.Matrix4().lookAt(V(0, 0, 0), d, Math.abs(d.y) > 0.98 ? V(1, 0, 0) : V(0, 1, 0)); m.setPosition((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2); K.box(mk, -a / 2, -b / 2, -L / 2, a / 2, b / 2, L / 2, { c, uv: 2, g: 0, st: 3 }, m); };
  const wire = (K, p, q, sag, r, c, n) => { const P = []; n = n || 10; for (let i = 0; i <= n; i++) { const t = i / n; P.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t) - sag * 4 * t * (1 - t), lerp(p[2], q[2], t), r]); } K.pipe('twBlack', P, 4, c || [1, 1, 1], {}); return P; };

  // ================================================================ what stands on it
  // A thing is put down facing one of four ways: at(w, x, y, z, r) gives its own axes (u across, v ahead; r quarter turns), boxes that stop
  // you (hit), and boxes, skins and tubes that are seen
  const WARM = [1, 0.66, 0.34], SKYL = [0.86, 0.90, 0.88];
  function at(w, x, y, z, r) {
    const K = kit(w), C = [1, 0, -1, 0][r & 3], S = [0, 1, 0, -1][r & 3], X = (u, v) => x + u * C + v * S, Z = (u, v) => z - u * S + v * C, m = MM(x, y, z, 0, (r & 3) * PI / 2, 0), P = (u, h, v) => [X(u, v), y + h, Z(u, v)], N = (u, h, v) => [u * C + v * S, h, -u * S + v * C];
    return { K, X, Z, P, N, m, y,
      hit: (u0, h0, v0, u1, h1, v1, surf) => stop(w, Math.min(X(u0, v0), X(u1, v1)), y + h0, Math.min(Z(u0, v0), Z(u1, v1)), Math.max(X(u0, v0), X(u1, v1)), y + h1, Math.max(Z(u0, v0), Z(u1, v1)), surf || 'wood'),
      box: (mk, u0, h0, v0, u1, h1, v1, c, o) => K.box(mk, u0, h0, v0, u1, h1, v1, Object.assign({ c, uv: 2, g: 0 }, o), m),
      rot: (mk, u, h, v, a, b, d, rx, ry, rz, c, o) => K.box(mk, -a, -b, -d, a, b, d, Object.assign({ c, uv: 2, g: 0 }, o), m.clone().multiply(MM(u, h, v, rx, ry, rz))),
      pipe: (mk, pts, n, c, o) => K.pipe(mk, pts.map((p) => [...P(p[0], p[1], p[2]), p[3]]), n, c, o || {}),
      skin: (mk, a, b, fn, o) => K.skin(mk, a, b, (i, j) => P(...fn(i, j)), o),
      sign: (g, u0, h0, u1, h1, v, k, back) => { const G0 = K.g('twSign'); if (!G0) return; const a = (g % 4) / 4, b = 1 - (g >> 2) / 4, n = N(0, 0, back ? -1 : 1), l = K.light(...P((u0 + u1) / 2, (h0 + h1) / 2, v), ...n); quad(G0, back ? [P(u1, h0, v), P(u0, h0, v), P(u0, h1, v), P(u1, h1, v)] : [P(u0, h0, v), P(u1, h0, v), P(u1, h1, v), P(u0, h1, v)], n, [[a + 0.002, b - 0.248], [a + 0.248, b - 0.248], [a + 0.248, b - 0.002], [a + 0.002, b - 0.002]], mul(l, k || 1)); } };
  }
  const lamp = (w, x, y, z, k, r, col) => { w.addLight(x, y, z, { flame: 0, emit: false, steady: true, intensity: k, range: r, color: col || '#ffb468', prio: 1.1 }); };
  // ---- a car: 4.3 m long along v, its nose at +v
  const PAINT = [[0.62, 0.10, 0.07], [0.12, 0.26, 0.42], [0.78, 0.74, 0.66], [0.72, 0.50, 0.10], [0.20, 0.34, 0.25], [0.30, 0.31, 0.33]];
  function car(w, x, z, y, r, seed, o) {
    const T = at(w, x, y, z, r), K = T.K, c = (o && o.c) || PAINT[seed % PAINT.length].map((v, i) => (v * 0.72 + [0.46, 0.43, 0.38][i] * 0.28) * 0.88), wag = hsh(seed, 3, 90) < 0.35, dk = mul(c, 0.55);
    T.hit(-0.88, 0, -2.1, 0.88, 0.94, 2.1, 'metal'); T.hit(-0.76, 0.94, wag ? -2.0 : -1.45, 0.76, 1.46, 0.75, 'metal');
    K.draw(() => {
      // [v, half width, belly, shoulder]: a shell drawn over ribs
      const R = [[-2.13, 0.62, 0.42, 0.74], [-2.08, 0.80, 0.34, 0.88], [-1.85, 0.86, 0.28, 0.94], [-1.2, 0.88, 0.26, 0.95], [-0.4, 0.88, 0.25, 0.94], [0.5, 0.88, 0.25, 0.93], [1.0, 0.875, 0.26, 0.90], [1.6, 0.85, 0.28, 0.83], [1.95, 0.81, 0.33, 0.77], [2.12, 0.66, 0.42, 0.68]], N = 16, sq = (a, p) => [Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), p), Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), p)];
      const shell = (mk, L, p, col) => { T.skin(mk, N, L.length + 1, (i, j) => { const q = L[cl(j - 1, 0, L.length - 1)], [a, b] = sq((i % N) / N * TAU + 0.2, p), k = j === 0 || j === L.length + 1 ? 0.02 : 1; return [a * q[1] * k, (q[2] + q[3]) / 2 + b * (q[3] - q[2]) / 2 * k, q[0]]; }, { wrap: true, uv: (i, j) => [i / N * 2.4, j * 0.25], c: col }); };
      shell('twPaint', R, 0.42, (i, j, px, py) => mul(c, 0.7 + 0.3 * ss(0.2, 0.6, py - y)));
      const b0 = wag ? -2.0 : -1.62; shell('twGlass', [[b0, 0.70, 0.86, 0.94], [b0 + (wag ? 0.12 : 0.5), 0.71, 0.86, 1.40], [-0.4, 0.72, 0.86, 1.44], [0.15, 0.71, 0.86, 1.41], [0.98, 0.70, 0.84, 0.90]], 0.5, [1, 1, 1]);
      shell('twPaint', [[b0 + (wag ? 0.1 : 0.48), 0.66, 1.37, 1.43], [b0 + 0.75, 0.69, 1.38, 1.47], [-0.3, 0.69, 1.40, 1.485], [0.12, 0.68, 1.38, 1.46], [0.26, 0.62, 1.34, 1.40]], 0.5, c);
      for (const s of [-1, 1]) { for (const v of wag ? [-1.95, -0.9, 0.0] : [-1.25, -0.25]) T.rot('twPaint', s * 0.705, 1.14, v, 0.018, 0.28, 0.045, 0, 0, s * 0.1, c); T.rot('twPaint', s * 0.70, 1.12, 0.56, 0.018, 0.36, 0.045, -0.98, 0, 0, c); T.box('twPaint', s * 0.9, 0.95, 0.42, s * 1.04, 1.07, 0.56, c);
        for (const v of [-1.32, 1.34]) { const g = gk('wheelG', () => { const q = new THREE.CylinderGeometry(0.33, 0.33, 0.22, 20); q.rotateZ(PI / 2); return q; }), h = gk('hubG', () => { const q = new THREE.CylinderGeometry(0.19, 0.17, 0.24, 12); q.rotateZ(PI / 2); return q; }), a = gk('archG', () => { const q = new THREE.CylinderGeometry(0.40, 0.40, 0.2, 20); q.rotateZ(PI / 2); return q; }); K.geo('twBlack', a, T.m.clone().multiply(MM(s * 0.785, 0.36, v)), [0.7, 0.7, 0.7]); K.geo('twBlack', g, T.m.clone().multiply(MM(s * 0.80, 0.33, v)), [3, 3, 3]); K.geo('twSteel', h, T.m.clone().multiply(MM(s * 0.80, 0.33, v)), [0.8, 0.8, 0.8]); }
        T.box('twGlow', s * 0.50 - 0.15, 0.56, 2.05, s * 0.50 + 0.15, 0.70, 2.10, o && o.on ? [2.6, 2.2, 1.5] : [0.7, 0.7, 0.66], { raw: true }); T.box('twGlow', s * 0.58 - 0.12, 0.64, -2.13, s * 0.58 + 0.12, 0.78, -2.08, [0.5, 0.05, 0.03], { raw: true }); }
      T.box('twSteel', -0.82, 0.34, 2.02, 0.82, 0.48, 2.17, [0.6, 0.6, 0.6]); T.box('twSteel', -0.82, 0.34, -2.18, 0.82, 0.48, -2.04, [0.6, 0.6, 0.6]); T.box('twBlack', -0.34, 0.52, 2.08, 0.34, 0.66, 2.12, [1, 1, 1]); T.box('twSteel', -0.2, 0.5, -2.16, 0.2, 0.62, -2.13, [0.8, 0.78, 0.7]); for (const s of [-1, 1]) for (const v of [-0.55, 0.45]) T.box('twBlack', s * 0.885 - 0.006, 0.34, v, s * 0.885 + 0.006, 0.9, v + 0.014, [1, 1, 1]); void dk;
    });
    if (o && o.on) { for (const s of [-1, 1]) K.halo(...T.P(s * 0.5, 0.63, 2.2), T.N(0, 0, 1), 0.5, [1, 0.9, 0.7], 0.45); const p = T.P(0, 0.9, 3.4); K.emit(...p, [1, 0.9, 0.7], 0.9, 3.5); lamp(w, ...p, 7, 9, '#ffe6c0'); }
  }
  // ---- a long box of steel (a container; on wheels a trailer, on bogies a goods waggon): L long along v
  function crateBox(w, x, z, y, r, L, kind, c, seed) {
    const T = at(w, x, y, z, r), K = T.K, h0 = kind === 'box' ? 0.02 : kind === 'rail' ? 0.95 : 1.05, H1 = h0 + 2.5, hw = 1.22, hl = L / 2, bo = L < 6 ? 1.05 : 1.5;
    T.hit(-hw, kind === 'box' ? 0 : 0.5, -hl, hw, H1, hl, 'metal'); if (kind !== 'box') for (const s of [-1, 1]) T.hit(-1.0, 0, s * (hl - bo) - 1.0, 1.0, 0.6, s * (hl - bo) + 1.0, 'metal');
    K.draw(() => {
      T.box('twSteel', -hw, h0, -hl, hw, H1, hl, c, { sk: '' }); const n = Math.round(L / 0.34);
      for (let i = 0; i < n; i++) { const v = -hl + 0.16 + (L - 0.32) * (i + 0.25) / n; for (const s of [-1, 1]) T.box('twSteel', s > 0 ? hw : -hw - 0.045, h0 + 0.16, v, s > 0 ? hw + 0.045 : -hw, H1 - 0.14, v + 0.17, mul(c, 0.96)); T.box('twSteel', -hw + 0.1, H1, v, hw - 0.1, H1 + 0.03, v + 0.17, mul(c, 0.9)); }
      for (const s of [-1, 1]) { for (const e1 of [-1, 1]) T.box('twSteel', s * hw - 0.07, h0, e1 * hl - 0.07, s * hw + 0.07, H1 + 0.03, e1 * hl + 0.07, mul(c, 0.7)); T.box('twSteel', s * hw - 0.06, H1 - 0.12, -hl, s * hw + 0.06, H1 + 0.035, hl, mul(c, 0.75)); T.box('twSteel', s * hw - 0.06, h0, -hl, s * hw + 0.06, h0 + 0.16, hl, mul(c, 0.7)); }
      for (const q of [-0.75, -0.3, 0.3, 0.75]) T.pipe('twSteel', [[q, h0 + 0.15, hl + 0.06, 0.025], [q, H1 - 0.15, hl + 0.06, 0.025]], 6, [0.6, 0.6, 0.6]); T.box('twBlack', -0.008, h0 + 0.1, hl, 0.008, H1 - 0.1, hl + 0.02, [1, 1, 1]);
      if (kind !== 'box') { T.box('twSteel', -0.5, h0 - 0.35, -hl + 0.3, 0.5, h0, hl - 0.3, [0.3, 0.3, 0.31]); const g = gk('wheel2', () => { const q = new THREE.CylinderGeometry(0.46, 0.46, 0.26, 20); q.rotateZ(PI / 2); return q; }); for (const s of [-1, 1]) for (const d of [-0.52, 0.52]) for (const e1 of [-1, 1]) K.geo(kind === 'rail' ? 'twSteel' : 'twBlack', g, T.m.clone().multiply(MM(e1 * 0.84, 0.46, s * (hl - bo) + d)), kind === 'rail' ? [0.5, 0.4, 0.34] : [2.6, 2.6, 2.6]); }
      if (kind === 'rail') { for (const s of [-1, 1]) { T.box('twSteel', s > 0 ? hw + 0.045 : -hw - 0.11, h0 + 0.1, -0.95, s > 0 ? hw + 0.11 : -hw - 0.045, H1 - 0.2, 0.95, mul(c, 0.8)); } }
    });
    const g = 10 + seed % 2; K.draw(() => { const S = at(w, x, y, z, r + 1), d = hw + 0.055; S.sign(g, -hl * 0.55, h0 + 1.05, -hl * 0.55 + 1.9, h0 + 2.0, d, 0.9); S.sign(g, hl * 0.55 - 1.9, h0 + 1.05, hl * 0.55, h0 + 2.0, -d, 0.9, true); });
  }
  // ---- a wall of a house: along ax at c from a to b, h high, out: the way its outer side looks. hs: its openings [u0, u1, y0, y1, door];
  // tear(u): where it is torn off, its height there (m over its foot)
  const TH = 0.14;
  function wall(w, ax, c, a, b, y, h, out, mk, col, hs, o) {
    o = o || {}; const K = kit(w), X = ax === 'x', tear = o.tear, cut = [a, b]; for (const q of hs || []) cut.push(q[0], q[1]); if (tear) for (let u = a + 0.5; u < b - 0.2; u += 0.5) cut.push(u);
    const us = [...new Set(cut.map((v) => Math.round(v * 1000) / 1000))].sort((p, q) => p - q), D = [], hOf = (u) => (tear ? Math.min(h, tear(u)) : h); let run = null;
    const put = (u0, u1, y0, y1) => { if (y1 - y0 < 0.05) return; D.push([u0, u1, y0, y1]); stop(w, X ? u0 : c - TH, y + y0 - (y0 === 0 ? 0.3 : 0), X ? c - TH : u0, X ? u1 : c + TH, y + y1, X ? c + TH : u1, mk === 'twBrick' ? 'stone' : 'wood'); };
    for (let i = 0; i + 1 < us.length; i++) { const u0 = us[i], u1 = us[i + 1], m = (u0 + u1) / 2, q = (hs || []).find((v) => v[0] < m && v[1] > m), t = Math.round(hOf(m) * 4) / 4; if (q) { if (run) { put(...run); run = null; } put(u0, u1, 0, Math.min(t, q[2])); put(u0, u1, q[3], t); continue; } if (run && Math.abs(run[3] - t) < 0.01) run[1] = u1; else { if (run) put(...run); run = [u0, u1, 0, t]; } } if (run) put(...run);
    K.draw(() => {
      const inn = o.inn || [0.74, 0.70, 0.60], im = o.im || 'twPaper'; for (const [u0, u1, y0, y1] of D) { const e0 = u0 === a ? 1 : 0, e1 = u1 === b ? 1 : 0, lo = y0 === 0 ? -0.25 : 0; for (const s of [-1, 1]) { const q = s > 0 ? [c, c + TH] : [c - TH, c], ou = s === out, sk = X ? (s > 0 ? 'n' : 's') : (s > 0 ? 'w' : 'e'), x0 = ou && e0 ? u0 - 0.0 : u0, x1 = u1; K.box(ou ? mk : im, X ? x0 : q[0], y + y0 + lo, X ? q[0] : x0, X ? x1 : q[1], y + y1, X ? q[1] : x1, { c: ou ? col : inn, uv: ou ? (mk === 'twSide' ? 1.6 : 2) : 2, g: ou && y0 === 0 ? 0.25 : 0, sk }); } void e1; }
      // (trim round what is open; studs and lath standing out of what is torn)
      const t = o.trim || [0.86, 0.84, 0.78], W1 = TH + 0.035, B = (u0, y0, u1, y1, d) => K.box('twWood', X ? u0 : c - (d || W1), y + y0, X ? c - (d || W1) : u0, X ? u1 : c + (d || W1), y + y1, X ? c + (d || W1) : u1, { c: t, g: 0 });
      for (const q of hs || []) { const top = Math.min(hOf((q[0] + q[1]) / 2), 99); if (top < q[3] + 0.05) continue; B(q[0] - 0.09, q[2], q[0] + 0.02, q[3] + 0.09); B(q[1] - 0.02, q[2], q[1] + 0.09, q[3] + 0.09); B(q[0] - 0.12, q[3] - 0.01, q[1] + 0.12, q[3] + 0.12, W1 + 0.02); if (!q[4]) { B(q[0] - 0.13, q[2] - 0.07, q[1] + 0.13, q[2] + 0.02, W1 + 0.05); const m = (q[0] + q[1]) / 2; B(m - 0.018, q[2], m + 0.018, q[3], 0.02); B(q[0], (q[2] + q[3]) / 2 - 0.018, q[1], (q[2] + q[3]) / 2 + 0.018, 0.02); if (o.curt && hsh(q[0], c, 92) < 0.7) curtain(w, ax, c - out * (TH + 0.06), q[0], q[1], y + q[2] - 0.1, y + q[3] + 0.06, out, o.curt); } }
      if (tear) for (let u = a + 0.25; u < b; u += 0.5) { const t1 = hOf(u); if (t1 > h - 0.05 || t1 < 0.3) continue; const k = 0.15 + 0.5 * hsh(u, c, 91); K.box('twWood', X ? u - 0.03 : c - 0.06, y + t1 - 0.05, X ? c - 0.06 : u - 0.03, X ? u + 0.03 : c + 0.06, y + Math.min(h, t1 + k), X ? c + 0.06 : u + 0.03, { c: [0.72, 0.6, 0.46], g: 0 }); }
    });
  }
  // a curtain blown out through its window
  function curtain(w, ax, c, u0, u1, y0, y1, out, col) { const K = kit(w), X = ax === 'x'; const G0 = K.g('twFlag'); if (!G0) return; for (const s of [0, 1]) { const nu = 5, nv = 6, b = G0.p.length / 3, W1 = (u1 - u0) * 0.42; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const t = j / nv, u = s ? u1 - W1 * i / nu : u0 + W1 * i / nu, d = out * (0.05 + 0.55 * t * t) + 0.05 * Math.sin(i * 2.2), yy = lerp(y1, y0 + 0.3 * t, t), l = K.light(X ? u : c, yy, X ? c : u); G0.p.push(X ? u : c + d, yy, X ? c + d : u); G0.n.push(X ? 0 : out, 0.05, X ? out : 0); G0.u.push(t * 0.5, i * 0.12); G0.c.push(col[0] * l[0], col[1] * l[1], col[2] * l[2]); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = b + j * (nu + 1) + i; G0.i.push(p, p + 1, p + nu + 2, p, p + nu + 2, p + nu + 1); } } }
  // a roof with a ridge along ax over x0..x1, z0..z1, its eaves at y, 0.5 m up for each across; what stops you lies within 13 cm of it.
  // torn: how far its one end (te: 1 the far one, -1 the near) is stripped to the rafters
  function gable(w, ax, x0, z0, x1, z1, y, col, seed, te, torn, ends) {
    const K = kit(w), X = ax === 'x', E = 0.42, a = X ? x0 : z0, b = X ? x1 : z1, c0 = (X ? z0 : x0) - E, c1 = (X ? z1 : x1) + E, cm = (c0 + c1) / 2, hw = (c1 - c0) / 2, rise = 0.5, top = hw * rise, ra = te < 0 ? a + torn : a - 0.35, rb = te > 0 ? b - torn : b + 0.35, n = Math.round(hw / 0.5);
    const bx = (u0, v0, u1, v1, h0, h1) => stop(w, X ? u0 : v0, h0, X ? v0 : u0, X ? u1 : v1, h1, X ? v1 : u1, 'wood');
    for (let i = 0; i < n; i++) { const d0 = hw * i / n, d1 = hw * (i + 1) / n, h = y - E * rise + (d0 + d1) / 2 * rise; bx(ra, c0 + d0, rb, c0 + d1, h - 0.24, h + 0.08); bx(ra, c1 - d1, rb, c1 - d0, h - 0.24, h + 0.08); }
    for (const [u, on] of [[a, ends[0]], [b, ends[1]]]) if (on) for (let i = 0; i < n; i++) { const d0 = Math.max(E, hw * i / n), d1 = hw * (i + 1) / n, h = y - E * rise + d0 * rise; if (d1 <= E || h <= y + 0.05) continue; bx(u - TH, c0 + d0, u + TH, c1 - d0, y + (d0 - E) * rise - 0.3, h); }
    K.draw(() => {
      const P = (u, v, h) => (X ? [u, h, v] : [v, h, u]), yb = y - E * rise, L = Math.hypot(hw, top), nu = Math.max(2, Math.round((rb - ra) / 1)), rag = (i, s) => (te > 0 && i === nu ? -1 : te < 0 && i === 0 ? 1 : 0) * 0.5 * hsh(i, s, 93);
      for (const s of [-1, 1]) { const nv = 6, f = (d) => (i, j) => { const u = lerp(ra, rb, i / nu) + rag(j, seed + s), t = j / nv; return P(u, s < 0 ? lerp(c0, cm, t) : lerp(c1, cm, t), yb + top * t + d); }, up = (X ? s < 0 : s > 0); K.skin('twRoof', nu, nv, f(0.09), { flip: up, uv: (i, j) => [lerp(ra, rb, i / nu) / 2, L * j / nv / 2], c: col }); K.skin('twWood', nu, nv, f(-0.06), { flip: !up, uv: (i, j) => [L * j / nv / 2, lerp(ra, rb, i / nu) / 2], c: [0.6, 0.5, 0.4] });
        K.box('twWood', ...(X ? [ra, yb - 0.1, s < 0 ? c0 - 0.03 : c1 - 0.02, rb, yb + 0.1, s < 0 ? c0 + 0.02 : c1 + 0.03] : [s < 0 ? c0 - 0.03 : c1 - 0.02, yb - 0.1, ra, s < 0 ? c0 + 0.02 : c1 + 0.03, yb + 0.1, rb]), { c: [0.8, 0.78, 0.72], g: 0 });
        for (let u = a + 0.2; u < b; u += 0.8) { if (u > ra && u < rb && !(te > 0 ? u > rb - 0.9 : u < ra + 0.9)) continue; const k = 0.45 + 0.55 * hsh(u, s, 94); if (hsh(u, seed, 95) < 0.3) continue; beam(K, 'twWood', P(u, s < 0 ? c0 + 0.2 : c1 - 0.2, yb + 0.02), P(u, s < 0 ? lerp(c0, cm, k) : lerp(c1, cm, k), yb + top * k - 0.05), 0.07, 0.16, [0.7, 0.58, 0.44]); } }
      K.box('twRoof', ...(X ? [ra, yb + top + 0.02, cm - 0.14, rb - 0.2, yb + top + 0.13, cm + 0.14] : [cm - 0.14, yb + top + 0.02, ra, cm + 0.14, yb + top + 0.13, rb - 0.2]), { c: mul(col, 0.8), g: 0 });
      for (const [u, on, s] of [[a, ends[0], -1], [b, ends[1], 1]]) if (on) for (const q of [-1, 1]) { const mk = q === s ? on.mk : 'twPaper', G0 = K.g(mk), col1 = q === s ? on.c : [0.74, 0.7, 0.6]; if (!G0) return; const vs = [P(u + q * TH, c0 + E, y), P(u + q * TH, c1 - E, y), P(u + q * TH, cm, y + top - E * rise)], nn = X ? [q, 0, 0] : [0, 0, q], o = G0.p.length / 3; for (const v of vs) { const l = K.light(v[0] + nn[0] * 0.3, v[1], v[2] + nn[2] * 0.3, ...nn); G0.p.push(...v); G0.n.push(...nn); G0.u.push((X ? v[2] : v[0]) / 1.6, v[1] / 1.6); G0.c.push(col1[0] * l[0], col1[1] * l[1], col1[2] * l[2]); } const fl = X ? q < 0 : q > 0; if (fl) G0.i.push(o, o + 1, o + 2); else G0.i.push(o, o + 2, o + 1); }
    });
  }
  // ---- what a house has in it
  const furn = {
    sofa(w, x, z, y, r, c) { const T = at(w, x, y, z, r); T.hit(-1.0, 0, -0.42, 1.0, 0.46, 0.45, 'cloth'); T.hit(-1.0, 0.46, -0.42, 1.0, 0.92, -0.18, 'cloth'); T.K.draw(() => { T.box('twCloth', -0.98, 0.1, -0.42, 0.98, 0.34, 0.44, mul(c, 0.85), { uv: 1 }); T.box('twCloth', -0.98, 0.34, -0.42, 0.98, 0.92, -0.18, c, { uv: 1 }); for (const s of [-1, 1]) { T.box('twCloth', s * 0.9 - 0.11, 0.1, -0.42, s * 0.9 + 0.11, 0.64, 0.46, mul(c, 0.95), { uv: 1 }); T.box('twCloth', s * 0.39 - 0.38, 0.34, -0.18, s * 0.39 + 0.38, 0.48, 0.43, mul(c, 1.08), { uv: 1 }); T.box('twWood', s * 0.85 - 0.04, 0, 0.3, s * 0.85 + 0.04, 0.1, 0.38, [0.4, 0.3, 0.2]); } }); },
    table(w, x, z, y, r) { const T = at(w, x, y, z, r), c = [0.78, 0.58, 0.40]; { const o = T.hit(-0.8, 0.0, -0.5, 0.8, 0.78, 0.5); w.openWork(o, [[o.x0, y + 0.6, o.z0, o.x1, y + 0.78, o.z1]]); } T.K.draw(() => { T.box('twWood', -0.8, 0.72, -0.5, 0.8, 0.78, 0.5, c); T.box('twWood', -0.72, 0.60, -0.42, 0.72, 0.72, 0.42, mul(c, 0.7)); for (const a of [-1, 1]) for (const b of [-1, 1]) T.box('twWood', a * 0.72 - 0.04, 0, b * 0.42 - 0.04, a * 0.72 + 0.04, 0.72, b * 0.42 + 0.04, mul(c, 0.8)); T.box('twCloth', -0.3, 0.782, -0.51, 0.3, 0.79, 0.51, [0.7, 0.2, 0.16], { uv: 1 });
      for (const [a, b] of [[-0.45, 0.72], [0.4, -0.74]]) { const s = Math.sign(b); T.box('twWood', a - 0.2, 0.43, b - 0.2, a + 0.2, 0.47, b + 0.2, mul(c, 0.9)); for (const p of [-0.17, 0.17]) for (const q of [-0.17, 0.17]) T.box('twWood', a + p - 0.02, 0, b + q - 0.02, a + p + 0.02, q * s > 0 ? 0.95 : 0.43, b + q + 0.02, mul(c, 0.75)); T.box('twWood', a - 0.18, 0.7, b + s * 0.155, a + 0.18, 0.92, b + s * 0.185, mul(c, 0.9)); } }); },
    fridge(w, x, z, y, r, c) { const T = at(w, x, y, z, r); T.hit(-0.38, 0, -0.35, 0.38, 1.8, 0.36, 'metal'); T.K.draw(() => { T.box('twPaint', -0.38, 0.05, -0.35, 0.38, 1.8, 0.30, c); T.box('twPaint', -0.375, 0.08, 0.305, 0.375, 1.18, 0.36, c); T.box('twPaint', -0.375, 1.2, 0.305, 0.375, 1.79, 0.36, c); T.box('twSteel', -0.32, 0.8, 0.36, -0.28, 1.15, 0.40, [1, 1, 1]); T.box('twSteel', -0.32, 1.23, 0.36, -0.28, 1.5, 0.40, [1, 1, 1]); }); },
    counter(w, x, z, y, r, L) { const T = at(w, x, y, z, r), h = L / 2; T.hit(-h, 0, -0.3, h, 0.92, 0.32); T.K.draw(() => { const n = Math.round(L / 0.6), c = [0.62, 0.74, 0.70]; T.box('twWood', -h, 0.1, -0.3, h, 0.87, 0.27, mul(c, 0.8)); T.box('twConc', -h - 0.02, 0.87, -0.31, h + 0.02, 0.92, 0.33, [1.1, 1.08, 1.0]); T.box('twBlack', -h, 0, -0.3, h, 0.1, 0.2, [1, 1, 1]); for (let i = 0; i < n; i++) { const a = -h + L * i / n; T.box('twWood', a + 0.02, 0.13, 0.27, a + L / n - 0.02, 0.84, 0.295, c); T.box('twSteel', a + L / n - 0.1, 0.6, 0.295, a + L / n - 0.08, 0.75, 0.32, [1, 1, 1]); } T.box('twSteel', -0.3, 0.915, -0.2, 0.3, 0.925, 0.2, [0.7, 0.7, 0.7]); T.pipe('twSteel', [[0, 0.92, -0.22, 0.018], [0, 1.2, -0.22, 0.018], [0, 1.22, -0.05, 0.016]], 6, [1, 1, 1]); }); },
    bed(w, x, z, y, r, c) { const T = at(w, x, y, z, r); T.hit(-0.8, 0, -1.05, 0.8, 0.56, 1.0, 'cloth'); T.hit(-0.84, 0.0, -1.12, 0.84, 1.1, -1.04); T.K.draw(() => { T.box('twWood', -0.84, 0, -1.12, 0.84, 1.1, -1.04, [0.56, 0.4, 0.28]); T.box('twWood', -0.8, 0.14, -1.04, 0.8, 0.3, 1.0, [0.5, 0.36, 0.25]); T.box('twCloth', -0.77, 0.3, -1.03, 0.77, 0.5, 0.97, [0.9, 0.88, 0.8], { uv: 1 }); T.box('twCloth', -0.80, 0.34, -0.4, 0.80, 0.56, 1.0, c, { uv: 1 }); for (const s of [-1, 1]) T.box('twCloth', s * 0.38 - 0.3, 0.5, -0.98, s * 0.38 + 0.3, 0.63, -0.6, [0.95, 0.93, 0.86], { uv: 1 }); }); },
    shelf(w, x, z, y, r) { const T = at(w, x, y, z, r), c = [0.52, 0.38, 0.27]; T.hit(-0.7, 0, -0.18, 0.7, 2.0, 0.18); T.K.draw(() => { T.box('twWood', -0.7, 0, -0.18, 0.7, 2.0, -0.14, mul(c, 0.7)); for (const s of [-1, 1]) T.box('twWood', s * 0.68 - 0.02, 0, -0.18, s * 0.68 + 0.02, 2.0, 0.18, c); for (let j = 0; j < 6; j++) { const h = 0.05 + j * 0.385; T.box('twWood', -0.68, h, -0.16, 0.68, h + 0.03, 0.17, c); if (j < 5) for (let u = -0.64, i = 0; u < 0.56; i++) { const q = hsh(i, j, x + z), t = 0.03 + 0.05 * q; if (hsh(j, i, x) < 0.2) { u += 0.14; continue; } T.box('twCloth', u, h + 0.03, -0.12, u + t, h + 0.03 + 0.2 + 0.1 * hsh(i, x, j), 0.08, mul([[0.5, 0.16, 0.12], [0.16, 0.26, 0.4], [0.5, 0.44, 0.3], [0.2, 0.32, 0.22]][Math.floor(q * 4)], 1.1), { uv: 1 }); u += t + 0.006; } } }); },
    lampUp(w, x, z, y) { const T = at(w, x, y, z, 0), K = T.K; w.openWork(T.hit(-0.14, 0, -0.14, 0.14, 1.6, 0.14, 'metal')); K.emit(x, y + 2.3, z, SKYL, 1.1, 4.5); lamp(w, x, y + 2.3, z, 8, 10, '#dce4e0'); K.draw(() => { T.pipe('twSteel', [[0, 0, 0, 0.16], [0, 0.04, 0, 0.15], [0, 0.05, 0, 0.018], [0, 1.45, 0, 0.018]], 10, [0.5, 0.45, 0.36]); K.skin('twCloth', 14, 1, (i, j) => { const a = (i % 14) / 14 * TAU, r = j ? 0.13 : 0.22; return [x + Math.cos(a) * r, y + 1.38 + j * 0.3, z + Math.sin(a) * r]; }, { wrap: true, uv: (i, j) => [i / 14, j * 0.3], c: [0.62, 0.52, 0.38] }); }); },
    rug(w, x0, z0, x1, z1, y, c) { const K = kit(w); K.draw(() => { K.box('twCloth', x0, y - 0.02, z0, x1, y + 0.022, z1, { c, uv: 1, g: 0, sk: 'b' }); K.box('twCloth', x0 + 0.18, y, z0 + 0.18, x1 - 0.18, y + 0.026, z1 - 0.18, { c: mul(c, 1.5), uv: 1, g: 0, sk: 'bnsew' }); K.box('twCloth', x0 + 0.3, y, z0 + 0.3, x1 - 0.3, y + 0.03, z1 - 0.3, { c, uv: 1, g: 0, sk: 'bnsew' }); }); },
  };
  // ---- a house: its middle x, z, its floor at y, hw by hd half its sides; the wall toward `te` (1 east, -1 west) is torn open with a part
  // of the roof. Doors north and south. two: a second floor, reached by its stair, open to the sky (the stair goes up along the north wall:
  // no door in that one, nor a window by it)
  const SIDE = [[0.95, 0.90, 0.76], [0.64, 0.76, 0.82], [0.90, 0.72, 0.52], [0.72, 0.80, 0.66], [0.92, 0.92, 0.90]], BRICK = [[0.72, 0.36, 0.26], [0.60, 0.42, 0.33]];
  function house(w, x, z, y, hw, hd, te, seed, two, barn) {
    const K = kit(w), x0 = x - hw, x1 = x + hw, z0 = z - hd, z1 = z + hd, H1 = barn ? 3.4 : 3.0, br = !barn && hsh(seed, 1, 96) < 0.35, mk = br ? 'twBrick' : 'twSide', col = barn ? [0.66, 0.15, 0.10] : br ? BRICK[seed % 2] : SIDE[seed % 5], roofC = barn ? [0.62, 0.62, 0.64] : [[0.44, 0.38, 0.36], [0.36, 0.40, 0.44], [0.50, 0.34, 0.28]][seed % 3], dr = barn ? 1.7 : 1.15, dh = barn ? 3.0 : 2.45, cur = [[0.85, 0.8, 0.66], [0.62, 0.22, 0.18], [0.5, 0.62, 0.66]][seed % 3], o = { curt: barn ? null : cur, im: barn ? 'twWood' : 'twPaper', inn: barn ? [0.56, 0.45, 0.34] : [[0.86, 0.80, 0.62], [0.66, 0.76, 0.70], [0.82, 0.68, 0.60]][(seed >> 1) % 3] }, win = (u, k) => [u - (k || 0.65), u + (k || 0.65), 0.95, 2.15], ow = te > 0 ? x1 : x0, sw = te > 0 ? x0 : x1, dx = x - te * hw * 0.18;
    const tear = (u) => { const t = (te > 0 ? u - (x1 - 2.6) : x0 + 2.6 - u); return t < 0 ? 9 : Math.max(0.5, H1 - 0.3 - t * 1.05 - 0.5 * hsh(Math.floor(u * 2), seed, 97)); }, tear2 = (u) => cl(1.15 + 0.75 * nz2(u * 0.33 + seed, seed * 0.7) + 0.3 * nz2(u * 1.1, seed), 0.75, 2.4);
    const wl = (c, out) => { const st = two && out < 0, hs = st ? [] : [[dx - dr, dx + dr, 0, dh, 1]]; if (!barn) for (const u of st ? [x + hw * 0.5 * te] : [x - hw * 0.62 * te - te * 0.3, x + hw * 0.5 * te]) if (Math.abs(u - dx) > dr + 0.95) hs.push(win(u)); wall(w, 'x', c, x0, x1, y, H1, out, mk, col, hs, Object.assign({ tear: two ? null : tear }, o)); };
    wl(z0, -1); wl(z1, 1); wall(w, 'z', sw, z0, z1, y, H1, -te, mk, col, barn ? [] : [win(z - hd * 0.42), win(z + hd * 0.42)], o);
    if (two) wall(w, 'z', ow, z0, z1, y, H1, te, mk, col, [win(z - hd * 0.45, 0.75), [z + 0.2, z + 2.2, 0, dh, 1]], o); else wall(w, 'z', ow, z0, z1, y, H1, te, mk, col, [], Object.assign({ tear: (u) => 0.5 + 0.6 * hsh(Math.floor(u), seed, 100) * (Math.abs(u - z) > hd - 1.2 ? 1.5 : Math.abs(u - z) < 1.7 ? 0 : 0.7) - (Math.abs(u - z) < 1.7 ? 0.5 : 0) }, o));
    K.draw(() => { K.box(barn ? 'twSoil' : 'twWood', x0 + TH, y - 0.06, z0 + TH, x1 - TH, y + 0.016, z1 - TH, { c: barn ? [1.1, 0.95, 0.7] : [0.86, 0.68, 0.50], uv: 2, g: 0, sk: 'bnsew' }); for (const [c, out] of two ? [[z1, 1]] : [[z0, -1], [z1, 1]]) K.box('twConc', dx - dr - 0.2, y - 0.1, out < 0 ? c - 0.75 : c + TH, dx + dr + 0.2, y + 0.05, out < 0 ? c - TH : c + 0.75, { c: [0.9, 0.9, 0.88], g: 0 }); for (const e of [x0, x1]) for (const f of [z0, z1]) if (e === sw || two) K.box('twWood', e - 0.2, y - 0.2, f - 0.2, e + 0.2, y + H1, f + 0.2, { c: [0.88, 0.86, 0.8], g: 0.2 }); });
    K.shade(x - te * 1, z, Math.max(hw, hd) + 0.6, two ? 0.62 : 0.72, y + H1 - 0.1); const gy = y + H1;
    if (!two) gable(w, 'x', x0, z0, x1, z1, gy, roofC, seed, te, hw * 0.72, te > 0 ? [{ mk, c: col }, null] : [null, { mk, c: col }]);
    else {
      // the floor over it, a stair along the north wall up through it; round it walls torn off at a breast's height
      // (no floor over any of it: a tall foe's head met its edge half way down, and it stood there)
      const n = 13, rs = 0.25, sl = 0.42, sz0 = z0 + TH, sz1 = z0 + 1.75, s0 = te > 0 ? x0 + 1.5 : x1 - 1.5, fx = (t) => s0 + te * t, y2 = y + n * rs, hole = te > 0 ? [x0 + TH, fx(n * sl)] : [fx(n * sl), x1 - TH], fl = (a, b, c, d) => both(w, 'twWood', a, y2 - 0.25, b, c, y2, d, { c: [0.84, 0.68, 0.5], g: 0 });
      fl(x0 + TH, sz1, x1 - TH, z1 - TH); if (te > 0) fl(hole[1], sz0, x1 - TH, sz1); else fl(x0 + TH, sz0, hole[0], sz1);
      for (let i = 0; i < n; i++) { const a = fx(i * sl), b = fx((i + 1) * sl), q = [Math.min(a, b), Math.max(a, b)]; stop(w, q[0], y + Math.max(0, i * rs - 0.5), sz0, q[1], y + (i + 1) * rs, sz1 - 0.06, 'wood'); K.draw(() => { K.box('twWood', q[0] - 0.02, y + (i + 1) * rs - 0.05, sz0, q[1] + 0.02, y + (i + 1) * rs, sz1 - 0.05, { c: [0.72, 0.52, 0.36], g: 0 }); K.box('twPaint', q[0], y + Math.max(0, i * rs - 0.5), sz0, q[1], y + (i + 1) * rs - 0.05, sz1 - 0.08, { c: [0.82, 0.8, 0.74], g: 0 }); }); }
      const rl = stop(w, hole[0], y2 - 0.1, sz1 - 0.04, hole[1] - (te > 0 ? 1 : 0) * 0.0, y2 + 1.0, sz1 + 0.04, 'wood'); rl.ghost = true; K.draw(() => { K.box('twWood', hole[0], y2 + 0.94, sz1 - 0.04, hole[1], y2 + 1.01, sz1 + 0.04, { c: [0.66, 0.46, 0.32], g: 0 }); for (let u = hole[0] + 0.05; u < hole[1]; u += 0.2) K.box('twWood', u - 0.018, y2, sz1 - 0.018, u + 0.018, y2 + 0.94, sz1 + 0.018, { c: [0.85, 0.82, 0.76], g: 0 }); });
      const o2 = Object.assign({}, o, { curt: null }); wall(w, 'x', z0, x0, x1, y2, 2.6, -1, mk, col, [], Object.assign({ tear: tear2 }, o2)); wall(w, 'x', z1, x0, x1, y2, 2.6, 1, mk, col, [], Object.assign({ tear: (u) => tear2(u + 7) }, o2)); wall(w, 'z', sw, z0, z1, y2, 2.6, -te, mk, col, [win(z)], o2); wall(w, 'z', ow, z0, z1, y2, 2.6, te, mk, col, [], Object.assign({ tear: (u) => tear2(u + 3) * 0.9 }, o2));
      furn.bed(w, x - te * (hw - 1.4), z1 - 1.5, y2, 2, mul(cur, 0.9)); furn.shelf(w, x + te * (hw - 1.5), z1 - 0.45, y2, 2);
    }
    if (barn) { for (const [a, b] of [[-te * (hw - 1.1), -hd + 1.2], [-te * (hw - 1.1), -hd + 2.8], [-te * (hw - 1.1), hd - 1.2]]) bale(w, x + a, z + b, y, 0); K.emit(x - te * 2, y + 2.8, z, SKYL, 1.1, 5); lamp(w, x - te * 1.5, y + 2.9, z, 7, 11, '#dce4e0'); return; }
    const L = [x - te * (hw - 0.55), x + te * (hw - 1.6)]; furn.counter(w, L[0], z + hd * 0.02, y, te > 0 ? 1 : 3, 2.4); furn.fridge(w, L[0] + te * 0.02, z + 1.72, y, te > 0 ? 1 : 3, [0.86, 0.88, 0.82]); furn.sofa(w, x + te * hw * 0.42, z1 - 0.75, y, 2, [[0.42, 0.20, 0.16], [0.24, 0.34, 0.36], [0.46, 0.38, 0.22]][seed % 3]); if (!two) furn.table(w, x + te * hw * 0.38, z - hd * 0.42, y, 0); furn.rug(w, x + te * hw * 0.42 - 1.3, z1 - 3.3, x + te * hw * 0.42 + 1.3, z1 - 1.5, y + 0.02, [0.5, 0.17, 0.13]); furn.lampUp(w, x - te * (hw - 0.6), z1 - 0.6, y); if (!two) furn.shelf(w, x - te * hw * 0.45 - te * 1.2, z0 + 0.36, y, 0);
  }
  // ---- out of doors
  function bale(w, x, z, y, r) { const T = at(w, x, y, z, r); T.hit(-0.66, 0, -0.68, 0.66, 1.36, 0.68, 'cloth'); T.K.draw(() => { const N = 20; T.skin('twBeam', N, 5, (i, j) => { const a = (i % N) / N * TAU, q = [0.02, 0.62, 0.72, 0.72, 0.62, 0.02][j], u = [-0.66, -0.66, -0.58, 0.58, 0.66, 0.66][j]; return [u, 0.70 + Math.sin(a) * q * (1 + 0.02 * Math.sin(a * 7)), Math.cos(a) * q]; }, { wrap: true, uv: (i, j) => [j * 0.3, i / N * 3], c: [1.25, 0.98, 0.50] }); for (const u of [-0.3, 0, 0.3]) T.pipe('twBlack', Array.from({ length: 17 }, (_, i) => [u, 0.70 + Math.sin(i / 16 * TAU) * 0.725, Math.cos(i / 16 * TAU) * 0.725, 0.008]), 4, [4, 3.4, 2.6]); }); }
  function barrier(w, x, z, y, r, L) { const T = at(w, x, y, z, r), h = L / 2; T.hit(-h, 0, -0.27, h, 0.95, 0.27, 'stone'); T.K.draw(() => { const c = [0.95, 0.94, 0.9], pr = [[0.30, 0], [0.30, 0.16], [0.15, 0.44], [0.11, 0.95]], n = Math.max(2, Math.round(L / 1.2)); for (const s of [-1, 1]) T.skin('twConc', n, 3, (i, j) => [lerp(-h, h, i / n), pr[j][1], s * pr[j][0]], { flip: s < 0, uv: (i, j) => [(x + z + L * i / n) / 3, pr[j][1] / 3 + 0.2], c: (i, j) => mul(c, 0.7 + 0.1 * j) }); T.box('twConc', -h, 0.94, -0.11, h, 0.955, 0.11, c); for (const s of [-1, 1]) { const G0 = T.K.g('twConc'), b = G0 && G0.p.length / 3; if (!G0) return; const v = [...pr.map((p) => [s * h, p[1], -p[0]]), ...pr.map((p) => [s * h, p[1], p[0]])], nn = T.N(s, 0, 0); for (const p of v) { const q = T.P(...p), l = T.K.light(...q, ...nn); G0.p.push(...q); G0.n.push(...nn); G0.u.push(p[2] / 3, p[1] / 3); G0.c.push(0.85 * l[0], 0.84 * l[1], 0.8 * l[2]); } for (let j = 0; j < 3; j++) { const a = b + j, e = b + j + 4; if (s > 0) G0.i.push(a, a + 1, e + 1, a, e + 1, e); else G0.i.push(a, e + 1, a + 1, a, e, e + 1); } } for (const u of [-h * 0.55, h * 0.55]) T.box('twGlow', u - 0.06, 0.66, 0.135, u + 0.06, 0.74, 0.15, [1.5, 0.75, 0.15], { raw: true }); }); }
  // boards between posts, 1.1 m high, from a to b along ax
  function fence(w, ax, c, a, b, y, white) { const K = kit(w), X = ax === 'x', n = Math.max(1, Math.round((b - a) / 1.9)), col = white ? [1.0, 0.98, 0.92] : [0.72, 0.60, 0.46]; stop(w, X ? a : c - 0.06, y, X ? c - 0.06 : a, X ? b : c + 0.06, y + 1.05, X ? c + 0.06 : b, 'wood'); K.draw(() => { const B = (u0, y0, u1, y1, d) => K.box('twWood', X ? u0 : c - d, y + y0, X ? c - d : u0, X ? u1 : c + d, y + y1, X ? c + d : u1, { c: mul(col, 0.85 + 0.25 * hsh(u0, c, 101)), uv: 2, g: 0.2, gy: y }); for (let i = 0; i <= n; i++) { const u = lerp(a, b, i / n); B(u - 0.05, -0.1, u + 0.05, 1.18, 0.05); } for (const h of [0.28, 0.82]) B(a, h, b, h + 0.09, 0.035); const m = Math.round((b - a) / 0.15); for (let i = 0; i < m; i++) { const u = a + (b - a) * (i + 0.5) / m; if (hsh(u, c, 102) < 0.05) continue; B(u - 0.062, 0.05, u + 0.062, 1.0 + 0.06 * hsh(u, 2, 103), 0.05); } }); }
  // a pole for the wires, a bar across its head; to: where its wires go (or they hang)
  function wirePole(w, x, z, y, r, h, to) { const T = at(w, x, y, z, r), K = T.K; h = h || 8.5; T.hit(-0.17, -0.5, -0.17, 0.17, h, 0.17); K.draw(() => { T.pipe('twWood', [[0, -0.5, 0, 0.18], [0, h * 0.5, 0, 0.15], [0, h, 0, 0.12]], 9, [0.56, 0.46, 0.38]); for (const q of [h - 0.5, h - 1.3]) { T.box('twWood', -1.15, q - 0.06, 0.1, 1.15, q + 0.06, 0.22, [0.56, 0.46, 0.38]); for (const u of [-1.05, -0.6, 0.6, 1.05]) { T.pipe('twConc', [[u, q + 0.06, 0.16, 0.05], [u, q + 0.16, 0.16, 0.06], [u, q + 0.24, 0.16, 0.03]], 7, [0.9, 1.1, 1.1]); const p = T.P(u, q + 0.2, 0.16); if (to) { const e = to(u, q); wire(K, p, e, 0.55 + 0.2 * hsh(u, q, 104), 0.018, [2, 2, 2]); } else { const d = T.P(u * 1.25, q - 2.4 - 1.5 * hsh(u, q, 105), 0.9 + hsh(q, u, 106)); wire(K, p, d, 0.5, 0.018, [2, 2, 2], 6); } } } T.pipe('twSteel', [[0.32, h - 2.5, 0.05, 0.26], [0.32, h - 1.7, 0.05, 0.26]], 10, [0.62, 0.66, 0.66]); T.pipe('twSteel', [[0.32, h - 1.7, 0.05, 0.24], [0.32, h - 1.66, 0.05, 0.02]], 10, [0.62, 0.66, 0.66]); }); }
  // a street lamp: its arm the way r. k: how bright, and lit for certain; without it about half are out
  function street(w, x, z, y, r, k) { const T = at(w, x, y, z, r), K = T.K, h = 5.4; T.hit(-0.12, -0.3, -0.12, 0.12, h, 0.12, 'metal'); const p = T.P(0, h - 0.1, 1.5), on = k || hsh(x, z, 170) > 0.45; if (on) { K.emit(p[0], p[1] - 0.8, p[2], WARM, 1.0, 5); lamp(w, p[0], p[1] - 0.5, p[2], k || 14, 15); } K.draw(() => { T.pipe('twSteel', [[0, -0.3, 0, 0.13], [0, 0.5, 0, 0.12], [0, 0.6, 0, 0.075], [0, h - 0.5, 0, 0.06], [0, h - 0.08, 0.22, 0.05], [0, h, 0.6, 0.045], [0, h, 1.2, 0.04]], 8, [0.42, 0.46, 0.46]); T.box('twSteel', -0.14, h - 0.08, 1.05, 0.14, h + 0.06, 1.75, [0.5, 0.52, 0.52]); T.box('twGlow', -0.11, h - 0.1, 1.15, 0.11, h - 0.075, 1.7, on ? [2.7, 1.9, 1.05] : [0.3, 0.29, 0.26], { raw: true }); if (!on) return; K.halo(p[0], p[1] - 0.06, p[2], [0, 1, 0], 1.0, WARM, 0.5); for (const n of [[1, 0, 0], [0, 0, 1]]) K.halo(p[0], p[1], p[2], n, 0.9, WARM, 0.35); }); }
  // a tree stripped of its leaves, its roots torn up with the ground
  function tree(w, x, z, y, h, seed) { const K = kit(w); stop(w, x - 0.27, y - 0.3, z - 0.27, x + 0.27, y + h * 0.62, z + 0.27, 'wood'); K.draw(() => { const c = [0.46, 0.39, 0.33], lx = nz2(seed, 1) * 0.5, lz = nz2(1, seed) * 0.5, top = [x + lx, y + h * 0.6, z + lz]; K.pipe('twWood', [[x, y - 0.2, z, 0.46], [x, y + 0.25, z, 0.32], [x + lx * 0.3, y + h * 0.3, z + lz * 0.3, 0.26], [...top, 0.2]], 9, c, {}); const arm = (p, a, el, L, r, d) => { const q = [p[0] + Math.cos(a) * Math.cos(el) * L, p[1] + Math.sin(el) * L, p[2] + Math.sin(a) * Math.cos(el) * L], m = [lerp(p[0], q[0], 0.5) + 0.12 * L * nz2(a * 3, d), lerp(p[1], q[1], 0.5) + 0.06 * L, lerp(p[2], q[2], 0.5) + 0.12 * L * nz2(d, a * 3)]; K.pipe('twWood', [[...p, r], [...m, r * 0.72], [...q, r * 0.4]], d > 1 ? 4 : 6, c, {}); if (d < 3) for (let i = 0; i < 2 + (d < 2 ? 1 : 0); i++) arm(i ? m : q, a + (hsh(i, a * 10, 107 + d) - 0.5) * 2.2 + (i % 2 ? 0.8 : -0.5), el * 0.6 + 0.5 * hsh(a * 10, i, 108), L * (0.5 + 0.2 * hsh(i, d, a)), r * (i ? 0.42 : 0.5), d + 1); }; for (let i = 0; i < 4; i++) arm([lerp(x, top[0], 0.7 + 0.1 * i), y + h * (0.44 + 0.05 * i), lerp(z, top[2], 0.7 + 0.1 * i)], i * 1.7 + seed, 0.55 + 0.25 * hsh(i, seed, 109), h * 0.3, 0.13, 1); }); }
  // a trunk lying along v
  function log(w, x, z, y, r, L) { const T = at(w, x, y, z, r), h = L / 2; T.hit(-0.36, 0, -h, 0.36, 0.72, h); T.hit(-0.6, 0, h - 0.2, 0.6, 1.15, h + 0.35, 'dirt'); T.K.draw(() => { T.pipe('twWood', [[0, 0.34, -h, 0.24], [0.02, 0.35, -h * 0.3, 0.32], [0, 0.37, h * 0.5, 0.36], [0, 0.42, h, 0.45]], 11, [0.5, 0.42, 0.35]); T.pipe('twWood', [[0, 0.34, -h, 0.24], [0, 0.34, -h - 0.01, 0.01]], 11, [0.95, 0.78, 0.56]); const N = 12; T.skin('twSoil', N, 2, (i, j) => { const a = (i % N) / N * TAU, q = [0.3, 0.72, 0.1][j] * (0.85 + 0.3 * hsh(i % N, j, 110)); return [Math.cos(a) * q, Math.max(0, 0.55 + Math.sin(a) * q), h + [0, 0.18, 0.34][j]]; }, { wrap: true, uv: (i, j) => [i / 4, j / 4], c: [0.9, 0.85, 0.8] }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, q = 0.9 + 0.5 * hsh(i, L, 111); T.pipe('twWood', [[Math.cos(a) * 0.3, 0.55 + Math.sin(a) * 0.3, h + 0.1, 0.06], [Math.cos(a) * q * 0.7, Math.max(0.05, 0.55 + Math.sin(a) * q * 0.7), h + 0.3, 0.035], [Math.cos(a) * q, Math.max(0.03, 0.55 + Math.sin(a) * q), h + 0.25 - 0.3 * hsh(i, 1, 112), 0.012]], 5, [0.5, 0.42, 0.35]); } }); }
  // a board on two posts, its face the way r
  function billboard(w, x, z, y, r, g) { const T = at(w, x, y, z, r), U = at(w, x, y + 1.8, z, r); /* (high enough for the tallest foe to go by under it) */ for (const s of [-1, 1]) T.hit(s * 2.1 - 0.12, -0.3, -0.12, s * 2.1 + 0.12, 4.2, 0.12, 'metal'); U.hit(-3.0, 2.4, -0.14, 3.0, 5.4, 0.14, 'metal'); T.K.draw(() => { for (const s of [-1, 1]) T.box('twSteel', s * 2.1 - 0.12, -0.3, -0.12, s * 2.1 + 0.12, 7.0, 0.12, [0.5, 0.52, 0.52], { g: 0.2 }); U.box('twSteel', -3.0, 2.4, -0.12, 3.0, 5.4, 0.12, [0.62, 0.6, 0.56]); U.sign(g, -2.92, 2.48, 2.92, 5.32, 0.135, 0.95); for (const u of [-1.6, 0, 1.6]) { U.pipe('twSteel', [[u, 5.38, 0.1, 0.022], [u, 5.6, 0.5, 0.022], [u, 5.5, 0.85, 0.022]], 5, [0.6, 0.6, 0.6]); U.box('twSteel', u - 0.14, 5.4, 0.78, u + 0.14, 5.46, 0.92, [0.5, 0.48, 0.44]); } for (const u of [-2.4, -0.8, 0.8, 2.4]) U.box('twSteel', u - 0.04, 2.4, -0.2, u + 0.04, 5.4, -0.12, [0.45, 0.4, 0.36]); }); }
  // the roof over the pumps, on two posts; a pump at each, the sign by the road
  function pumps(w, x, z, y, r, g) { const T = at(w, x, y, z, r), K = T.K, Y = 4.1; T.hit(-5, Y, -2.9, 5, Y + 0.7, 2.9, 'metal'); K.shade(x, z, 5.4, 0.8, y + Y); for (const s of [-1, 1]) { T.hit(s * 2.9 - 0.2, 0, -0.2, s * 2.9 + 0.2, Y, 0.2, 'metal'); T.hit(s * 2.9 - 1.35, 0, -0.5, s * 2.9 + 1.35, 0.16, 0.5, 'stone'); for (const e of [-0.85, 0.85]) T.hit(s * 2.9 + e - 0.32, 0.16, -0.26, s * 2.9 + e + 0.32, 1.72, 0.26, 'metal'); const p = T.P(s * 2.9, Y - 0.5, 0); K.emit(...p, SKYL, 0.7, 6); lamp(w, ...p, 7, 12, '#dce4e4'); }
    K.draw(() => { T.box('twSteel', -5, Y, -2.9, 5, Y + 0.7, 2.9, [0.94, 0.92, 0.86]); T.box('twPaint', -5.04, Y + 0.16, -2.94, 5.04, Y + 0.44, 2.94, [0.72, 0.13, 0.08]); for (const s of [-1, 1]) { T.box('twSteel', s * 2.9 - 0.2, 0, -0.2, s * 2.9 + 0.2, Y, 0.2, [0.9, 0.88, 0.84], { g: 0.25, gy: y }); T.box('twConc', s * 2.9 - 1.35, 0, -0.5, s * 2.9 + 1.35, 0.16, 0.5, [0.95, 0.95, 0.9]); for (const v of [-1.5, 1.5]) { T.box('twGlow', s * 2.9 - 0.9, Y - 0.03, v - 0.3, s * 2.9 + 0.9, Y + 0.01, v + 0.3, [0.42, 0.42, 0.38], { raw: true }); } for (const e of [-0.85, 0.85]) { const u = s * 2.9 + e; T.box('twPaint', u - 0.3, 0.16, -0.24, u + 0.3, 1.62, 0.24, [0.74, 0.16, 0.1]); T.box('twPaint', u - 0.32, 1.62, -0.26, u + 0.32, 1.74, 0.26, [0.9, 0.88, 0.82]); for (const f of [-1, 1]) { T.box('twBlack', u - 0.2, 1.08, f * 0.245 - 0.005, u + 0.2, 1.45, f * 0.245 + 0.005, [3, 3.4, 3]); T.box('twPaint', u - 0.24, 0.3, f * 0.243 - 0.004, u + 0.24, 0.95, f * 0.243 + 0.004, [0.9, 0.88, 0.82]); } T.pipe('twBlack', [[u + 0.31, 1.3, 0, 0.022], [u + 0.48, 0.8, 0.05, 0.022], [u + 0.42, 0.35, 0.1, 0.022], [u + 0.36, 0.9, 0.16, 0.022], [u + 0.33, 1.15, 0.16, 0.03]], 5, [2, 2, 2]); } } T.sign(g, -1.6, Y + 0.72, 1.6, Y + 2.2, 2.8, 1.1); T.box('twSteel', -1.66, Y + 0.68, 2.6, 1.66, Y + 2.26, 2.79, [0.6, 0.6, 0.58]); }); }
  // the frame of a swing, two seats of it
  function swing(w, x, z, y, r) { const T = at(w, x, y, z, r), c = [0.70, 0.22, 0.14]; for (const s of [-1, 1]) for (const e of [-1, 1]) T.hit(s * 1.9 - 0.06, 0, e * 0.72 - 0.16, s * 1.9 + 0.06, 1.3, e * 0.72 + 0.16, 'metal'); T.K.draw(() => { T.pipe('twSteel', [[-1.95, 2.5, 0, 0.045], [1.95, 2.5, 0, 0.045]], 8, c); for (const s of [-1, 1]) for (const e of [-1, 1]) T.pipe('twSteel', [[s * 1.9, -0.1, e * 0.95, 0.04], [s * 1.9, 2.5, 0, 0.04]], 7, c); for (const u of [-0.8, 0.8]) { const d = 0.35 * (u > 0 ? 1 : -0.6); for (const q of [-0.22, 0.22]) T.pipe('twSteel', [[u + q, 2.48, 0, 0.012], [u + q, 0.56, d, 0.012]], 4, [0.5, 0.5, 0.5]); T.box('twWood', u - 0.26, 0.52, d - 0.12, u + 0.26, 0.56, d + 0.12, [0.7, 0.5, 0.3]); } }); }
  // a steel bin on wheels, its lid up
  function skip(w, x, z, y, r, c) { const T = at(w, x, y, z, r); T.hit(-0.95, 0, -0.62, 0.95, 1.22, 0.62, 'metal'); T.K.draw(() => { c = c || [0.28, 0.44, 0.34]; T.box('twSteel', -0.95, 0.14, -0.62, 0.95, 1.1, 0.62, c); for (const u of [-0.7, -0.23, 0.23, 0.7]) for (const s of [-1, 1]) T.box('twSteel', u - 0.05, 0.2, s > 0 ? 0.62 : -0.67, u + 0.05, 1.0, s > 0 ? 0.67 : -0.62, mul(c, 0.85)); T.rot('twSteel', -0.48, 1.16, 0, 0.47, 0.03, 0.64, -0.05, 0, 0, mul(c, 0.7)); T.rot('twSteel', 0.48, 1.16, 0, 0.47, 0.03, 0.64, -0.03, 0, 0, mul(c, 0.75)); for (const a of [-0.75, 0.75]) for (const b of [-0.45, 0.45]) T.pipe('twBlack', [[a - 0.04, 0.08, b, 0.08], [a + 0.04, 0.08, b, 0.08]], 8, [2, 2, 2]); }); }
  // a tank on four legs
  function tank(w, x, z, y, g) { const T = at(w, x, y, z, 0), K = T.K, a = 2.1, H1 = 5.2, R = 2.5, c = [0.72, 0.78, 0.78]; for (const s of [-1, 1]) for (const e of [-1, 1]) T.hit(s * a - 0.15, -0.3, e * a - 0.15, s * a + 0.15, H1, e * a + 0.15, 'metal'); T.hit(-R * 0.92, H1, -R * 0.5, R * 0.92, H1 + 3.4, R * 0.5, 'metal'); T.hit(-R * 0.5, H1, -R * 0.92, R * 0.5, H1 + 3.4, R * 0.92, 'metal'); K.shade(x, z, 3.2, 0.8, y + H1); K.draw(() => { for (const s of [-1, 1]) for (const e of [-1, 1]) { T.pipe('twSteel', [[s * a, -0.3, e * a, 0.13], [s * a * 0.9, H1 + 0.2, e * a * 0.9, 0.11]], 7, mul(c, 0.8)); T.box('twConc', s * a - 0.3, -0.1, e * a - 0.3, s * a + 0.3, 0.14, e * a + 0.3, [0.9, 0.9, 0.88]); } for (const [p, q] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) for (const [h0, h1] of [[2.8, H1], [H1, 2.8]]) T.pipe('twSteel', [[p[0] * a * 0.95, h0, p[1] * a * 0.95, 0.025], [q[0] * a * 0.95, h1, q[1] * a * 0.95, 0.025]], 5, mul(c, 0.7)); const N = 26, L = [[0.05, 0], [R * 0.6, 0], [R * 0.97, 0.35], [R, 0.8], [R, 2.7], [R * 1.06, 2.72], [R * 1.06, 2.82], [0.1, 3.75]]; T.skin('twSteel', N, L.length - 1, (i, j) => { const q = (i % N) / N * TAU; return [Math.cos(q) * L[j][0], H1 + L[j][1], Math.sin(q) * L[j][0]]; }, { wrap: true, uv: (i, j) => [i / N * 7, L[j][1] / 2 + j * 0.1], c: (i, j) => mul(c, j < 2 ? 0.7 : 1) }); T.pipe('twSteel', [[0, 0, 0, 0.14], [0, H1 + 0.1, 0, 0.14]], 8, mul(c, 0.75)); T.sign(g, -1.3, H1 + 1.15, 1.3, H1 + 2.45, R + 0.03, 1); }); T.hit(-0.16, 0, -0.16, 0.16, H1, 0.16, 'metal'); }

  // ================================================================ the bounds of a place: a row of houses torn off with their street
  // along a side from a to b, at `at0`, looking in; doors: where a gate stands in it (BW either side is kept for it, and its house is dark
  // and plain so that the gate and its board stand out). back: how deep its boxes go
  const BW = 4.6;
  const FRONT = [['twBrick', [0.66, 0.34, 0.25]], ['twSide', [0.84, 0.80, 0.68]], ['twBrick', [0.56, 0.44, 0.36]], ['twSide', [0.54, 0.66, 0.70]], ['twConc', [0.92, 0.88, 0.80]], ['twBrick', [0.72, 0.52, 0.38]], ['twSide', [0.82, 0.62, 0.44]]];
  function row(w, side, a, b, o) {
    if (b - a < 0.4) return; o = o || {}; const K = kit(w), X = side === 'N' || side === 'S', n = side === 'N' || side === 'W' ? 1 : -1, at0 = o.at !== undefined ? o.at : n > 0 ? 0 : X ? w.D : w.W, y = 0, lo = o.lo === undefined ? -0.3 : o.lo, back = o.back || 3, doors = o.doors || [], sd = Math.round(at0 * 3 + (X ? 5 : 17) + n) >>> 0;
    // where one house ends and the next begins
    const cut = [a]; for (const g of doors) cut.push(cl(g - BW - 0.9, a, b), cl(g + BW + 0.9, a, b)); cut.push(b); const H2 = []; for (let i = 0; i + 1 < cut.length; i++) { const u0 = cut[i], u1 = cut[i + 1], L = u1 - u0; if (L < 0.05) continue; const gate = doors.find((g) => g > u0 && g < u1), m = gate !== undefined || L < 3 ? 1 : Math.max(1, Math.round(L / (o.each || 9.5))); for (let j = 0; j < m; j++) H2.push({ u0: lerp(u0, u1, j / m), u1: lerp(u0, u1, (j + 1) / m), gate }); }
    const bx = (u0, u1, y0, y1, d0, d1, s) => { const p = at0 - n * d1, q = at0 - n * d0; return stop(w, X ? u0 : p, y0, X ? p : u0, X ? u1 : q, y1, X ? q : u1, s); };
    H2.forEach((h, i) => {
      const k = (i * 3 + sd) % FRONT.length, [mk, col] = h.gate !== undefined ? ['twBrick', [0.40, 0.31, 0.27]] : FRONT[k], s = hsh(h.u0, at0, 120), Ht = h.gate !== undefined ? 15.6 : Math.round((o.h || 9.4) + s * 3.4), cm = (h.u0 + h.u1) / 2, L = h.u1 - h.u0, half = h.gate !== undefined ? 2.5 : 0; h.H = Ht;
      const sf = mk === 'twSide' ? 'wood' : 'stone'; if (half) { bx(h.u0, h.gate - half - (o.open || 0), lo - RIM, Ht, 0, back, sf); bx(h.gate + half + (o.open || 0), h.u1, lo - RIM, Ht, 0, back, sf); if (!o.noTop) bx(h.gate - half - (o.open || 0), h.gate + half + (o.open || 0), o.over || 6, Ht, 0, back, sf).navIgnore = true; } else bx(h.u0, h.u1, lo - RIM, Ht, 0, back, sf);
      { const p = at0 - n * back, q = at0; w.skyCap(X ? h.u0 : Math.min(p, q), Ht, X ? Math.min(p, q) : h.u0, X ? h.u1 : Math.max(p, q), X ? Math.max(p, q) : h.u1); }
      K.draw(() => {
        // B: a box on its front, d0..d1 out of it; F: a face on it, d out
        const B = (m2, u0, y0, u1, y1, d0, d1, c, oo) => { const p = at0 + n * d0, q = at0 + n * d1; K.box(m2, X ? u0 : Math.min(p, q), y + y0, X ? Math.min(p, q) : u0, X ? u1 : Math.max(p, q), y + y1, X ? Math.max(p, q) : u1, Object.assign({ c, uv: 2, g: 0 }, oo)); }, W1 = (u0, y0, u1, y1) => { const r = n > 0 === X; K.face(mk, X ? [r ? u0 : u1, y0, at0] : [at0, y0, r ? u0 : u1], X ? [r ? u1 - u0 : u0 - u1, 0, 0] : [0, 0, r ? u1 - u0 : u0 - u1], [0, y1 - y0, 0], X ? [0, 0, n] : [n, 0, 0], [(r ? u0 : -u1) / (mk === 'twSide' ? 1.6 : mk === 'twConc' ? 3 : 2), y0 / (mk === 'twSide' ? 1.6 : 2), (r ? u1 : -u0) / (mk === 'twSide' ? 1.6 : mk === 'twConc' ? 3 : 2), y1 / (mk === 'twSide' ? 1.6 : 2)], col, { st: 1.8, g0: 0.25 }); };
        // a board nailed across, d out, not quite level; a splinter of a pane, its point at (ut, yt)
        const plank = (u0, u1, t, hh, d, tilt, c) => K.box('twWood', -(u1 - u0) / 2, -hh / 2, -0.018, (u1 - u0) / 2, hh / 2, 0.018, { c, uv: 2, g: 0 }, X ? MM((u0 + u1) / 2, y + t, at0 + n * d, 0, 0, tilt) : MM(at0 + n * d, y + t, (u0 + u1) / 2, 0, PI / 2, tilt));
        const splinter = (u0, u1, y0, ut, yt, d) => { const G0 = K.g('twGlass'); if (!G0) return; const at1 = (u, v) => (X ? [u, y + v, at0 + n * d] : [at0 + n * d, y + v, u]), r = (n > 0 === X) === (yt > y0), a = at1(r ? u0 : u1, y0), b = at1(r ? u1 : u0, y0), t = at1(ut, yt); quad(G0, [a, b, t, t], X ? [0, 0, n] : [n, 0, 0], [[0, 0], [1, 0], [0.5, 1], [0.5, 1]], [1.7, 1.8, 1.8]); };
        // (its head: whole with a cornice, or broken down in steps with the joists of its floor standing out)
        const torn = h.gate === undefined && s < 0.62, nt = Math.max(2, Math.round(L / 0.45)), hd = (j) => (torn ? Ht - 2.6 * cl(ss(0.1, 1, Math.abs(j / nt - (s < 0.3 ? 0 : 1))) * 0.9 + 0.28 * nz2(j * 0.31, h.u0) + 0.10 * hsh(j, h.u0, 121), 0, 1) : Ht); const base = torn ? Ht - 2.7 : Ht; if (half) { W1(h.u0, lo, h.gate - half, base); W1(h.gate + half, lo, h.u1, base); W1(h.gate - half, 6, h.gate + half, base); } else W1(h.u0, lo, h.u1, base);
        if (torn) for (let j = 0; j < nt; j++) { const u0 = lerp(h.u0, h.u1, j / nt), u1 = lerp(h.u0, h.u1, (j + 1) / nt), t = hd(j); B(mk, u0, base, u1, t, -0.3, 0, col, { uv: mk === 'twSide' ? 1.6 : 2 }); if (hsh(j, at0, 122) < 0.5) B('twWood', (u0 + u1) / 2 - 0.05, base + 0.5, (u0 + u1) / 2 + 0.05, base + 0.72, -2, 0.25 + 0.5 * hsh(j, 3, 123), [0.6, 0.5, 0.4]); } else { B('twConc', h.u0 - 0.05, Ht - 0.55, h.u1 + 0.05, Ht - 0.1, 0, 0.22, [0.9, 0.86, 0.78]); B('twConc', h.u0 - 0.08, Ht - 0.1, h.u1 + 0.08, Ht + 0.12, -0.3, 0.3, [0.8, 0.77, 0.7]); }
        for (const u of [h.u0, h.u1 - 0.3]) B(mk, u, 6, u + 0.3, base - 0.3, -back, -0.02, mul(col, 0.9)); // (its sides, over a lower house)
        B('twRoof', h.u0, base - 0.5, h.u1, base - 0.3, -back, -0.02, [0.4, 0.38, 0.36]); B('twConc', h.u0, lo, h.u1, 0.45, 0, 0.07, [0.72, 0.7, 0.66]); if (lo < -1) B('twSoil', h.u0, lo - RIM, h.u1, lo, -back, 0.02, [0.9, 0.86, 0.8]);
        for (const u of [h.u0, h.u1]) B('twConc', Math.max(a, u - 0.16), 0.3, Math.min(b, u + 0.16), base - 0.2, 0, 0.10, mul([0.86, 0.82, 0.76], 0.95));
        // windows above, a shop or a door below
        const nw = Math.max(1, Math.floor((L - 1) / 2.3)), glow = (q, r) => hsh(q * 3 + h.u0, r, 124); for (let r = 0; r < 2; r++) for (let q = 0; q < nw; q++) { const u = h.u0 + L * (q + 0.5) / nw, y0 = 4.8 + r * 3.1; if (y0 + 1.9 > base - 0.5 || (h.gate !== undefined && Math.abs(u - h.gate) < 4.4)) continue; const g9 = glow(q, r), gone = g9 < 0.24, shut = g9 > 0.80; B('twConc', u - 0.72, y0 - 0.16, u + 0.72, y0, 0, 0.16, [0.94, 0.9, 0.84]); B('twWood', u - 0.66, y0, u + 0.66, y0 + 1.8, 0, 0.05, [0.9, 0.88, 0.82]); B(gone ? 'twBlack' : 'twGlass', u - 0.56, y0 + 0.08, u + 0.56, y0 + 1.7, 0.03, 0.062, gone ? [0.6, 0.6, 0.6] : [1, 1, 1]); if (gone) for (let e = 0; e < 3; e++) { const a = u - 0.54 + 0.36 * e, t = 0.1 + 0.55 * hsh(u, e, 171 + r); splinter(a, a + 0.2 + 0.16 * hsh(e, u, 173), y0 + 0.08, a + 0.34 * hsh(u, e, 172), y0 + 0.08 + t * 1.3, 0.066); } if (shut) for (let e = 0; e < 3; e++) { const t = y0 + 0.2 + e * 0.52 + 0.14 * hsh(e, u, 174); plank(u - 0.7 - 0.12 * hsh(u, e, 175), u + 0.7 + 0.12 * hsh(e, u, 176), t + 0.1, 0.2, 0.115, (hsh(e, u, 187 + r) - 0.5) * 0.3, mul([0.66, 0.56, 0.44], 0.75 + 0.4 * hsh(u, e, 177))); } B('twWood', u - 0.02, y0 + 0.06, u + 0.02, y0 + 1.72, 0.05, 0.09, [0.86, 0.84, 0.78]); B('twWood', u - 0.56, y0 + 0.88, u + 0.56, y0 + 0.93, 0.05, 0.09, [0.86, 0.84, 0.78]); if (mk === 'twBrick') B('twConc', u - 0.76, y0 + 1.8, u + 0.76, y0 + 2.02, 0, 0.09, [0.9, 0.86, 0.8]); }
        if (h.gate === undefined && L > 4) { const dd = s < 0.5 ? h.u0 + 1.5 : h.u1 - 1.5, s0 = s < 0.5 ? h.u0 + 2.7 : h.u0 + 0.7, s1 = s < 0.5 ? h.u1 - 0.7 : h.u1 - 2.7, how = hsh(h.u0, 1, 125), gone = how < 0.45, shut = how > 0.68; B('twWood', dd - 0.62, 0, dd + 0.62, 2.5, 0, 0.09, [0.5, 0.42, 0.34]); B('twWood', dd - 0.5, 0.06, dd + 0.5, 2.38, 0.05, 0.12, [[0.5, 0.16, 0.12], [0.16, 0.34, 0.36], [0.36, 0.38, 0.22]][k % 3]); B('twGlass', dd - 0.34, 1.3, dd + 0.34, 2.15, 0.1, 0.13, [1, 1, 1]); B('twSteel', dd + 0.34, 1.05, dd + 0.42, 1.12, 0.12, 0.18, [1, 0.9, 0.6]);
          B('twWood', s0 - 0.1, 0.55, s1 + 0.1, 3.0, 0, 0.08, [0.42, 0.36, 0.3]); const np = Math.max(1, Math.round((s1 - s0) / 1.7)); for (let q = 0; q < np; q++) { const a = lerp(s0, s1, q / np) + 0.05, b9 = lerp(s0, s1, (q + 1) / np) - 0.05, ho = gone && hsh(q, h.u0, 178) < 0.8; B(ho ? 'twBlack' : 'twGlass', a, 0.68, b9, 2.9, 0.05, 0.09, ho ? [0.7, 0.7, 0.7] : [1, 1, 1]); if (ho) for (let e = 0; e < 5; e++) { const w9 = (b9 - a) / 5, u = a + e * w9, up = e % 2, t = 0.12 + 0.8 * Math.pow(hsh(u, e, 179), 2); splinter(u - 0.05, u + w9 * (0.9 + 0.3 * hsh(e, u, 180)), up ? 2.9 : 0.68, u + w9 * hsh(u, e, 188), up ? 2.9 - t * 1.3 : 0.68 + t * 1.3, 0.13); } }
          if (shut) for (let e = 0; e < 5; e++) { const t = 0.72 + e * 0.43 + 0.1 * hsh(e, h.u0, 181); if (hsh(e, h.u0, 189) < 0.16) continue; plank(s0 - 0.1 + 0.7 * hsh(h.u0, e, 182), s1 + 0.1 - 0.7 * hsh(e, h.u0, 183), t + 0.13, 0.26, 0.11, (hsh(h.u0, e, 195) - 0.5) * 0.34 / Math.max(1, (s1 - s0) / 2.5), mul([0.66, 0.56, 0.44], 0.72 + 0.45 * hsh(h.u0, e, 184))); }
          if (gone) { for (const sh of [0.68, 1.42]) { B('twWood', s0, sh, s1, sh + 0.05, 0.09, 0.12, [0.4, 0.3, 0.22]); for (let u = s0 + 0.12, q = 0; u < s1 - 0.3; q++) { const wd = 0.10 + 0.2 * hsh(u, sh, 126), hh = 0.12 + 0.36 * hsh(sh, u, 127); if (hsh(q, u, 128) < 0.24) B('twPaint', u, sh + 0.05, u + wd, sh + 0.05 + hh, 0.09, 0.11, mul([[0.5, 0.2, 0.13], [0.2, 0.3, 0.36], [0.62, 0.52, 0.3], [0.3, 0.36, 0.24]][Math.floor(hsh(u, q, 129) * 4)], 0.6)); u += wd + 0.05; } } }
          const T = at(w, X ? 0 : at0, 0, X ? at0 : 0, X ? (n > 0 ? 0 : 2) : (n > 0 ? 1 : 3)), um = (s0 + s1) / 2, lu = X ? (n > 0 ? um : -um) : (n > 0 ? -um : um), sw = Math.min(1.6, (s1 - s0) / 2); T.sign((k + i) % 8, lu - sw, 3.2, lu + sw, 4.35, 0.17, 1.0); B('twWood', um - sw - 0.08, 3.12, um + sw + 0.08, 4.43, 0, 0.16, [0.5, 0.42, 0.36]);
          if (hsh(h.u0, 7, 127) < 0.6) { const c1 = [[0.62, 0.16, 0.12], [0.14, 0.34, 0.30], [0.80, 0.66, 0.34]][k % 3], ns = 8; for (let q = 0; q < ns; q++) { if (hsh(q, h.u0, 185) < 0.3) continue; /* (torn out of its frame) */ const u0 = lerp(s0, s1, q / ns), u1 = lerp(s0, s1, (q + 1) / ns), pt = (u, yy, d) => (X ? [u, yy, at0 + n * d] : [at0 + n * d, yy, u]), O = pt(u0, 3.06, 0.08), c2 = mul(q % 2 ? [0.9, 0.87, 0.78] : c1, 0.68 + 0.14 * hsh(h.u0, q, 186)), e = X ? [u1 - u0, 0, 0] : [0, 0, u1 - u0]; K.face('twCloth', O, e, pt(0, -0.42, 0.14).map((v, g) => v - pt(0, 0, 0)[g]), X ? [0, 0.9, n * 0.4] : [n * 0.4, 0.9, 0], [0, 0, 0.5, 0.5], c2); } } }
      });
    });
  }
  // ---- the gates: the boxes and the rules of every field's (perimeter), drawn as this field has them: a great frame of cast concrete and
  // steel in a dark house, lit tubes round its opening, lamps, a mast with a warm light on either side; behind, a way closed by a rolled steel door
  function gates(w, rng, W, D, h, o) {
    const n0 = w.colliders.length, l0 = (w.lights || []).length, K = kit(w), PT = G.Props.torch; let got; G.Props.torch = noop; /* (no fires on its gates: lamps) */ try { got = silent(w, () => H.perimeter(w, rng, W, D, Object.assign({ beams: 0, walls: false, stub: 0, h: 12 }, o))); } finally { G.Props.torch = PT; }
    for (let i = n0; i < w.colliders.length; i++) { const c = w.colliders[i]; c.vis = true; c.noFire = true; c.mk = 'twConc'; }
    for (const l of (w.lights || []).slice(l0)) if (l.intensity) l.intensity *= 0.3;
    const cx = W / 2, cove = w.arrCove, ex = w.exits.slice(), cc = [0.84, 0.82, 0.78], ST = [0.46, 0.48, 0.48], GOLD = [1, 0.78, 0.46];
    const frame = (x, z, n, lit) => {
      const B = (mk, x0, y0, d0, x1, y1, d1, c, oo) => { const q = n > 0 ? [z + d0, z + d1] : [z - d1, z - d0]; K.box(mk, x + x0, y0, q[0], x + x1, y1, q[1], Object.assign({ c, uv: 2, g: 0 }, oo)); };
      for (const s of [-1, 1]) { const q = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)], p = q(2.6, 4.2), k = q(1.9, 2.6), e = q(2.52, 4.3); B('twConc', p[0], 0, 0, p[1], 7.2, 1.3, cc, { g: 0.3 }); B('twConc', k[0], 6, 0, k[1], 7.2, 1.3, mul(cc, 0.9)); B('twSteel', e[0], 0, 0, e[1], 0.55, 1.38, mul(ST, 0.8)); for (const v of [2.1, 4.2]) B('twSteel', e[0] + 0.04, v, 0, e[1] - 0.04, v + 0.16, 1.34, ST); if (lit) { const t = q(2.62, 2.74); B('twGlow', t[0], 0.7, 1.30, t[1], 6.3, 1.37, [2.4, 1.3, 0.4], { raw: true }); K.halo(x + s * 2.68, 3.4, n > 0 ? z + 1.39 : z - 1.39, [0, 0, n], 1.7, GOLD, 0.13); } }
      B('twConc', -4.4, 7.2, -0.05, 4.4, 7.9, 1.42, mul(cc, 0.95)); B('twSteel', -4.5, 7.9, -0.1, 4.5, 8.12, 1.5, ST); if (lit) B('twGlow', -2.74, 6.3, 1.30, 2.74, 6.42, 1.37, [2.4, 1.3, 0.4], { raw: true });
      if (lit) for (const s of [-1, 1]) { B('twSteel', s * 3.4 - 0.24, 3.2, 1.3, s * 3.4 + 0.24, 3.3, 1.7, mul(ST, 0.7)); B('twGlow', s * 3.4 - 0.16, 2.66, 1.38, s * 3.4 + 0.16, 3.2, 1.64, [2.5, 1.5, 0.65], { raw: true }); B('twSteel', s * 3.4 - 0.2, 2.58, 1.34, s * 3.4 + 0.2, 2.66, 1.68, mul(ST, 0.7)); }
    };
    for (const e of ex) { for (const s of [-1, 1]) K.emit(e.x + s * 2.7, 2.6, 3.4, GOLD, 0.95, 5.5); K.emit(e.x, 7.4, 2.4, GOLD, 0.35, 5); for (const z of [-3, -8]) K.emit(e.x, 4.2, z, GOLD, 0.9, 4); for (const s of [-1, 1]) w.addLight(e.x + s * 2.4, 3.2, 3.4, { flame: 0, emit: false, steady: true, intensity: 8, range: 13, color: '#ffb060', prio: 1.3 });
      // (a mast on either side, over the roofs: where the ways out are is seen from anywhere)
      if (!o.plain) for (const s of [-1, 1]) { const x = e.x + s * 4.45; K.draw(() => { K.pipe('twSteel', [[x, 7.6, 0.7, 0.09], [x, 18.0, 0.7, 0.06]], 7, ST, {}); for (let i = 0; i < 4; i++) K.box('twPaint', x - 0.11, 12.2 + i * 1.5, 0.59, x + 0.11, 12.2 + i * 1.5 + 0.7, 0.81, { c: [0.85, 0.16, 0.08], g: 0 }); K.box('twGlow', x - 0.2, 18.0, 0.5, x + 0.2, 18.55, 0.9, { c: [3.0, 1.55, 0.5], raw: true, g: 0 }); K.box('twSteel', x - 0.26, 18.55, 0.44, x + 0.26, 18.65, 0.96, { c: ST, g: 0 }); K.halo(x, 18.28, 0.95, [0, 0, 1], 4.2, GOLD, 0.7); });
        if (s > 0) K.draw(() => { /* (the sign of a way out on the front over it: a great lit ring, its arrow within) */ const N = 28, cy = 13.75, z = 0.16; K.skin('twGlow', N, 1, (i, j) => { const a = (i % N) / N * TAU, r = j ? 1.25 : 0.96; return [e.x + Math.cos(a) * r, cy + Math.sin(a) * r, z]; }, { flip: true, raw: true, uv: () => [0, 0], c: [2.3, 1.15, 0.28] }); K.box('twSteel', e.x - 1.35, cy - 1.3, 0.02, e.x + 1.35, cy + 1.3, 0.1, { c: [0.24, 0.24, 0.24], g: 0 }); K.box('twGlow', e.x - 0.17, cy - 0.75, 0.1, e.x + 0.17, cy + 0.35, 0.17, { c: [2.3, 1.15, 0.28], raw: true, g: 0 }); for (const q of [-1, 1]) K.box('twGlow', -0.16, -0.46, -0.03, 0.16, 0.46, 0.04, { c: [2.3, 1.15, 0.28], raw: true, g: 0 }, MM(e.x + q * 0.28, cy + 0.42, 0.13, 0, 0, q * PI / 4)); K.halo(e.x, cy, 0.3, [0, 0, 1], 3.6, GOLD, 0.3); }); } }
    if (!cove) K.emit(cx, 4, D - 2.4, GOLD, 0.9, 5);
    K.draw(() => {
      for (const e of ex) { frame(e.x, 0, 1, true); const x0 = e.x - 2.5, x1 = e.x + 2.5, dk = [0.66, 0.64, 0.6]; K.face('twRoad', [x0, 0.004, 0], [5, 0, 0], [0, 0, -12], [0, 1, 0], [0, 0, 1.25, 3], [1, 1, 1]); K.face('twConc', [x0, 0, 0], [0, 0, -12], [0, 6, 0], [1, 0, 0], [0, 0, 4, 2], dk); K.face('twConc', [x1, 0, 0], [0, 0, -12], [0, 6, 0], [-1, 0, 0], [0, 0, 4, 2], dk); K.face('twConc', [x0, 6, 0], [5, 0, 0], [0, 0, -12], [0, -1, 0], [0, 0, 1.6, 4], dk); K.face('twConc', [x0, 0, -12], [5, 0, 0], [0, 6, 0], [0, 0, 1], [0, 0, 1.6, 2], mul(dk, 0.7)); }
      frame(cx, D, -1, false); if (!cove) doorOf((mk, x0, y0, z0, x1, y1, z1, c) => K.box(mk, x0, y0, z0, x1, y1, z1, { c, g: 0.2 }, MM(cx, 0, D - 0.1, 0, PI, 0)), [1, 1, 1]);
    });
    w.deferred.push((grp) => {
      const tmp = new THREE.Group(); for (const f of got) f(tmp);
      ex.forEach((e) => { const pc = e.portcullis; if (!pc) return; while (pc.children.length) pc.remove(pc.children[0]); const B = new G.Batch(), L = K.light(e.x, 2.4, 1.2); doorOf((mk, x0, y0, z0, x1, y1, z1, c) => T0.bxm(B, I4, mk, x0, y0, z0, x1, y1, z1, { uv: 2, tint: tin(c, L), g: 0.6, uo: hsh(y0, x0, 131) * 7 }), [1, 1, 1]); B.build(w.mats, pc, true, null); grp.add(pc); if (e.glow) grp.add(e.glow); });
    });
    return ex;
  }
  // a door of steel slats, 5 by 6 m, its foot at 0, its face at z = 0
  function doorOf(bx, k) { const n = 20, c = [0.58, 0.44, 0.30]; for (let i = 0; i < n; i++) { const y = i * 6 / n, q = (0.86 + 0.2 * hsh(i, 1, 130)) * 1; bx('twSteel', -2.5, y + 0.015, -0.1 + 0.04 * (i % 2), 2.5, y + 6 / n - 0.015, 0.02 + 0.03 * (i % 2), [c[0] * q * k[0], c[1] * q * k[1], c[2] * q * k[2]]); } bx('twSteel', -2.5, 0, 0.0, 2.5, 0.22, 0.1, [0.4, 0.38, 0.34]); for (const x of [-2.5, 2.3]) bx('twSteel', x, 0, 0.0, x + 0.2, 6, 0.12, [0.36, 0.36, 0.35]); }
  // the north side with its gates, and the south one with the way in, sw either side of it; o.side: houses on the other two as well
  function bounds(w, rng, W, D, gxs, o) {
    gates(w, rng, W, D, 24, { gates: o.gates }); const lo = o.lo, N0 = o.nw ? W / 2 - o.nw : 0, N1 = o.nw ? W / 2 + o.nw : W; row(w, 'N', N0, N1, { doors: gxs, lo });
    const s0 = o.sw ? W / 2 - o.sw : 0, s1 = o.sw ? W / 2 + o.sw : W; row(w, 'S', s0, s1, { doors: [W / 2], lo, open: 2.1, over: w.arrCove ? 8.4 : 6 });
    K_face4(w, W / 2, D); if (o.side) for (const s of ['W', 'E']) row(w, s, 0, D, { lo, h: 8.4 });
  }
  // (the jambs of the way in: its boxes stand 4.6 m either side of the middle, the lift's chamber between them)
  function K_face4(w, cx, D) { const K = kit(w); for (const s of [-1, 1]) stop(w, Math.min(cx + s * 2.5, cx + s * 4.6), -1, D, Math.max(cx + s * 2.5, cx + s * 4.6), 6, D + 0.12); void K; }

  // ================================================================ the whirlwind, and what goes round in it (drawn only)
  const NOISE = 'float h2(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }';
  const FUN_VS = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = min(gl_Position.z, gl_Position.w * .99995); }'; // (never cut off by how far the eye is let see)
  // (round and up at once: bands of cloud wound about the axis, sheared, each turning at its own speed)
  const WIND = 'mat2 rt(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); } float band(vec3 p, float w, float f, float g){ vec2 q = normalize(p.xz) * 100.; q = rt(uT * w + p.y * .012) * q; return vn(vec2(q.x * f + p.y * g, q.y * f - p.y * g * .8)); }';
  const FUN_FS = NOISE + ' uniform float uT; uniform vec3 uLo, uMid, uHi; uniform vec4 uFl; varying vec3 vP;' + WIND + `
void main(){ float a = band(vP, .045, .030, .055), b = band(vP, .065, .075, .13), c = band(vP, .085, .17, .33), d = band(vP, .11, .4, .8); float q = a * .45 + b * .28 + c * .17 + d * .10, r = 1. - abs(a * 2. - 1.); float l = smoothstep(-90., 210., vP.y); vec3 k = mix(uLo, uMid, smoothstep(0., .40, l)); k = mix(k, uHi, smoothstep(.34, 1., l)); float e = smoothstep(.28, .72, q); k *= .52 + .74 * e; k = mix(k, k * 1.25 + .03, smoothstep(.7, .98, r) * .45); float an = dot(normalize(vP.xz), uFl.xy); k += vec3(.55, .62, .72) * uFl.z * smoothstep(.72, 1., an) * smoothstep(70., 10., abs(vP.y - uFl.w)) * (.3 + e); gl_FragColor = vec4(k, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
  const VEIL_FS = NOISE + ' uniform float uT; uniform vec3 uC; varying vec3 vP;' + WIND + `
void main(){ float a = band(vP, .11, .05, .09), b = band(vP, .15, .15, .32), c = band(vP, .19, .5, 1.1); float k = smoothstep(.52, .86, a * .5 + b * .3 + c * .2) * smoothstep(-70., -20., vP.y) * smoothstep(120., 50., vP.y); if (k < .01) discard; gl_FragColor = vec4(uC * (.8 + .5 * c), k * .62);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
  const lin = (h) => new THREE.Color(h);
  const lathe = (P, n) => { const p = [], ix = []; P.forEach(([r, y], j) => { for (let i = 0; i <= n; i++) { const a = (i % n) / n * TAU; p.push(Math.cos(a) * r, y, Math.sin(a) * r); if (i < n && j + 1 < P.length) { const b = j * (n + 1) + i; ix.push(b, b + n + 1, b + 1, b + 1, b + n + 1, b + n + 2); } } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; };
  const funM = () => gk('funM', () => new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uLo: { value: lin('#3a3d3b') }, uMid: { value: lin('#8d948c') }, uHi: { value: lin('#e9ebdf') }, uFl: { value: new THREE.Vector4(1, 0, 0, 20) } }, vertexShader: FUN_VS, fragmentShader: FUN_FS, fog: false, side: THREE.DoubleSide }));
  const HAZE = lin('#9aa096'), TONE = [['uLo', lin('#3a3d3b')], ['uMid', lin('#8d948c')], ['uHi', lin('#e9ebdf')]];
  const veilM = () => gk('veilM', () => new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uC: { value: lin('#b9b6a4') } }, vertexShader: FUN_VS, fragmentShader: VEIL_FS, fog: false, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
  // what it carries: small models of boxes, coloured by corner
  function wreckG(kind) {
    return gk('wk' + kind, () => { const P = [], N = [], C = [], I = []; const box = (x0, y0, z0, x1, y1, z1, c, m) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); if (m) g.applyMatrix4(m); const b = P.length / 3, q = g.attributes; for (let i = 0; i < q.position.count; i++) { P.push(q.position.getX(i), q.position.getY(i), q.position.getZ(i)); N.push(q.normal.getX(i), q.normal.getY(i), q.normal.getZ(i)); const k = 0.85 + 0.3 * hsh(i, x0 * 7 + y0 * 3, 140); C.push(c[0] * k, c[1] * k, c[2] * k); } for (const i of g.index.array) I.push(b + i); };
      if (kind === 'house') { const c = [0.66, 0.60, 0.48], t = [0.16, 0.12, 0.09]; box(-4, 0, -3.2, 4, 3.2, 3.2, c); box(-4.3, -1.2, -3.5, 4.3, 0, 3.5, [0.20, 0.14, 0.09]); box(-2.6, -2.2, -2.2, 2.4, -1.2, 2, [0.17, 0.12, 0.08]); for (const s of [-1, 1]) { box(-4.4, -0.1, -2.1, 3.1, 0.12, 2.1, [0.30, 0.25, 0.22], MM(0, 4.15, s * 1.75, s * 0.5, 0, 0)); } box(-4, 3.2, -2, 2.6, 4.1, 2, mul(c, 0.8)); for (const s of [-1, 1]) { for (const u of [-2.6, 2.4]) box(u - 0.6, 1, s * 3.22 - 0.05, u + 0.6, 2.3, s * 3.22 + 0.05, t); box(-0.5, 0, s * 3.22 - 0.05, 0.6, 2.2, s * 3.22 + 0.05, t); } }
      else if (kind === 'car') { const c = [0.42, 0.10, 0.07]; box(-0.88, 0.3, -2.1, 0.88, 0.95, 2.1, c); box(-0.74, 0.95, -1.3, 0.74, 1.45, 0.6, [0.05, 0.06, 0.07]); box(-0.7, 1.4, -1.1, 0.7, 1.5, 0.4, c); for (const s of [-1, 1]) for (const v of [-1.3, 1.3]) box(s * 0.8 - 0.13, 0, v - 0.33, s * 0.8 + 0.13, 0.66, v + 0.33, [0.03, 0.03, 0.03]); }
      else if (kind === 'truck') { const c = [0.24, 0.32, 0.38]; box(-1.25, 0.6, -5, 1.25, 3.2, 5, c); for (let i = 0; i < 14; i++) for (const s of [-1, 1]) box(s * 1.28 - 0.03, 0.7, -4.8 + i * 0.7, s * 1.28 + 0.03, 3.1, -4.5 + i * 0.7, mul(c, 0.75)); for (const v of [-3.6, -2.4]) box(-1.1, 0, v - 0.45, 1.1, 0.9, v + 0.45, [0.04, 0.04, 0.04]); }
      else if (kind === 'tree') { const c = [0.17, 0.13, 0.10]; box(-0.25, -4, -0.25, 0.25, 3, 0.25, c); for (let i = 0; i < 9; i++) box(-0.09, 0, -0.09, 0.09, 2.8, 0.09, c, MM(0, 0.5 + i * 0.3, 0, 0, i * 2.4, 0.9)); for (let i = 0; i < 8; i++) box(-0.1, 0, -0.1, 0.1, 1.5, 0.1, [0.15, 0.10, 0.07], MM(0, -4, 0, 0, i * 0.8, 1.9)); box(-0.9, -4.3, -0.9, 0.9, -3.7, 0.9, [0.19, 0.13, 0.09]); }
      else if (kind === 'road') { box(-3.4, -0.25, -4.6, 3.1, 0, 4.2, [0.20, 0.20, 0.205]); box(-3.2, -0.8, -4.2, 2.8, -0.25, 3.9, [0.24, 0.18, 0.13]); for (const v of [-3.4, -1, 1.4]) box(-0.08, 0, v, 0.08, 0.02, v + 1.3, [0.6, 0.5, 0.2]); }
      else if (kind === 'pole') { const c = [0.20, 0.15, 0.11]; box(-0.15, -4.4, -0.15, 0.15, 4.4, 0.15, c); for (const v of [3.6, 2.8]) box(-1.2, v, -0.08, 1.2, v + 0.14, 0.08, c); }
      else if (kind === 'roof') { box(-2.2, -0.06, -1.6, 2.2, 0.06, 1.6, [0.34, 0.28, 0.25]); for (const u of [-1.6, -0.5, 0.6, 1.7]) box(u - 0.05, -0.22, -1.7, u + 0.05, -0.06, 1.8, [0.36, 0.27, 0.19]); }
      else { box(-0.09, -0.025, -1.1, 0.09, 0.025, 1.1, [0.36, 0.28, 0.20]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; });
  }
  const WRECK = [['house', 7, 0.55, 76, 92], ['car', 12, 0.9, 72, 90], ['truck', 6, 0.7, 74, 92], ['tree', 12, 0.9, 71, 92], ['road', 7, 0.6, 74, 92], ['pole', 9, 0.9, 71, 90], ['roof', 20, 1.3, 70, 92], ['plank', 150, 2.2, 69, 94]];
  const WTURN = 0.085, now = () => (G.game && G.game.time || 0);
  function whirl(w, W, D, o) {
    o = o || {}; w.deferred.push((grp) => {
      const cx = W / 2, cz = D / 2, big = Math.max(1, Math.hypot(W, D) / 133), add = (m, n) => { m.name = n; m.userData.noAudit = true; m.castShadow = m.receiveShadow = false; m.frustumCulled = false; grp.add(m); return m; };
      const f = add(new THREE.Mesh(gk('funG', () => lathe([[3, -150], [26, -140], [52, -110], [76, -70], [94, -30], [104, 0], [114, 40], [128, 90], [150, 150], [184, 215], [236, 280], [330, 330]], 96)), funM()), 'twFunnel'); f.position.set(cx, 0, cz); f.scale.set(big, 1, big); f.renderOrder = -3;
      f.onBeforeRender = () => { const t = now() % 7200, u = funM().uniforms, fc = G.scene && G.scene.fog && G.scene.fog.color; u.uT.value = t; /* (its colours go with the weather's air) */ if (fc) for (const [k, h] of TONE) { const c = u[k].value, a = HAZE; for (const ch of ['r', 'g', 'b']) c[ch] = h[ch] * lerp(1, cl(fc[ch] / a[ch], 0.45, 1.7), 0.75); } WT.value = t; veilM().uniforms.uT.value = t; /* a glow in the cloud now and then, slow, never a flash */ const k = Math.floor(t / 17), q = t / 17 - k, a = hsh(k, 3, 141) * TAU; u.uFl.value.set(Math.cos(a), Math.sin(a), 0.34 * Math.pow(Math.max(0, Math.sin(cl((q - 0.3) / 0.16, 0, 1) * PI)), 2), 10 + 60 * hsh(k, 5, 142)); };
      const v = add(new THREE.Mesh(gk('veilG', () => lathe([[84, -72], [92, -30], [97, 0], [104, 40], [118, 90], [126, 122]], 72)), veilM()), 'twVeil'); v.position.set(cx, 0, cz); v.scale.set(big, 1, big); v.renderOrder = 4;
      const wm = gk('wreckM', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.4 })), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), p = V(0, 0, 0), s = V(1, 1, 1), low = G.save && G.save.data && G.save.data.settings.quality === 'low';
      for (const [kind, n0, tum, r0, r1] of WRECK) { const n = kind === 'plank' && low ? 60 : n0, im = add(new THREE.InstancedMesh(wreckG(kind), wm, n), 'twWreck'), q = [], sd = n0 + WRECK.findIndex((v) => v[0] === kind) * 31; for (let i = 0; i < n; i++) q.push([hsh(i, sd, 143) * TAU, lerp(r0, r1, hsh(sd, i, 144)) * big, hsh(i, sd, 145), (hsh(i, n0, 146) - 0.5) * 2 * tum, (hsh(n0, i, 147) - 0.5) * 2 * tum, hsh(i, 9, 148) * 6, 0.8 + 0.5 * hsh(i, n0, 149)]);
        let last = -1; im.onBeforeRender = () => { const t = now() % 7200; if (t === last) return; last = t; for (let i = 0; i < n; i++) { const g = q[i], a = g[0] + t * WTURN * (1.25 - 0.25 * g[1] / (82 * big)) + 0.06 * Math.sin(t * 0.2 + g[5]), lv = (g[2] + t * 0.0075) % 1, y = lerp(-46, 84, lv), r = g[1] + 5 * Math.sin(t * 0.17 + g[5]) + 22 * ss(0.6, 1, lv), k = g[6] * Math.min(1, lv * 12, (1 - lv) * 12); p.set(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r); E.set(t * g[3] * 0.5 + g[5], t * g[4] * 0.4 + g[5] * 2, g[5] * 3); Q.setFromEuler(E); s.setScalar(k * (kind === 'plank' ? 1.3 : 1)); M.compose(p, Q, s); im.setMatrixAt(i, M); } im.instanceMatrix.needsUpdate = true; }; im.onBeforeRender(); }
    });
  }
  // ---- the wind that comes up under the edges: streaks of dust rising by them
  // (each a ribbon along its own way: round and up in a narrow coil, leaning the way the storm goes round; thin at both ends, torn in between)
  const UPN = 9;
  const UP_VS = `attribute vec4 at; attribute float lv; uniform float uT; uniform vec2 uMid; varying vec2 vU; varying float vA, vS;
vec3 way(float k){ float y = mix(-9., 3.6, k), a = at.y * 40. + y * .62 + uT * .5, r = .22 + .55 * smoothstep(-6., 3., y); vec2 d = at.xz - uMid, t = vec2(-d.y, d.x) / max(1., length(d)); return vec3(at.x, y + lv, at.z) + vec3(cos(a) * r, 0., sin(a) * r) + vec3(t.x, 0., t.y) * (y + 2.) * .16; }
void main(){ float k = fract(uT * at.w + at.y), q = position.y * .5 + .5, L = .12 + .15 * fract(at.y * 7.3), e = k - L * (1. - q); vec4 v = viewMatrix * vec4(way(e), 1.), v2 = viewMatrix * vec4(way(e + .012), 1.); vec2 u = v2.xy / max(.1, -v2.z) - v.xy / max(.1, -v.z); u /= max(1e-5, length(u)); v.xy += vec2(u.y, -u.x) * position.x * (.045 + .11 * k) * (.35 + .65 * sin(q * 3.1416)); vU = position.xy; vS = q * 5. + at.y * 50.;
  vA = smoothstep(0., .22, k) * smoothstep(1., .6, k) * smoothstep(3., 9., -v.z) * smoothstep(70., 30., -v.z); gl_Position = projectionMatrix * v; }`;
  const UP_FS = 'uniform vec3 uC; varying vec2 vU; varying float vA, vS; void main(){ float c = max(0., 1. - vU.x * vU.x), k = c * c * pow(max(0., 1. - vU.y * vU.y), 1.2) * (.45 + .55 * sin(vS) * sin(vS * 1.7 + 1.)); /* (past the edge on a pixel it only touches: never below 0) */ if (!(vA * k > .01)) discard; gl_FragColor = vec4(uC, vA * k * .26);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
  const upM = () => gk('upM', () => new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uC: { value: lin('#d8cdb2') }, uMid: { value: new THREE.Vector2() } }, vertexShader: UP_VS, fragmentShader: UP_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  function streaks(w, A) {
    w.deferred.push((grp) => {
      const P = [], Y = []; for (let j = 0; j < A.D; j++) for (let i = 0; i < A.W; i++) { const x = i + 0.5, z = j + 0.5; if (A.h(x, z) !== null || hsh(i, j, 150) > 0.5) continue; let y = null; for (const [a, b] of [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3], [2.3, 0], [-2.3, 0], [0, 2.3], [0, -2.3]]) { const h = A.h(x + a, z + b); if (h !== null) { y = h; break; } } if (y === null) continue; P.push(x + hsh(i, j, 151) - 0.5, hsh(j, i, 152), z + hsh(i, j, 153) - 0.5, 0.5 + 0.35 * hsh(i, j, 154)); Y.push(y); }
      if (!P.length) return; const g = new THREE.InstancedBufferGeometry(); { const p = [], ix = []; for (let i = 0; i < UPN; i++) { const y = i / (UPN - 1) * 2 - 1; p.push(-1, y, 0, 1, y, 0); if (i) { const b = i * 2; ix.push(b - 2, b - 1, b + 1, b - 2, b + 1, b); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); } g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute('lv', new THREE.InstancedBufferAttribute(new Float32Array(Y), 1)); g.instanceCount = Y.length; const m = new THREE.Mesh(g, upM()); m.name = 'twUp'; m.frustumCulled = false; m.renderOrder = 6; m.castShadow = m.receiveShadow = false; m.userData.noAudit = true; m.onBeforeRender = () => { const u = upM().uniforms; u.uT.value = now() % 3600; u.uMid.value.set(A.W / 2, A.D / 2); }; grp.add(m);
    });
  }

  // ================================================================ the updraft (the field's one device)
  // Under the ground that hangs here the wind blows up. Whoever falls LIFT.y m deep is taken by it: along under everything (the bellies all
  // end above a head there) to an open column beside firm ground, up it, over the edge and down on that ground. Which ground: the one the
  // fall, or the keys, were heading for. The ways - a column with nothing in it, a spot with the sky over it and room about it, the arc
  // between - are looked up once for a place (w.updraft.ways) and every one of them is clear from end to end, so that nobody can be
  // carried into a wall or a floor. At the top of the throw who steers is let go, in free flight; who does not is set down. The second
  // throw within AGAIN s sets you down in any case. Nobody is hurt by it. Foes that a blow sent over the edge come back the same way
  const LIFT = (TW.LIFT = { y: -7, v: 15, edge: 1.5, hop: 3.6, g: 22, again: 6 });
  function updraft(w, A) {
    const U0 = (w.updraft = { y: LIFT.y, ways: null, A }), vr = Math.sqrt(2 * LIFT.g * LIFT.hop), T2 = (vr + Math.sqrt(vr * vr + 2 * LIFT.g * LIFT.edge)) / LIFT.g;
    // the arc out of the column and down: its place at u (0..1) of its time
    U0.arc = (q, u, out) => { const t = u * T2, e = u * u * (3 - 2 * u); out.set(lerp(q[3], q[0], e), q[1] + LIFT.edge + vr * t - LIFT.g / 2 * t * t, lerp(q[4], q[2], e)); return out; };
    U0.look = () => {
      if (U0.ways) return U0.ways; const M = w.reachMask, L = [], off = [], p = V(0, 0, 0), E = w.exits || []; for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) { const d = Math.hypot(a, b); if (d > 1.4 && d < 6.3) off.push([a, b, d]); } off.sort((a, b) => a[2] - b[2]);
      const col = new Map(), free = (x, z, top) => { const k = Math.round(x * 2) * 4096 + Math.round(z * 2); let v = col.get(k); if (v === undefined) { let t = 60; for (const c of w.query(x - 0.75, -12, z - 0.75, x + 0.75, 60, z + 0.75)) if (!c.ghost) t = Math.min(t, c.y0); col.set(k, v = t); } return v > top; };
      for (let i = 0; i < w.nf.length; i++) {
        if (w.nb[i] || (M && !M[i])) continue; const c = i % w.N, x = c % w.Wn - w.xo + 0.5, z = ((c / w.Wn) | 0) - w.zo + 0.5, y = w.nf[i]; if (A.h(x, z) === null || Math.abs(A.h(x, z) - y) > 0.1 || ((Math.floor(x) + Math.floor(z)) & 1)) continue; if (z < 3 || z > w.D - 3) continue;
        if (!A.whole(x + 1, z) || !A.whole(x - 1, z) || !A.whole(x, z + 1) || !A.whole(x, z - 1)) continue; if (!w.boxFree(x - 0.7, y + 0.05, z - 0.7, x + 0.7, y + 11, z + 0.7)) continue;
        for (const [a, b] of off) { const gx = x + a, gz = z + b; if (gx < 1 || gz < 1 || gx > w.W - 1 || gz > w.D - 1 || A.h(gx, gz) !== null || !free(gx, gz, y + 9)) continue; const q = [x, y, z, gx, gz, 0]; let ok = true; for (let s = 1; s <= 24 && ok; s++) { U0.arc(q, s / 24, p); if (!w.boxFree(p.x - 0.45, p.y + 0.06, p.z - 0.45, p.x + 0.45, p.y + 1.95, p.z + 0.45)) ok = false; } if (!ok) continue; if (w.boxFree(x - 1.3, y + 0.05, z - 1.3, x + 1.3, y + 3.2, z + 1.3)) q[5] = 1; L.push(q); break; }
      }
      void E; return (U0.ways = L);
    };
    U0.find = (p, dx, dz, wide) => { const SH = G.Shrine, st = SH && SH.st && SH.st.w === w && SH.st.fence && SH.st.fence.up && SH._inSq(SH.st, p.x, p.z, -2) ? SH.st : null; /* (out of a trial's square: back into it, if there is a way) */ let best = null, bc = 1e9; for (const q of U0.look()) { if (wide && !q[5]) continue; const a = Math.hypot(q[3] - p.x, q[4] - p.z), b = Math.hypot(q[0] - p.x - dx * 8, q[2] - p.z - dz * 8), c = a + b * 0.7 + (st && !SH._inSq(st, q[0], q[2], 1) ? 200 : 0); if (c < bc) { bc = c; best = q; } } return best || (wide ? U0.find(p, dx, dz, false) : null); };
    // b: the one that falls (a body with pos and vel); dx, dz: where it is heading
    U0.take = (b, dx, dz, wide) => { const q = U0.find(b.pos, dx, dz, wide); if (!q) return null; const t = now(), s = b.updraft, again = s && t - s.at < LIFT.again ? s.n + 1 : 1, d = Math.hypot(q[3] - b.pos.x, q[4] - b.pos.z), vh = Math.hypot(b.vel.x, b.vel.z), k = vh > 12 ? 12 / vh : 1; return (b.updraft = { on: true, at: t, n: again, q, ph: 0, t: 0, T: cl(d / 15, 0.34, 1.6), x: b.pos.x, y: Math.min(b.pos.y, LIFT.y), z: b.pos.z, vx: b.vel.x * k, vy: cl(b.vel.y, -16, 0), vz: b.vel.z * k }); };
    // one step of it; true while it has hold of the body. steer: it may be let go at the top
    U0.carry = (b, dt, steer) => {
      const s = b.updraft; if (!s || !s.on) return false; const q = s.q, p = b.pos, ox = p.x, oy = p.y, oz = p.z; let left = dt;
      if (s.ph === 0) { s.t += left; const u = Math.min(1, s.t / s.T), a = u * u * u - 2 * u * u + u, e = u * u * (3 - 2 * u), g = u * u * u - u * u; p.set(s.x + (q[3] - s.x) * e + s.vx * s.T * a, 0, s.z + (q[4] - s.z) * e + s.vz * s.T * a); p.y = Math.min(LIFT.y, s.y * (1 - e) + (LIFT.y - 0.4) * e + s.vy * s.T * a + LIFT.v * s.T * g); left = s.t - s.T; if (left < 0) left = 0; else { s.ph = 1; p.x = q[3]; p.z = q[4]; } }
      if (s.ph === 1 && left > 0) { const top = q[1] + LIFT.edge, v = lerp(vr, LIFT.v + 2, cl((top - p.y) / 9, 0, 1)); p.y += v * left; left = 0; if (p.y >= top) { left = (p.y - top) / v; s.ph = 2; s.t = 0; } }
      if (s.ph === 2) { s.t += left; const u = s.t / T2; U0.arc(q, Math.min(1, u), p); if (u >= 1) { p.y = q[1] + 0.02; b.vel.set(0, -4, 0); s.on = false; s.at = now(); b.grounded = true; return false; }
        if (steer && s.n < 2 && s.t * LIFT.g > vr) { const e = 6 * u * (1 - u) / T2; b.vel.set((q[0] - q[3]) * e, vr - LIFT.g * s.t, (q[2] - q[4]) * e); s.on = false; s.at = now(); return false; } }
      if (dt > 0) b.vel.set((p.x - ox) / dt, (p.y - oy) / dt, (p.z - oz) / dt); return true;
    };
    // ---- the player (player.js update): taken, carried. True: the step is done
    U0.player = (P, dt, wx, wz) => {
      let s = P.updraft; if (s && s.on && s.w !== w) s.on = false;
      if (!(s && s.on)) { if (!(P.pos.y < LIFT.y) || P.dead || P.liftVy != null) return false; const l = Math.hypot(P.vel.x, P.vel.z); let dx = wx, dz = wz; if (!(Math.hypot(wx, wz) > 0.1)) { dx = l > 1 ? P.vel.x / l * 0.6 : 0; dz = l > 1 ? P.vel.z / l * 0.6 : 0; } s = U0.take(P, dx, dz); if (!s) return false; Object.defineProperty(s, 'w', { value: w, enumerable: false }); P.grapple.state = 'none'; P.pileState = null; P.mantle = null; P.sliding = false; if (G.Para && G.Para.J) G.Para.J.burst = null; P.jet = 0; P.jumpBuf = 0; G.sfx.whoosh(0.9, 1.3); G.sfx.wind && G.sfx.wind(1.2); }
      P.grounded = false; P.coyote = 0; P.jumps = 1; const ph = s.ph, on = U0.carry(P, dt, Math.hypot(wx, wz) > 0.1); if (ph === 0 && s.ph > 0) { G.sfx.whoosh(1, 0.8); P.fovKick = Math.max(P.fovKick || 0, 6); }
      if (G.fx && Math.random() < dt * 50) { const a = Math.random() * TAU, r = 0.6 + Math.random() * 1.2; G.fx.norm.spawn(P.pos.x + Math.cos(a) * r, P.pos.y + Math.random() * 2, P.pos.z + Math.sin(a) * r, -Math.sin(a) * 3, P.vel.y * 0.8 + 3, Math.cos(a) * 3, 0.5, 0.05, 0.02, 0.8, 0.76, 0.66, 0.6, 0, 0); }
      return on || !P.grounded ? on : true;
    };
    // ---- a foe a blow threw off (enemies.js physics)
    U0.foe = (e, dt) => { let s = e.updraft; if (!(s && s.on)) { if (!(e.pos.y < LIFT.y)) return false; s = U0.take(e, 0, 0, e.radius > 0.6); if (!s) return false; s.n = 9; e.attackState = null; G.sfx.whoosh(0.5, 1.2); } if (e.st) e.st.stun = Math.max(e.st.stun || 0, 0.25); e.grounded = false; e.kbT = 0; if (!U0.carry(e, dt, false)) { e.vel.set(0, 0, 0); e.grounded = true; e._lastGY = e.pos.y; } return true; };
    return U0;
  }

  // ================================================================ the area
  // A town torn up and held in the air: a street's end before the gates, another where one comes in, between them three by three pieces of it,
  // each at its own height, what fell across from one to the next. Three ways of it: a street that runs through the middle (street), a
  // small piece high in the middle of eight (ring), one that winds up round the middle (spiral)
  TW.LAYOUTS = ['street', 'ring', 'spiral'];
  const LOWK = ['road', 'park', 'deck'], GRADE = 0.41;
  function plan(rng, layout, W, D) {
    const r = rng.fork('plan'), k0 = r.range(0, 60), S = [], P = { S, blocks: [], links: [], keep: [] }, cx = W / 2, add = (s) => (S.push(s), s), sides = [r.chance(0.5) ? 1 : -1, r.chance(0.5) ? 1 : -1, r.chance(0.5) ? 1 : -1];
    const strip = (z0, z1) => (x, z) => (z > z0 && z < z1 ? ROAD : CONC);
    const north = add({ id: 'north', y: 0, side: 'road', box: [0, 0, W, 18], f: (x, z) => Math.min(15.2 - z + 0.9 * wob(x, z, k0), x - 2.4 + wob(z, x, k0 + 3), W - 2.4 - x + wob(z, x, k0 + 5)), top: (x, z) => (z < 3.2 ? CONC : z < 11.5 ? ROAD : CONC), cx, cz: 8 });
    const south = add({ id: 'south', y: 0, side: 'road', box: [0, D - 17, W, D], f: (x, z) => Math.min(z - (D - 13.4) + 0.9 * wob(x, z, k0 + 9), x - 12.5 + wob(z, x, k0 + 7), W - 12.5 - x + wob(z, x, k0 + 8)), top: strip(D - 9.5, D - 2.6), cx, cz: D - 7 });
    // ---- how high each lies (rows from the north)
    const q = (v) => Math.round(v * 4) / 4; let Y;
    if (layout === 'street') Y = [[q(r.range(1, 2.75)), q(r.range(0, 0.75)), q(r.range(1, 2.75))], [q(r.range(1.5, 3.25)), q(r.range(0.5, 1.25)), q(r.range(1.5, 3.25))], [q(r.range(0.75, 2.5)), q(r.range(0, 0.75)), q(r.range(0.75, 2.5))]];
    else if (layout === 'ring') Y = [[q(r.range(0.75, 2.25)), q(r.range(0.25, 1)), q(r.range(0.75, 2.25))], [q(r.range(1.75, 3)), q(r.range(3.25, 3.75)), q(r.range(1.75, 3))], [q(r.range(0.75, 2.25)), q(r.range(0.25, 1)), q(r.range(0.75, 2.25))]];
    else { const s = r.chance(0.5), a = [0.5, 1.0, 1.75, 2.75, 3.5, 2.5, 2.0, 1.25].map((v) => q(v + r.range(-0.2, 0.2))), o = [[2, 1], [2, 0], [1, 0], [0, 0], [0, 1], [0, 2], [1, 2], [2, 2]]; a[3] = Math.min(a[3], 2.75); a[4] = Math.min(a[4], 2.5); Y = [[0, 0, 0], [0, q(r.range(1.75, 2.5)), 0], [0, 0, 0]]; o.forEach(([j, i], n) => { Y[j][s ? 2 - i : i] = a[n]; }); }
    // ---- what each was
    const outer = r.shuffle(['house', 'house2', 'gas', 'barn', 'yard', r.chance(0.5) ? 'house' : 'house2']), low = r.shuffle(LOWK.slice()); let io = 0;
    const X0 = [[4, 27], [32.5, 55.5], [61, 84]], Z0 = [[19.6, 36.4], [41.8, 58.6], [63.9, 80.4]];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const small = layout === 'ring' && i === 1 && j === 1, dx = i === 1 ? r.range(-0.7, 0.7) : r.range(-0.5, 0.5), dz = r.range(-0.25, 0.25), x0 = X0[i][0] + dx + (small ? 4 : 0), x1 = X0[i][1] + dx - (small ? 4 : 0), z0 = Z0[j][0] + dz, z1 = Z0[j][1] + dz, kind = i === 1 ? (layout === 'street' ? 'road' : small ? 'park' : low[j % 3]) : outer[io++], sd = sides[i], x = (x0 + x1) / 2, z = (z0 + z1) / 2, k = k0 + 11 + i * 7 + j * 3;
      const top = { road: (a) => (Math.abs(a - x) < 3.9 ? ROAD : Math.abs(a - x) < 6.1 ? CONC : GRASS), deck: (a) => (Math.abs(a - x) < 7.2 ? ROAD : CONC), park: (a, b) => (Math.abs(a - x) < 1.3 || Math.abs(b - z) < 1.2 ? CONC : GRASS), gas: () => CONC, yard: (a, b) => (nz2(a * 0.12 + k, b * 0.12) > 0.3 ? SOIL : CONC), barn: (a, b) => (nz2(a * 0.16 + k, b * 0.16) > 0.05 ? SOIL : GRASS), house: (a, b) => (Math.abs(a - (x - sd * 7)) < 1.7 ? CONC : nz2(a * 0.2 + k, b * 0.2) > 0.5 ? SOIL : GRASS) }[kind === 'house2' ? 'house' : kind];
      const s = add({ id: kind + i + j, y: Y[j][i], side: { road: 'road', deck: 'deck', gas: 'conc', yard: 'conc' }[kind] || 'soil', box: [x0 - 2, z0 - 2, x1 + 2, z1 + 2], f: slabF(x0, z0, x1, z1, k, kind === 'deck' ? 0.55 : 0.95, kind === 'deck' ? 0.4 : 2.2), top }); P.blocks.push(Object.assign(s, { kind, sd, i, j, cx: x, cz: z, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, small }));
    }
    // ---- from one to the next
    const B = (i, j) => P.blocks[j * 3 + i], E = [], edge = (a, b, ax, c) => { if (Math.abs(a.y - b.y) <= 3.3) E.push({ a, b, ax, c }); };
    for (let i = 0; i < 3; i++) { const c = (b) => b.cx - sides[i] * (b.small ? 0 : 6.6), m = i === 1 && layout === 'street' ? cx : i === 1 ? cx + (r.chance(0.5) ? 1 : -1) * r.range(0, 2) : c(B(i, 1)); edge(north, B(i, 0), 'z', m); edge(B(i, 0), B(i, 1), 'z', m); edge(B(i, 1), B(i, 2), 'z', m); edge(B(i, 2), south, 'z', cl(m, 16.5, W - 16.5)); }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) { const s = (i + j) % 2 ? 1 : -1; edge(B(i, j), B(i + 1, j), 'x', (B(i, j).cz + B(i + 1, j).cz) / 2 + s * 6.1); }
    // (a few of them gone: every piece keeps two, and all hang together)
    const whole1 = (L) => { const seen = new Set([north]), st = [north]; while (st.length) { const a = st.pop(); for (const e of L) { const b = e.a === a ? e.b : e.b === a ? e.a : null; if (b && !seen.has(b)) { seen.add(b); st.push(b); } } } return seen.size === S.length && P.blocks.every((b) => L.filter((e) => e.a === b || e.b === b).length >= 2); };
    let L = E; if (layout !== 'street' || true) { let gone = 0; for (const e of r.shuffle(E.slice())) { if (gone >= 4) break; if (layout === 'street' && e.ax === 'z' && e.a.i !== 0 && e.a.i !== 2 && e.b.i === 1) continue; const M = L.filter((v) => v !== e); if (whole1(M)) { L = M; gone++; } } }
    for (const e of L) {
      const { a, b, ax, c } = e, at = (s, u) => (ax === 'x' ? s.f(u, c) : s.f(c, u)); const firm = (s, from, dir) => { let u = from; for (let n = 0; n < 200 && at(s, u) > 0; n++) u += dir * 0.25; return u; };
      const mid = (s) => (ax === 'x' ? s.cx : s.cz), pa = firm(a, mid(a), 1), pb = firm(b, mid(b), -1), dh = Math.abs(a.y - b.y), need = dh ? dh / GRADE + LET + 0.3 : 0, hiA = a.y >= b.y, have = pb - pa; let u0 = pa - 1.3, u1 = pb + 1.3; const more = Math.max(0, need - (u1 - u0)); if (hiA) u1 += more; else u0 -= more;
      const wide = a.kind === 'road' && b.kind === 'road' || (layout === 'street' && ax === 'z' && (a.kind === 'road' || b.kind === 'road')), st = wide ? 'road' : dh > 0.9 ? r.pick(['truss', 'planks', 'truss', 'road']) : r.pick(['truss', 'planks', 'board', 'box', 'road']), hw = wide ? 3.1 : st === 'planks' ? 1.5 : st === 'box' ? 1.5 : st === 'board' ? 1.9 : st === 'road' ? (ax === 'x' ? 1.9 : 2.3) : 1.6, l = u1 - u0;
      const q1 = { ax, u0, u1, c, hw, h0: a.y, h1: b.y, st, rail: st === 'truss' ? [[-1, (pa - u0) / l + 0.02, 1 - (u1 - pb) / l - 0.02], [1, (pa - u0) / l + 0.02, 1 - (u1 - pb) / l - 0.02]] : [] }; void have; P.links.push(q1);
      const m = 2.2, v0 = c - hw - 0.7, v1 = c + hw + 0.7; P.keep.push(ax === 'x' ? [u0 - m, v0, u1 + m, v1] : [v0, u0 - m, v1, u1 + m]);
    }
    return P;
  }

  function genTwister(area, seed, extraChests, gateN, kind) {
    hooks();
    const rng = new G.RNG(seed), layout = F.pickLayout(rng, 'twister', TW.LAYOUTS), W = 88, D = 98 + rng.int(0, 3), gxs = LG.gateXs(W, gateN || 1);
    const w = new G.World(W, D, 'twister'); mats(w); const K = kit(w);
    w._fmask = new Uint8Array(W * D).fill(1); w._floorDone = {}; w.platTops = []; w._dressed = true; w.layout = layout; w.navLayers = 2; w.noRim = true; w.noGround = true; w.killY = KILL;
    const occ = H.Occ(W, D); FB.reserve(occ, W, D, gateN);
    const P = plan(rng, layout, W, D); w.twPlan = P; bounds(w, rng, W, D, gxs, { gates: gateN, sw: 31, nw: 41.2 });
    const A = land(w, W, D, P.S); w.twLand = A;
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (!A.whole(x + 0.5, z + 0.5)) occ.mark(x, z, x + 1, z + 1, 2);
    for (const q of P.links) link(w, A, q); for (const q of P.keep) occ.mark(...q, 2);
    for (const b of P.blocks) fill(w, rng.fork('b' + b.id), occ, A, b, gxs);
    between(w, rng.fork('between'), occ, A, P, { W, D, layout, gxs });
    w.thinWalls = true; updraft(w, A); streaks(w, A); whirl(w, W, D); K.flush();
    w.fireRects = w.fireRects || [];
    if (G.Fields) G.Fields.place(w, rng, occ, W, D, area);
    if (G.Graves) G.Graves.scatter(w, rng, occ, W, D, 1);
    H.placeChests(w, rng, occ, LG.chestCount(rng, area, kind, extraChests), area);
    w.miniSlots = [-6, -2, 2].map((dx) => ({ x: W / 2 + dx, y: 1.15, z: 12, face: 1 })); w.miniHeal = V(W / 2 + 6, 0, 12);
    w.spawn = { x: W / 2, y: 0, z: D - 4.5, yaw: 0 };
    spawnOnGround(w, A);
    return w;
  }
  // foes come in on firm ground, a step from its edge, clear of what stands on it
  // (not in a house, whose doors let the tallest neither out nor in; and the ways go round a house rather than through its doors, too low for those)
  function spawnOnGround(ww, A) {
    const inn = ((A && ww.twPlan && ww.twPlan.blocks) || []).filter((b) => b.house).map((b) => b.house), low = (x, y, z) => inn.some((h) => Math.abs(x - h.x) < h.hw + 0.6 && Math.abs(z - h.z) < h.hd + 0.6 && y > h.y - 0.4 && y < h.y + 2.4), up = (x, y, z) => inn.some((h) => Math.abs(x - h.x) < h.hw + 0.6 && Math.abs(z - h.z) < h.hd + 0.6 && y > h.y - 0.4);
    if (inn.length) ww.penOf = (x, y, z) => (low(x, y, z) ? 4 : 0);
    const R = 0.5, ok = (w, x, y, z) => w.boxFree(x - R, y + 0.5, z - R, x + R, y + 1.9, z + R) && Math.abs(w.floorBelow(x, y + 0.5, z) - y) < 0.2 && (!A || (A.whole(x + 1.1, z) && A.whole(x - 1.1, z) && A.whole(x, z + 1.1) && A.whole(x, z - 1.1))), base = ww.randomOpenCell;
    ww.randomOpenCell = function (rng, filter) { return base.call(this, rng, (x, z, i) => (!filter || filter(x, z, i)) && this.nf[i] > -2 && !up(x, this.nf[i], z) && ok(this, x, this.nf[i], z)); };
    ww.spawnClear = (x, y, z) => !up(x, y, z) && ok(ww, x, y, z);
  }
  // ---- what stands on a piece: its one big thing, and what goes with it
  function fill(w, r, occ, A, b, gxs) {
    const { cx, cz, y, sd, kind } = b, K = kit(w), mk = (x0, z0, x1, z1) => occ.mark(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)), seed = Math.round(cx * 7 + cz * 13 + r.int(0, 40)), ok = (x, z, a, c) => occ.free(x - a, z - c, x + a, z + c), lampAt = (x, z, q) => { if (!ok(x, z, 0.5, 0.5)) return; street(w, x, z, y, q); mk(x - 0.5, z - 0.5, x + 0.5, z + 0.5); };
    if (kind === 'house' || kind === 'house2' || kind === 'barn') {
      const two = kind === 'house2', hw = two ? 5.2 : 4.8, hd = 3.5, hx = Math.round(cx + sd * 3.0), hz = Math.floor(cz) + 0.5; house(w, hx, hz, y, hw, hd, -sd, seed, two, kind === 'barn'); mk(hx - hw - 0.6, hz - hd - 1.7, hx + hw + 0.6, hz + hd + 1.7); if (two) w.platTops.push({ x0: hx - hw + 0.3, x1: hx + hw - 0.3, z0: hz - hd + 1.9, z1: hz + hd - 0.3, y: y + 3.25, cx: hx, cz: hz + 0.9 });
      b.house = { x: hx, z: hz, y, hw, hd, two, door: hx + sd * hw * 0.18 }; lampAt(cx - sd * 3.1, cz + (r.chance(0.5) ? 1 : -1) * 6.0, sd > 0 ? 3 : 1);
      for (const e of [-1, 1]) { const fx = cx + sd * (b.hx - 1.7), a = cz + e * 1.0, c = cz + e * (b.hz - 2.4); if (kind !== 'barn' && A.h(fx, c) !== null && ok(fx, (a + c) / 2, 0.2, Math.abs(c - a) / 2)) { fence(w, 'z', fx, Math.min(a, c), Math.max(a, c), y, kind === 'house'); mk(fx - 0.3, a, fx + 0.3, c); } }
    } else if (kind === 'gas') {
      const gx = cx - sd * 0.6; pumps(w, gx, cz + 0.4, y, 1, 9); mk(gx - 1.4, cz - 4.8, gx + 1.4, cz + 5.6); const hx = cx + sd * 7.6; wallShop(w, hx, cz, y, 2.6, 3.6, -sd, seed); mk(hx - 3.2, cz - 4.2, hx + 3.2, cz + 4.2); b.house = { x: hx, z: cz, y, hw: 2.6, hd: 3.6, shop: true };
    } else if (kind === 'yard') {
      const C = [[0.20, 0.34, 0.46], [0.60, 0.26, 0.14], [0.28, 0.42, 0.30], [0.66, 0.54, 0.24]], X = cx + sd * 6.4; crateBox(w, X, cz - 0.6, y, 0, 7, 'box', C[seed % 4], seed); mk(X - 1.9, cz - 4.6, X + 1.9, cz + 3.4); crateBox(w, X - sd * 4.9, cz + 2.9, y, 1, 6.5, 'box', C[(seed + 1) % 4], seed + 3); mk(X - sd * 4.9 - 3.8, cz + 1.2, X - sd * 4.9 + 3.8, cz + 4.6); if (ok(cx - sd * 0.6, cz - 1.9, 1.2, 2.5)) { crateBox(w, cx - sd * 0.6, cz - 1.8, y, 0, 5, 'truck', C[(seed + 2) % 4], seed + 5); mk(cx - sd * 0.6 - 1.9, cz - 4.7, cx - sd * 0.6 + 1.9, cz + 1.1); } lampAt(cx + sd * 9.2, cz + 5.6, sd > 0 ? 3 : 1);
    } else if (kind === 'road') {
      K.draw(() => { for (let z = cz - b.hz + 1.4; z < cz + b.hz - 2; z += 3.1) line(K, cx - 0.08, z, cx + 0.08, z + 1.7, y, [1.25, 1.02, 0.42]); for (const s of [-1, 1]) line(K, cx + s * 3.45, cz - b.hz + 1.2, cx + s * 3.55, cz + b.hz - 1.2, y, [1.1, 1.08, 1.0]); });
      for (const s of [-1, 1]) { K.draw(() => K.box('twConc', cx + s * 3.9 - 0.12, y - 0.05, cz - b.hz + 1.6, cx + s * 3.9 + 0.12, y + 0.09, cz + b.hz - 1.6, { c: [1, 1, 0.98], g: 0 })); lampAt(cx + s * 4.9, cz + s * 5.2, s > 0 ? 3 : 1); } const s = r.chance(0.5) ? 1 : -1, zz = cz - s * 2.4, bx = cx + s * 9.0; if (Math.abs(bx - W2(gxs, zz)) > 4 && ok(bx, zz, 0.6, 2.6)) { wirePole(w, cx + s * 8.6, zz, y, 0, 7.5); mk(cx + s * 8.6 - 0.5, zz - 0.5, cx + s * 8.6 + 0.5, zz + 0.5); }
    } else if (kind === 'deck') {
      K.draw(() => { for (let x = cx - 6; x < cx + 5; x += 3.1) line(K, x, cz - 0.08, x + 1.7, cz + 0.08, y, [1.15, 1.12, 1.05]); for (const s of [-1, 1]) line(K, cx - b.hx + 1, cz + s * 5.4, cx + b.hx - 1, cz + s * 5.5, y, [1.25, 1.02, 0.42]); });
      for (const s of [-1, 1]) for (const u of [-7.4, -2.6, 2.6, 7.4]) { const x = cx + u, z = cz + s * (b.hz - 1.2); if (A.whole(x - 1.8, z + s * 0.3) && A.whole(x + 1.8, z + s * 0.3) && ok(x, z, 1.9, 0.1)) { barrier(w, x, z, y, 0, 3.6); mk(x - 2, z - 0.4, x + 2, z + 0.4); } } for (const s of [-1, 1]) lampAt(cx + s * 5.2, cz + s * (b.hz - 2.6), s > 0 ? 2 : 0);
    } else {
      if (b.small) { lampAt(cx + 2.6, cz - 2.6, 3); if (ok(cx - 3.6, cz + 2.9, 1.2, 0.7)) { skip(w, cx - 3.6, cz + 2.9, y, 0); mk(cx - 4.7, cz + 2, cx - 2.5, cz + 3.7); } return; }
      const s = sd; if (ok(cx + s * 6, cz - 3.2, 2.2, 1.3)) { swing(w, cx + s * 6, cz - 3.2, y, 0); mk(cx + s * 6 - 2.4, cz - 4.6, cx + s * 6 + 2.4, cz - 1.8); } lampAt(cx + s * 2.2, cz + 2.2, 1); lampAt(cx - s * 2.2, cz - 2.2, 3); if (ok(cx - s * 6, cz + 3.6, 0.6, 2.4)) { log(w, cx - s * 6, cz + 3.2, y, 0, 4.2); mk(cx - s * 6 - 0.8, cz + 0.8, cx - s * 6 + 0.8, cz + 5.8); }
    }
  }
  const W2 = (g, z) => g[0] * 0 - 99 + z * 0;
  // the shop of a filling station: three walls, its front open under a sign
  function wallShop(w, x, z, y, hw, hd, f, seed) {
    const K = kit(w), x0 = x - hw, x1 = x + hw, z0 = z - hd, z1 = z + hd, hB = 3.1, mk = 'twConc', col = [0.96, 0.92, 0.84], o = { im: 'twPaint', inn: [0.84, 0.86, 0.80], trim: [0.72, 0.2, 0.14] }, fx = f > 0 ? x1 : x0, bxk = f > 0 ? x0 : x1;
    wall(w, 'x', z0, x0, x1, y, hB, -1, mk, col, [], o); wall(w, 'x', z1, x0, x1, y, hB, 1, mk, col, [], o); wall(w, 'z', bxk, z0, z1, y, hB, -f, mk, col, [[z - 2.6, z - 1.3, 0, 2.4, 1]], o); wall(w, 'z', fx, z0, z1, y, hB, f, mk, col, [[z - 1.2, z + 1.2, 0, 2.5, 1], [z - 3.2, z - 1.6, 0.8, 2.4], [z + 1.6, z + 3.2, 0.8, 2.4]], o);
    both(w, 'twRoof', x0 - 0.3, y + hB, z0 - 0.3, x1 + 0.3, y + hB + 0.3, z1 + 0.3, { c: [0.6, 0.58, 0.56], g: 0 }); K.shade(x, z, 4.4, 0.72, y + hB); K.draw(() => { K.box('twPaint', x0 - 0.34, y + hB + 0.02, z0 - 0.34, x1 + 0.34, y + hB + 0.24, z1 + 0.34, { c: [0.72, 0.13, 0.08], g: 0, sk: 'tb' }); K.box('twConc', x0 + TH, y - 0.05, z0 + TH, x1 - TH, y + 0.014, z1 - TH, { c: [1.15, 1.12, 1.05], uv: 3, g: 0, sk: 'bnsew' }); });
    const T = at(w, x, y, z, f > 0 ? 1 : 3); K.draw(() => { T.box('twSteel', -2.2, hB + 0.3, hw - 0.1, 2.2, hB + 1.5, hw + 0.1, [0.6, 0.6, 0.58]); T.sign(9, -2.1, hB + 0.36, 2.1, hB + 1.44, hw + 0.115, 1.1); });
    furn.counter(w, x - f * 0.9, z + 1.9, y, f > 0 ? 1 : 3, 2.6); furn.shelf(w, x - f * 1.0, z1 - 0.4, y, 2); furn.fridge(w, x + f * 1.2, z0 + 0.55, y, 0, [0.8, 0.84, 0.86]); furn.fridge(w, x + f * 0.35, z0 + 0.55, y, 0, [0.72, 0.2, 0.16]);
    K.emit(x, y + 2.6, z, SKYL, 1.0, 5); lamp(w, x, y + 2.7, z, 7, 10, '#dce4e0');
  }
  function litter(w, n, W, D, hOf) {
    const K = kit(w); K.draw(() => { for (let i = 0; i < n; i++) { const x = 2 + hsh(i, 5, 81) * (W - 4), z = 1.5 + hsh(7, i, 82) * (D - 4), h = hOf(x, z), q = hsh(i, 9, 83); if (h === null || NA(x * 0.2, z * 0.2) < 0.42) continue; const a = q < 0.4 ? [0.05, 0.015, 0.3 + 0.5 * hsh(i, 4, 84)] : q < 0.75 ? [0.13, 0.02, 0.16] : [0.1, 0.06, 0.08]; K.box(q < 0.4 ? 'twWood' : q < 0.75 ? 'twRoof' : 'twBrick', -a[0], -a[1], -a[2], a[0], a[1], a[2], { c: mul([0.9, 0.86, 0.8], 0.7 + 0.5 * hsh(i, 3, 84)), uv: 2, g: 0, st: 3 }, MM(x, h + a[1] + 0.005, z, 0, i, (hsh(i, 2, 86) - 0.5) * 0.06)); } });
  }
  // ---- what stands between, on all of it: cars, walls of the road, bins, bales, trees, what breaks
  function between(w, rng, occ, A, P, o) {
    const { W, D, gxs } = o, PR = G.Props, sdv = (x, z) => Math.round(x * 13 + z * 29);
    const spot = (x0, z0, x1, z1, g) => { if (!occ.free(x0 - g, z0 - g, x1 + g, z1 + g)) return null; let v = null; for (let i = 0; i <= 3; i++) for (let j = 0; j <= 3; j++) { const h = A.h(lerp(x0, x1, i / 3), lerp(z0, z1, j / 3)); if (h === null || (v !== null && h !== v)) return null; v = h; } return v; };
    const seen = (x, z, R) => z > 16 && gxs.some((g) => Math.abs(x - lerp(W / 2, g, (D - 5 - z) / (D - 6))) < R + 1.4), kindAt = (x, z) => { const k = A.own(x, z); return k < 0 ? null : P.S[k].kind || 'street'; };
    const tries = (n, most, fn) => { let k = 0; for (let t = 0; t < n && k < most; t++) { const x = Math.round(rng.range(3, W - 3) * 2) / 2, z = Math.round(rng.range(4.5, D - 6) * 2) / 2; if (fn(x, z)) k++; } return k; };
    const put = (x, z, a, b, g, fn) => { const y = spot(x - a, z - b, x + a, z + b, g); if (y === null) return false; occ.mark(x - a, z - b, x + a, z + b); fn(y); return true; };
    // (one thing on the small piece and two before the gates and by the way in come first)
    for (const [x, z, r] of [[W / 2 - 17, 7.5, 1], [W / 2 + 17, 7, 1], [W / 2 - 15, D - 6.2, 1], [W / 2 + 16, D - 6, 1]]) put(x, z, 2.2, 1, 0.6, (y) => car(w, x, z, y, r, sdv(x, z)));
    tries(420, 12, (x, z) => { const k = kindAt(x, z); if (k === 'barn' && rng.chance(0.6)) return false; const r = k === 'road' || k === 'house' || k === 'house2' ? (rng.chance(0.8) ? 0 : 1) : rng.int(0, 1), on = rng.chance(0.18); void on; return put(x, z, r ? 2.2 : 1, r ? 1 : 2.2, 1.2, (y) => car(w, x, z, y, r + (rng.chance(0.5) ? 2 : 0), sdv(x, z))); });
    tries(300, 9, (x, z) => { const r = rng.int(0, 1), L = rng.pick([2.6, 3.6]); return put(x, z, r ? 0.35 : L / 2, r ? L / 2 : 0.35, 1.3, (y) => barrier(w, x, z, y, r, L)); });
    tries(260, 5, (x, z) => { const k = kindAt(x, z); if (!['house', 'house2', 'park', 'barn'].includes(k) || seen(x, z, 1)) return false; return put(x, z, 0.5, 0.5, 1.1, (y) => tree(w, x, z, y, rng.range(5, 7), sdv(x, z) % 37)); });
    tries(200, 5, (x, z) => (kindAt(x, z) !== 'barn' ? false : put(x, z, 0.7, 0.75, 0.9, (y) => bale(w, x, z, y, 0))));
    tries(260, 7, (x, z) => { const r = rng.int(0, 1); return put(x, z, r ? 0.65 : 1, r ? 1 : 0.65, 1.1, (y) => skip(w, x, z, y, r, rng.pick([[0.28, 0.44, 0.34], [0.50, 0.34, 0.16], [0.26, 0.34, 0.46]]))); });
    tries(200, 4, (x, z) => { const r = rng.int(0, 1); if (['gas', 'yard'].includes(kindAt(x, z))) return false; return put(x, z, r ? 2.4 : 0.7, r ? 0.7 : 2.4, 1.1, (y) => log(w, x, z, y, r, 3.6)); });
    tries(160, 2, (x, z) => (seen(x, z, 3.2) || z < 18 || z > D - 16 ? false : put(x, z, 3, 0.4, 1.0, (y) => billboard(w, x, z, y, rng.chance(0.5) ? 0 : 2, 12 + sdv(x, z) % 4))));
    tries(160, 4, (x, z) => (seen(x, z, 0.8) || z < 18 || z > D - 16 ? false : put(x, z, 0.4, 0.4, 0.8, (y) => wirePole(w, x, z, y, rng.int(0, 1), rng.range(7, 8.5)))));
    let nb = 0; tries(300, 20, (x, z) => put(x, z, 0.5, 0.5, 0.7, (y) => { const k = rng.next(); if (k < 0.58) PR.crate(w, x, z, y, rng); else if (k < 0.8 && nb < 5) { PR.barrel(w, x, z, y, rng, rng.chance(0.6)); nb++; } else PR.urn(w, x, z, y, rng); }));
    for (const s of [-1, 1]) { const x = W / 2 + s * 6.4; if (occ.free(x - 0.4, D - 9.4, x + 0.4, D - 8.6)) { street(w, x, D - 9, 0, s > 0 ? 3 : 1, 12); occ.mark(x - 0.5, D - 9.5, x + 0.5, D - 8.5); } }
    // (broken boards, tiles and glass underfoot: nobody is stopped by them)
    litter(w, 560, W, D, (x, z) => A.h(x, z));
  }
  F.gen.twister = genTwister;

  // ================================================================ the other places of a run through this field
  const flatGround = (w, W, D, rects, worn) => { const K = kit(w), c = w.addCollider(0, -14, 0, W, 0, D, { surf: 'stone' }); c.vis = true; c.noFire = true; c.mk = 'twRoad'; const US = { twGrass: 4, twRoad: 4, twConc: 3, twSoil: 4 }; K.draw(() => { for (const [mk, x0, z0, x1, z1] of rects) { const cs = worn ? 1 : 1.5, nx = Math.max(1, Math.ceil((x1 - x0) / cs)), nz = Math.max(1, Math.ceil((z1 - z0) / cs)); K.skin(mk, nx, nz, (i, j) => [lerp(x0, x1, i / nx), 0, lerp(z0, z1, j / nz)], { flip: true, uv: (i, j, x, y, z) => [x / US[mk], -z / US[mk]], c: (i, j, x, y, z) => {
      if (!worn) { const k = 1 + 0.09 * nz2(x * 0.11, z * 0.11) + 0.05 * nz2(x * 0.5 + 7, z * 0.5); return [k, k, k]; }
      const rd = mk === 'twRoad', k = (rd ? 1.38 : 1.02) * (1 + 0.20 * nz2(x * 0.09, z * 0.09) + 0.13 * nz2(x * 0.33 + 7, z * 0.33)), d = ss(0.15, 0.95, 0.35 + 0.55 * nz2(x * 0.12 + 20, z * 0.12) + 0.25 * nz2(x * 0.45, z * 0.45 + 9) + 0.5 * ss(13, 2, Math.min(x, W - x))) * (rd ? 1 : 0.3); return [k * (1 + 0.85 * d), k * (1 + 0.66 * d), k * (1 + 0.36 * d)];
    } }); } }); };
  // ---- the merchant's place and the rooms (LG.shop, LG.room: what stands in them is theirs): a yard between torn houses, the sky over it
  function roomShell(w0, rng, RW0, RD, o) {
    const gxs = LG.gateXs(RW0, o.gates || 1), K = kit(w0), c = RW0 / 2; mats(w0); w0._dressed = true;
    bounds(w0, rng, RW0, RD, gxs, { gates: o.gates, side: true }); flatGround(w0, RW0, RD, [['twConc', 0, 0, 2.6, RD], ['twConc', RW0 - 2.6, 0, RW0, RD], ['twRoad', 2.6, 0, RW0 - 2.6, RD]]);
    K.draw(() => { for (const x of [2.6, RW0 - 2.6]) K.box('twConc', x - 0.12, -0.05, 0.1, x + 0.12, 0.08, RD - 0.1, { c: [1, 1, 0.98], g: 0 }); });
    car(w0, 1.5, RD * 0.42, 0, 0, Math.round(RW0 + RD)); skip(w0, RW0 - 1.2, RD * 0.70, 0, 1); street(w0, 1.3, RD * 0.66, 0, 1, 12); street(w0, RW0 - 1.3, RD * 0.34, 0, 3, 12);
    K.draw(() => { for (const [a, b] of [[0.5, 0.44], [0.3, 0.72]]) wire(K, [0.2, 7.4, RD * a], [RW0 - 0.2, 7.8, RD * b], 1.2, 0.02, [2, 2, 2]); });
    whirl(w0, RW0, RD); K.flush();
    for (const [x, z] of [[0.28, 0.4], [0.72, 0.4], [0.5, 0.7]]) w0.addLight(RW0 * x, 5.2, RD * z, { flame: 0, emit: false, steady: true, intensity: 5, range: 15, color: '#ffe4c4', prio: 1.2 }); void c;
  }

  // ---- the way to the guardian: what is left of a street, 11 m wide, a yard for the merchant half way; at its end a wall across it, its door of
  // steel slides aside. The guardian's place: a crossing with nothing in its middle, eight piers of a road that was over it
  const GATE = 3.2, RHW = 5.5;
  F.SHELL.twister = Object.assign({}, F.SHELL.hall, {
    outdoor: true, wallH: 12, shafts: false, perim: () => ({}),
    ring(w0, rng, RW0, AD) { row(w0, 'N', 0, RW0, { doors: w0.exits.map((e) => e.x), h: 7 }); for (const s of ['W', 'E']) row(w0, s, 0, AD, { h: 6.4, each: 12 }); },
    road(w0, rng, RW0, AD, RD) {
      const cx = RW0 / 2, gz0 = AD, gz1 = AD + 3, nz = gz1 + Math.round((RD - gz1) * 0.5), K = kit(w0), xw = cx - RHW, xe = cx + RHW, xb = xw - 6, h = 7;
      row(w0, 'E', gz1, RD, { at: xe, back: RW0 - xe, h }); row(w0, 'W', gz1, nz - 5, { at: xw, back: xw, h }); row(w0, 'W', nz + 5, RD, { at: xw, back: xw, h }); row(w0, 'W', nz - 5, nz + 5, { at: xb, back: xb, h });
      row(w0, 'N', xb, xw, { at: nz - 5, back: 2.6, h }); row(w0, 'S', xb, xw, { at: nz + 5, back: 2.6, h });
      row(w0, 'S', xw - 0.2, xe + 0.2, { doors: [cx], h, open: 2.1, over: w0.arrCove ? 8.4 : 6 }); K_face4(w0, cx, RD);
      K.emit(xw - 1.5, 4.2, nz, [1, 0.94, 0.84], 1.3, 8); w0.addLight(xw - 1.6, 4.0, nz, { flame: 0, emit: false, steady: true, intensity: 11, range: 12, color: '#ffc890', prio: 1.2 });
      // the wall across, the door in it
      const dh = 4.2, HW = 11, e = GATE + 1.8, cc = [0.84, 0.82, 0.78], ST = [0.46, 0.48, 0.48];
      for (const s of [-1, 1]) stop(w0, Math.min(cx + s * GATE, cx + s * e), -1, gz0, Math.max(cx + s * GATE, cx + s * e), HW, gz1); stop(w0, cx - GATE, dh, gz0, cx + GATE, HW, gz1).navIgnore = true; w0.skyCap(cx - e, HW, gz0, cx + e, gz1);
      row(w0, 'S', 0, cx - e, { at: gz0, back: 3, h: 6.4 }); row(w0, 'S', cx + e, RW0, { at: gz0, back: 3, h: 6.4 }); row(w0, 'N', xw - 0.2, cx - e, { at: gz1, back: 2.9, h: 6.4 }); row(w0, 'N', cx + e, xe + 0.2, { at: gz1, back: 2.9, h: 6.4 });
      for (const z of [gz0 - 1.8, gz1 + 1.8]) for (const s of [-1, 1]) K.emit(cx + s * 3.6, 3, z, WARM, 1.1, 4.5);
      K.draw(() => {
        K.box('twConc', cx - e, dh, gz0 - 0.1, cx + e, HW, gz1 + 0.1, { c: cc, uv: 3, g: 0 }); K.box('twSteel', cx - e - 0.1, HW, gz0 - 0.2, cx + e + 0.1, HW + 0.2, gz1 + 0.2, { c: ST, g: 0 });
        for (const s of [-1, 1]) { const q = (a, b) => [Math.min(cx + s * a, cx + s * b), Math.max(cx + s * a, cx + s * b)], p = q(GATE, e), k = q(GATE + 0.02, GATE + 0.16); K.box('twConc', p[0], -0.1, gz0 - 0.1, p[1], dh, gz1 + 0.1, { c: cc, uv: 3, g: 0.3 }); K.box('twSteel', p[0] - 0.05, 0, gz0 - 0.18, p[1] + 0.05, 0.5, gz1 + 0.18, { c: mul(ST, 0.8), g: 0 });
          for (const z of [gz0 - 0.17, gz1 + 0.1]) { K.box('twGlow', k[0], 0.6, z, k[1], dh, z + 0.07, { c: [2.7, 1.75, 0.75], raw: true, g: 0 }); K.box('twGlow', cx - GATE - 0.16, dh, z, cx + GATE + 0.16, dh + 0.12, z + 0.07, { c: [2.7, 1.75, 0.75], raw: true, g: 0 }); } }
        for (const [z, n] of [[gz0 - 0.12, 2], [gz1 + 0.12, 0]]) { const T = at(w0, cx, 0, z, n); T.sign(8, -2.6, dh + 1.1, 2.6, dh + 4.0, 0.05, 1); T.box('twSteel', -2.72, dh + 0.98, -0.02, 2.72, dh + 4.12, 0.03, ST); }
      });
      const col = w0.addCollider(cx - GATE, 0, gz0 + 1.2, cx + GATE, dh, gz1 - 0.6, { surf: 'metal' }); col.vis = true; col.noFire = true;
      const door = { x: cx, gate: GATE, dh, z: (gz0 + gz1) / 2 + 0.3, col, k: 0, mesh: null, state: 'closed' }; col.follow = () => door.mesh; w0.slideDoor = door; w0.bossGate = { x: cx, z0: gz0, z1: gz1, w: GATE * 2, pc: null, slide: door };
      w0.deferred.push((grp) => { const g = new THREE.Group(), B = new G.Batch(), L = K.light(cx, 2, gz1 + 1), bx = (mk, ...q) => { const c = q.pop(); T0.bxm(B, I4, mk, ...q, { uv: 2, tint: tin(c, L), g: 0 }); }, n = 18; bx('twSteel', -GATE, 0, -0.34, GATE, dh, 0.34, [0.50, 0.36, 0.22]); for (let i = 0; i < n; i++) { const x = -GATE + (i + 0.2) * 2 * GATE / n; for (const s of [-1, 1]) bx('twSteel', x, 0.25, s > 0 ? 0.34 : -0.41, x + 0.2, dh - 0.2, s > 0 ? 0.41 : -0.34, [0.58, 0.42, 0.26]); } for (const s of [-1, 1]) for (const y of [0, 1.95, dh - 0.24]) bx('twSteel', -GATE, y, s > 0 ? 0.38 : -0.48, GATE, y + 0.24, s > 0 ? 0.48 : -0.38, [0.38, 0.38, 0.37]); for (const m of B.build(w0.mats, g, true, null)) m.receiveShadow = true; g.position.set(cx, 0, door.z); grp.add(g); door.mesh = g; });
      K.draw(() => { for (let z = gz1 + 3; z < RD - 5; z += 3.4) line(K, cx - 0.08, z, cx + 0.08, z + 1.8, 0, [1.25, 1.02, 0.42]); });
      // along the way, by turns, by the walls: the middle always open
      const near = (z) => Math.abs(z - nz) < 7.5; let i = 0; for (let z = RD - 12; z > gz1 + 5; z -= 6.2, i++) { const s = i % 2 ? 1 : -1, x = cx + s * (RHW - 1.2); if (near(z) && s < 0) continue; if (i % 3 === 0) street(w0, cx + s * (RHW - 0.5), z, 0, s > 0 ? 3 : 1, 12); else if (i % 3 === 1) car(w0, x, z, 0, s > 0 ? 0 : 2, i * 5 + 2); else barrier(w0, x - s * 0.1, z, 0, 1, 2.6); }
      const bx = xb + 1.25; return { nz, side: -1, stands: [-3.2, -1.2, 0.8].map((dz) => [bx, nz + dz]), heal: [bx, nz + 3.6] };
    },
    dress(w0, rng, RW0, AD) {
      const K = kit(w0), cx = RW0 / 2, D = w0.D; K.draw(() => { for (let z = AD + 10; z < D - 8; z += 11) wire(K, [cx - RHW + 0.1, 7.2, z], [cx + RHW - 0.1, 7.5, z + 3 * (hsh(z, 3, 130) - 0.5)], 0.7, 0.02, [2, 2, 2]); });
      whirl(w0, RW0, D); K.flush();
      for (const [x, z] of [[cx - 12, 22], [cx + 12, 22], [cx - 12, 50], [cx + 12, 50], [cx, 36]]) w0.addLight(x, 7, z, { flame: 0, emit: false, steady: true, intensity: 14, range: 26, color: '#ffe6c8', prio: 1.1 });
    },
    text: { sub: '— 嵐の芯へ —', icon: '🌪️', obj: '嵐の芯へ進め' },
  });
  // from the middle of the place (38, 36): [dx, dz, half its side, height]
  TW.PIERS = [[-16, -12, 0.85, 8.2], [16, -12, 0.85, 7.0], [-16, 11, 0.85, 6.6], [16, 11, 0.85, 8.6], [-7.5, -20, 0.8, 7.4], [7.5, -20, 0.8, 8.8], [-7.5, 20, 0.8, 8.4], [7.5, 20, 0.8, 7.2]];
  H.ARENA.twister = function (w0, rng, RW0, AD, cx) {
    const cz = AD / 2 - 2; for (const [dx, dz, R, h] of TW.PIERS) { pier(w0, cx + dx, cz + dz, R, h, Math.round(dx * 3 + dz * 5 + 200)); w0.bossPillars.push(V(cx + dx, 0, cz + dz)); }
    for (const [dx, dz, r, k] of [[-26, 3, 0, 1], [26, -3, 2, 3], [-13, 29, 1, 4], [14, 29.5, 3, 6], [-25, -21, 1, 9], [25, 21, 3, 11]]) car(w0, cx + dx, cz + dz, 0, r, k);
    crateBox(w0, cx - 31, cz + 16, 0, 0, 7, 'box', [0.20, 0.34, 0.46], 3); crateBox(w0, cx + 31, cz - 15, 0, 0, 7, 'box', [0.60, 0.26, 0.14], 5); for (const [dx, dz, r] of [[-25, -7, 1], [25, 7, 1], [-4, 30, 0], [4.4, 30, 0]]) barrier(w0, cx + dx, cz + dz, 0, r, 3.4);
    for (const [x, z, r] of [[1.6, 14, 1], [RW0 - 1.6, 14, 3], [1.6, 38, 1], [RW0 - 1.6, 38, 3], [1.6, 61, 1], [RW0 - 1.6, 61, 3], [cx - 8, AD - 1.4, 2], [cx + 8, AD - 1.4, 2]]) street(w0, x, z, 0, r, 13);
    // (squares where the road was mended, tar and paler; none under what is painted on it, nor over one another)
    { const M = []; for (let i = 0; i < 70 && M.length < 20; i++) { const a = 1.2 + 2.2 * hsh(i, 3, 190), b = 0.9 + 1.7 * hsh(3, i, 191), x = cx + (hsh(i, 5, 192) - 0.5) * 56, z = cz + (hsh(5, i, 193) - 0.5) * 60, far = (q, r) => Math.abs(q) > r + 0.5; if (!far(x - cx, a) || !far(z - cz, b) || (Math.abs(x - cx) < 9 + a && Math.abs(z - cz) < 9 + b) || TW.PIERS.some(([dx, dz, r]) => Math.abs(cx + dx - x) < a + r + 1.2 && Math.abs(cz + dz - z) < b + r + 1.2) || M.some((m) => Math.abs(m[0] - x) < m[2] + a + 0.3 && Math.abs(m[1] - z) < m[3] + b + 0.3)) continue; M.push([x, z, a, b, hsh(i, 7, 194)]); }
      const K = kit(w0); K.draw(() => { for (const [x, z, a, b, q] of M) line(K, x - a, z - b, x + a, z + b, 0, q < 0.5 ? [0.44, 0.43, 0.43] : mul([0.72, 0.70, 0.66], 0.8 + 0.3 * q)); const g = gk('lidG', () => new THREE.CylinderGeometry(0.42, 0.42, 0.03, 20)); for (const [dx, dz] of [[-10.5, -9], [11, 8.5], [3.2, 24], [-4, -26.5]]) K.geo('twSteel', g, MM(cx + dx, 0.005, cz + dz), [0.5, 0.42, 0.36]); }); }
    litter(w0, 300, RW0, AD, () => 0);
    const K = kit(w0); K.draw(() => { for (const s of [-1, 1]) { for (let u = 9; u < 30; u += 3.2) { line(K, cx - 0.1, cz + s * u - 0.8, cx + 0.1, cz + s * u + 0.8, 0, [1.2, 1.0, 0.42]); line(K, cx + s * u - 0.8, cz - 0.1, cx + s * u + 0.8, cz + 0.1, 0, [1.2, 1.0, 0.42]); } for (let i = -3; i <= 3; i++) { line(K, cx + i * 1.1 - 0.3, cz + s * 7.2 - 1.1, cx + i * 1.1 + 0.3, cz + s * 7.2 + 1.1, 0, [1.05, 1.04, 0.98]); line(K, cx + s * 7.2 - 1.1, cz + i * 1.1 - 0.3, cx + s * 7.2 + 1.1, cz + i * 1.1 + 0.3, 0, [1.05, 1.04, 0.98]); } } });
  };
  // a pier of the road that went over the place: a square shaft on its foot, broken off, its bars standing out
  function pier(w, x, z, R, h, seed) {
    const K = kit(w), F1 = R + 0.35; stop(w, x - F1, -0.5, z - F1, x + F1, 0.5, z + F1, 'stone'); stop(w, x - R, 0.5, z - R, x + R, h, z + R, 'stone');
    K.draw(() => { const c = [0.92, 0.90, 0.86], N = 24, sq = (a, r) => { const p = 0.22, ca = Math.cos(a), sa = Math.sin(a); return [Math.sign(ca) * Math.pow(Math.abs(ca), p) * r, Math.sign(sa) * Math.pow(Math.abs(sa), p) * r]; };
      K.box('twConc', x - F1, -0.1, z - F1, x + F1, 0.5, z + F1, { c: mul(c, 0.85), uv: 3, g: 0.2 }); const ys = [0.5, 1, 2, 3.2, h * 0.6, h * 0.8, h - 0.5, h]; K.skin('twConc', N, ys.length, (i, j) => { const a = (i % N) / N * TAU, top = j >= ys.length - 1, [u, v] = sq(a, j === ys.length ? 0.01 : R), dy = top ? -0.55 * hsh(i % N, seed, 160) : 0; return [x + u, j === ys.length ? h - 0.3 : ys[j] + dy, z + v]; }, { wrap: true, uv: (i, j, px, y) => [i / N * 2, y / 3], c: (i, j, px, y) => mul(c, 0.78 + 0.22 * ss(0.4, 2, y)) });
      for (const [q, y] of [[0, 1.5], [1, 1.5]]) void q, y; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const u = -R + 0.25 + i * (2 * R - 0.5) / 3, k = 0.5 + 0.9 * hsh(i, seed + s, 161), b = 0.3 * (hsh(seed, i, 162) - 0.5); K.pipe('twSteel', [[x + u, h - 0.6, z + s * (R - 0.2), 0.022], [x + u, h + k * 0.5, z + s * (R - 0.2), 0.022], [x + u + b, h + k, z + s * (R - 0.2) + b, 0.02]], 5, [0.5, 0.32, 0.22], {}); }
      for (const y of [1.1, 1.5]) K.box('twPaint', x - R - 0.02, y, z - R - 0.02, x + R + 0.02, y + 0.2, z + R + 0.02, { c: [0.82, 0.62, 0.12], g: 0, sk: 'tb' }); });
  }
  // (LG.boss in this field: the shared floor, walls, gates and dressing put aside for the time it is built)
  function bossHall(f0, self, args) {
    const fl = H.floors, pe = H.perimeter, ad = H.arenaDressing, st = LG.bossStyle;
    H.floors = (w0, W0) => { mats(w0); w0._dressed = true; w0._fmask.fill(1); const c = W0 / 2; flatGround(w0, W0, w0.D, [['twConc', 0, 0, 3.4, 76], ['twConc', W0 - 3.4, 0, W0, 76], ['twRoad', 3.4, 0, W0 - 3.4, 76], ['twConc', 0, 76, c - 4, w0.D], ['twConc', c + 4, 76, W0, w0.D], ['twRoad', c - 4, 76, c + 4, w0.D]], true); };
    const own1 = function (w0, rng, W0, D0, o) { H.perimeter = pe; try { gates(w0, rng, W0, D0, 24, { gates: o.gates, noExits: o.noExits }); } finally { H.perimeter = own1; } };
    H.perimeter = own1; H.arenaDressing = noop; LG.bossStyle = function () { return Object.assign({}, st.apply(this, arguments), { arena: 'twister' }); };
    try { return f0.apply(self, args); } finally { H.floors = fl; H.perimeter = pe; H.arenaDressing = ad; LG.bossStyle = st; }
  }

  // ---------------------------------------------------------------- into the shared code (put in once, when the first place of this field is made:
  // what is wrapped is loaded after this file)
  let hooked = false;
  function hooks() {
    if (hooked) return; hooked = true;
    const A = G.Arrival; if (A && A.build) { const b0 = A.build; A.build = function (w0, ...r) { const v = b0.call(this, w0, ...r); if (w0 && w0.biome === 'twister' && w0._tw) w0._tw.flush(); return v; }; }
  }
  for (const k of ['shop', 'room', 'boss']) { const f0 = LG[k]; if (!f0) continue; LG[k] = function (area, ...r) { if (!(G.Tex && G.Tex.biomeFor && G.Tex.biomeFor(area) === 'twister') || r[1] === 'casino' || [].concat(r[1])[0] === 'sovereign') return f0.call(this, area, ...r);   // (the casino is a hall of its own, and so is the last king's: fieldgen.js finalArena)
    hooks(); const w0 = k === 'boss' ? bossHall(f0, this, [area, ...r]) : f0.call(this, area, ...r); if (w0 && w0._tw) w0._tw.flush(); return w0; }; }
  { const base = LG.shellFor; LG.shellFor = (w0) => (w0 && w0.biome === 'twister' ? roomShell : base ? base(w0) : null); }
  // for what is built in this field elsewhere (the duel's cover, js/coop/cover.js; the guardian's), the same way and in the same light
  TW.T = { kit, stop, both, mats, at, car, crateBox, barrier, skip, bale, log, tree, street, wirePole, fence, pier, beam, wire, line, hsh, WT };
})();
