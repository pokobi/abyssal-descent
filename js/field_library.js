'use strict';
// 沈黙の図書館 (library, the middle tier): a great library under the ground, its cases up to the ceiling, and nobody reading. Rows of
// stacks stand across the floor, eight metres from one to the next, and leave one broad way open down the middle, from the way in to the
// gates, under a vault as high as a church's with the moon in its windows; in many of them a case as long as three men and as high runs on
// rails let into the floor, to and fro in its own row, all the time: at one end of its way it shuts the opening there and leaves the
// other open, so the ways through and what one can stand behind are never the same for long. A row can always be passed (the opening
// one end loses the other gets, and both ends of every row are free). Along the side walls run galleries, 4 m up, with stairs at both
// ends and ladders; bridges cross from one to the other.
// Where a moving case is follows from its own clock alone (F.tickMovers, below): the same on every screen (coop/sync.js 'mv').
// It never presses anyone into a wall: who stands in the opening it is shutting is moved out to the side, into the aisle.
// Also here: the merchant's hall, the rooms, the way to the guardian and its hall, all in the same make.
(function () {
  const LG = G.LevelGen, H = LG._, F = G.FieldGen, FB = F._, U = G.U;
  const P = () => G.Props;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const LB = (G.Library = {});
  // a number from 0 to 1 by place (the field's dice are not thrown for looks)
  const hsh = (x, z, k) => { let h = Math.imul(Math.round(x * 97) | 0, 374761393) ^ Math.imul(Math.round(z * 89) | 0, 668265263) ^ Math.imul((k | 0) + 1, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

  // Nobody has kept it for ten or fifteen years (fieldage.js has the dirt): wood and books have their colours still, but two lamps in five are
  // out, books are gone from the shelves and lie before them, rain has come through the plaster here and there, sheets hang over some of the
  // desks, pictures have slipped on their nails. What is out is out by place (dead), not by dice
  const dead = (x, z, k, share) => hsh(x, z, 300 + k) < share;
  // ================================================================ the measures
  // W: the area's width. HT: the crowns of the small vaults over the aisles (they spring from beams RISE lower: TALL, where the highest
  // cases end); SPR, CRN: where the great vault over the middle springs and how high it goes. UP: the galleries. GAL: how deep they are. ROW: from one row of stacks to the next; DEP: how
  // deep a case is, HS: how high. BAY: the opening a moving case (LS long) runs in; GAPE: what is left between it and the next at the end
  const W = 88, HT = 14.2, RISE = 1.2, TALL = HT - RISE, SPR = 16.6, CRN = 18.9, UP = 4, GAL = 4.2, ROW = 8, DEP = 1.3, HS = 5.4, LS = 6, GAPE = 0.16, BAY = LS + 4 + GAPE * 2;
  Object.assign(LB, { W, HT, TALL, SPR, CRN, UP, GAL, ROW, DEP, HS, LS, BAY, GAPE });
  LB.LAYOUTS = ['stacks', 'nave', 'rotunda'];

  // ================================================================ the plan (numbers only)
  // rows: { z, segs: [{ a0, a1, k: 'fix' | 'bay' | 'rail', h, L }] } along x, about z; bridges: [z]; ring: the gallery round the hall's middle
  LB.plan = function (rng, D, layout) {
    const cx = W / 2, A = 8, B = W - 8, rows = [], zs = [];
    for (let z = 25; z <= D - 21; z += ROW) zs.push(z);
    // the bridges go over an aisle's middle, between two rows
    const mid = zs.slice(0, -1).map((z) => z + ROW / 2), bridges = [];
    const ring = layout === 'rotunda' ? { z: mid[Math.floor(mid.length / 2)], r: 13 } : null;
    if (ring) bridges.push(ring.z); else { bridges.push(mid[rng.int(0, Math.floor(mid.length / 2) - 1)]); if (rng.chance(0.6)) bridges.push(mid[rng.int(Math.floor(mid.length / 2) + 1, mid.length - 1)]); }
    let bays = 0;
    // VW: half the width of the great vault; its piers stand at the rows, on the cases there (on the floor where the gallery's ring is)
    const VW = layout === 'stacks' ? 11 : 14, E = B - cx, piers = [];
    // one side of a row, outward from the middle: first the cases it always has there (lead), then cases, openings, and openings with a
    // moving case in them (most of these at the most), as far as E
    const fill = (lead, most) => {
      const S = lead.map(([a, b]) => ({ a0: a, a1: b, k: 'fix', h: HS, lead: true })); let x = lead[lead.length - 1][1], last = 'fix', n = 0;
      for (let g = 0; g < 40; g++) {
        const R = E - x;
        if (last === 'fix') {
          if (n < most && R >= BAY + 3.4 && rng.chance(0.78)) { S.push({ a0: x, a1: x + BAY, k: 'bay', h: HS, L: LS }); x += BAY; last = 'bay'; n++; bays++; }
          else if (R >= 6.5) { x += rng.range(3, 4); last = 'gap'; }
          else break;
        } else {
          if (R < 3.4) break;
          let l = Math.min(R, rng.range(3.6, 6.8)); if (R - l < 2.6) l = R > 7.5 ? R - 3 : R;
          S.push({ a0: x, a1: x + l, k: 'fix', h: HS }); x += l; last = 'fix';
        }
      }
      return S;
    };
    zs.forEach((z) => {
      const by = ring && Math.abs(z - ring.z) < ring.r + 2.5, lead = layout === 'nave' ? [[13, 19]] : by ? [[ring.r + 3.5, ring.r + 8]] : layout === 'rotunda' ? [[5, 9], [12.6, 18.4]] : [[5, 12]], S = [];
      for (const s of [-1, 1]) { for (const q of fill(lead, 1)) S.push(s > 0 ? Object.assign(q, { a0: cx + q.a0, a1: cx + q.a1 }) : Object.assign(q, { a0: cx - q.a1, a1: cx - q.a0 })); piers.push({ x: cx + s * VW, z, y0: by ? 0 : HS }); }
      rows.push({ z, segs: S.sort((p, q) => p.a0 - q.a0) });
    });
    // (some cases go right up to the ceiling: never beside a bridge's end, never two together)
    let tall = 0; for (const r of rows) for (const s of r.segs) if (s.k === 'fix' && !s.lead && s.a1 - s.a0 >= 4 && Math.min(Math.abs(s.a0 - cx), Math.abs(s.a1 - cx)) > VW + 1 && tall < 6 && rng.chance(0.3)) { s.h = TALL; tall++; }
    // the aisles that hold reading desks
    const desks = [];
    const seat = (x, z, al) => desks.push({ x, z, al });
    if (layout === 'nave') { for (let z = zs[0] - 3; z < D - 20; z += 5.2) if (!bridges.some((b) => Math.abs(b - z) < 2.6)) for (const s of [-1, 1]) if (rng.chance(0.8)) seat(cx + s * 6.6, z, true); }
    mid.forEach((z) => { if (bridges.includes(z)) return; const L = layout === 'stacks' ? [16, 27, W - 27, W - 16] : [17, W - 17]; for (const x of L) if (rng.chance(0.45)) seat(x + rng.range(-1.5, 1.5), z, true); });
    return { layout, D, rows, zs, mid, bridges, ring, desks, bays, VW, piers };
  };

  // ================================================================ surfaces (baked on the GPU by gfx.js, X.tex: colour, normal, occlusion / roughness / metalness)
  const SURF = {
    // the backs of books, 2 m by four shelves a tile: sets alike and odd ones, bands and gilt lines, title labels; the dark over them
    lbBooks: [1024, 1.1, `
float bkE(float i, float r, float N){ return i + (hash12(vec2(mod(i, N) + 11., r * 17. + 3.)) - .5) * .6; }
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float r = min(3., floor(uv.y * 4.)), v = fract(uv.y * 4.), N = r < .5 ? 44. : r < 1.5 ? 38. : r < 2.5 ? 30. : 50.;
  float x = uv.x * N, i = floor(x), b0 = bkE(i, r, N), b1;
  if (x < b0) { b1 = b0; i -= 1.; b0 = bkE(i, r, N); } else b1 = bkE(i + 1., r, N);
  if (x > b1) { i += 1.; b0 = b1; b1 = bkE(i + 1., r, N); }
  float id = mod(i, N), t = (x - b0) / max(.05, b1 - b0), grp = floor(id / 5.), set = step(.42, hash12(vec2(grp + 3., r * 5. + 1.)));
  vec2 key = mix(vec2(id + 40., r + 9.), vec2(grp + 90., r + 21.), set);
  float k1 = hash12(key), k2 = hash12(key + 7.3), k3 = hash12(key + 19.1), k4 = hash12(key + 31.7), own = hash12(vec2(id, r + 60.));
  float top = .66 + .25 * k2 + (own - .5) * .03 * (1. - set), out1 = smoothstep(top + .004, top - .004, v);
  float gone = step(.965, own);
  float e = abs(t * 2. - 1.), rnd = sqrt(max(0., 1. - pow(e, 2.6))), y = v / top;
  vec3 c = k1 < .2 ? vec3(.34, .19, .11) : k1 < .36 ? vec3(.36, .10, .08) : k1 < .5 ? vec3(.12, .19, .15) : k1 < .62 ? vec3(.13, .16, .25) : k1 < .76 ? vec3(.47, .33, .19) : k1 < .86 ? vec3(.16, .13, .12) : k1 < .95 ? vec3(.62, .54, .40) : vec3(.30, .27, .24);
  float n1 = fbmA(uv, vec2(60., 24.), 2.), n2 = vnoise(uv * vec2(420., 200.) , 420., 5.), n3 = fbm(uv, 16., 8.);
  c *= .82 + .36 * k3; c = mix(c, c * 1.5 + .05, smoothstep(.55, .85, n1) * .45); c *= .86 + .28 * n2; c *= .8 + .35 * n3;
  float rib = 0., gilt = 0., lab = 0.;
  float hasR = step(.35, k4);
  for (int q = 1; q < 6; q++) { float yq = float(q) / 6., d = abs(y - yq); rib = max(rib, smoothstep(.017, .009, d)); gilt = max(gilt, smoothstep(.006, .003, abs(d - .021))); }
  rib *= hasR; gilt *= hasR;
  gilt = max(gilt, smoothstep(.005, .002, abs(y - .035)) * step(.3, k3)); gilt = max(gilt, smoothstep(.005, .002, abs(y - .955)) * step(.3, k3));
  float inL = smoothstep(.0, .012, y - .69) * smoothstep(.0, .012, .81 - y) * smoothstep(.92, .86, e) * step(.4, k2);
  vec3 lc = k3 < .5 ? vec3(.30, .05, .04) : vec3(.05, .05, .05); if (k1 > .86 && k1 < .95) lc = vec3(.42, .12, .07);
  c = mix(c, lc * (.8 + .4 * n2), inL);
  float tx = step(.3, hash12(vec2(id + 5., floor(y * 90.)))) * step(.5, fract(y * 45.)) * step(e, .3 + .25 * hash12(vec2(id + 17., floor(y * 45.)))) * smoothstep(.55, .5, e) * step(.72, y) * step(y, .785);
  gilt = max(gilt * step(e, .93), inL * tx * .85);
  float orn = smoothstep(.055, .045, length(vec2((t - .5) * (b1 - b0) / N * 2. * 9., (fract(y * 6.) - .5) * .5))) * step(.6, k4) * step(y, .64) * step(.17, y); gilt = max(gilt, orn * .7);
  c = mix(c, vec3(.80, .60, .26), gilt * (.45 + .5 * n1));
  c = mix(c, vec3(.55, .42, .28), smoothstep(.93, .99, y) * .3 * n2);
  float dark = clamp(out1 * (1. - gone), 0., 1.);
  c *= .35 + .65 * smoothstep(1., .72, e);
  col = S(mix(vec3(.035, .026, .02), c, dark));
  h = dark * (.35 + .4 * rnd + .1 * rib + .05 * inL) + n2 * .02;
  rough = mix(.95, mix(.62, .82, k4) - gilt * .25, dark); metal = 0.;
}`],
    // walnut gone nearly black with polish, the grain along x (1.6 m a tile)
    lbWood: [1024, 0.45, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float w = fbmA(uv, vec2(3., 9.), 1.), g = fbmA(uv + vec2(0., (w - .5) * .12), vec2(6., 150.), 2.), f = fbmA(uv, vec2(24., 380.), 3.), n1 = fbm(uv, 3., 4.), n3 = vnoise(uv * 512., 512., 5.);
  float ring = .5 + .5 * sin((uv.y * 34. + (w - .5) * 3.6) * 6.2832);
  vec3 c = mix(vec3(.170, .118, .078), vec3(.300, .212, .140), smoothstep(.26, .76, g * .8 + ring * .2));
  c *= .84 + .3 * f; c *= .86 + .28 * n1; c += (n3 - .5) * .018;
  float pore = smoothstep(.70, .80, f) * .5; c *= 1. - pore * .45;
  float worn = smoothstep(.58, .8, fbm(uv, 6., 9.)); c = mix(c, c * 1.35 + .02, worn * .35);
  h = .55 + (g - .5) * .14 - pore * .2; col = S(c); rough = .42 + worn * .22 + pore * .2; metal = 0.;
}`],
    // the floor: oak laid in chevrons, half a metre a column, dark with wax and feet (2 m a tile)
    lbParquet: [1024, 0.7, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 p = uv * 4.; float c0 = floor(p.x), fx = fract(p.x), s = mod(c0, 2.) < .5 ? 1. : -1., q = (p.y + s * (fx - .5)) * 5., i = floor(q), f = fract(q);
  float id = hash12(vec2(mod(i, 20.) + 5., c0 + 31.)), id2 = hash12(vec2(mod(i, 20.) + 55., c0 + 7.));
  vec2 g = vec2((fx * 1.414) * .5 + id * 7., (f + i) * .1);
  float gr = fbmA(uv, vec2(18., 18.), 1.), n2 = vnoise(uv * 512., 512., 3.), n1 = fbm(uv, 4., 2.);
  float a = (p.x * .7071 * s + p.y * .7071), b = (p.x * .7071 - s * p.y * .7071);
  float line = .5 + .5 * sin((f * 7. + id * 20. + sin(fx * 5. + id2 * 9.) * .5) * 6.2832);
  vec3 c = mix(vec3(.250, .165, .098), vec3(.375, .255, .155), id * .75 + .12); c *= .88 + .16 * line; c *= .84 + .32 * gr; c *= .9 + .2 * n2;
  float ed = min(min(f, 1. - f) * .1, min(fx, 1. - fx) * .5), gap = smoothstep(.0032, .0010, ed); c = mix(c, vec3(.045, .03, .02), gap * .85);
  float worn = smoothstep(.45, .75, n1); c = mix(c, c * 1.22 + vec3(.015, .012, .008), worn * .5);
  h = .6 - gap * .2 + (line - .5) * .05 + (id2 - .5) * .05; col = S(c); rough = mix(.5 + worn * .2 + (n2 - .5) * .12, 1., smoothstep(.0085, .003, ed)); metal = 0.;
}`],
    // marble laid in squares, bone and bottle green, 0.6 m each (2.4 m a tile), rubbed dull along the middle
    lbTile: [1024, 0.4, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 p = uv * 4., i = floor(p), f = fract(p); float dk = mod(i.x + i.y, 2.), id = hash12(i + 3.);
  float w = fbm(uv + id * .37, 5., 1.), vn = abs(fbm(uv + (w - .5) * .25 + id, 7., 2.) - .5), vein = smoothstep(.035, .0, vn), n1 = fbm(uv, 3., 5.), n2 = vnoise(uv * 512., 512., 6.);
  vec3 lt = vec3(.56, .52, .44) * (.88 + .2 * id), gd = vec3(.105, .145, .125) * (.85 + .35 * id);
  vec3 c = mix(lt, gd, dk); c = mix(c, dk > .5 ? vec3(.36, .40, .36) : vec3(.36, .31, .25), vein * .5); c *= .86 + .28 * w; c *= .94 + .12 * n2;
  vec2 e = min(f, 1. - f); float gap = smoothstep(.012, .004, min(e.x, e.y)); c = mix(c, vec3(.09, .075, .06), gap * .9);
  float dirt = smoothstep(.45, .8, n1); c *= 1. - dirt * .28;
  float chip = smoothstep(.62, .7, vnoise(uv * 40., 40., 8.)) * smoothstep(.05, .01, min(e.x, e.y)); c = mix(c, vec3(.20, .17, .14), chip * .7);
  h = .7 - gap * .35 - chip * .3 + (id - .5) * .05; col = S(c); rough = .34 + dirt * .3 + gap * .3 + (n2 - .5) * .08; metal = 0.;
}`],
    // lime plaster, once cream, smoked by lamps, crazed (3 m a tile)
    lbPlaster: [1024, 0.35, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 12., 2.), n3 = vnoise(uv * 512., 512., 3.), w = fbm(uv, 9., 4.);
  float cr = smoothstep(.012, .0, abs(fbm(uv + (w - .5) * .06, 5., 7.) - .5)) * smoothstep(.5, .7, fbm(uv, 2., 9.));
  vec3 c = mix(vec3(.50, .44, .34), vec3(.62, .56, .45), n1); c *= .9 + .2 * n2; c *= .97 + .06 * n3;
  c = mix(c, vec3(.33, .27, .19), smoothstep(.55, .85, fbm(uv, 4., 12.)) * .5); c = mix(c, vec3(.16, .13, .10), cr * .7);
  h = .6 + (n2 - .5) * .12 - cr * .3; col = S(c); rough = .9; metal = 0.;
}`],
    // the runner: bottle green wool with a border of dull gold (across it u 0..1, along it v, a repeat each 1.6 m)
    lbRunner: [512, 0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float e = min(uv.x, 1. - uv.x), n1 = fbm(uv, 4., 1.), wv = .5 + .5 * sin(uv.y * 512. * 3.1416) * sin(uv.x * 512. * 3.1416), n3 = vnoise(uv * 256., 256., 2.);
  vec3 c = vec3(.075, .135, .100); vec3 gd = vec3(.40, .29, .13);
  vec2 q = vec2((uv.x - .5) * 5., uv.y * 4.), i = floor(q), f = fract(q) - .5; float dm = abs(f.x) + abs(f.y), st = smoothstep(.03, .0, abs(dm - .34)) + smoothstep(.09, .06, dm);
  c = mix(c, vec3(.15, .20, .13), clamp(st, 0., 1.) * .8 * step(.2, e));
  float b = smoothstep(.012, .006, abs(e - .055)) + smoothstep(.007, .003, abs(e - .16)) + smoothstep(.007, .003, abs(e - .085)); c = mix(c, gd, clamp(b, 0., 1.) * .85);
  float ky = step(.5, fract(uv.y * 12.)) * step(.1, e) * step(e, .145); c = mix(c, gd * .75, ky * .8);
  float worn = smoothstep(.42, .78, n1 + (.2 - abs(uv.x - .5)) * .5); c = mix(c, vec3(.20, .19, .15), worn * .45); c *= .8 + .4 * n3;
  h = .5 + (wv - .5) * .25 + (n3 - .5) * .2; col = S(c); rough = .97; metal = 0.;
}`],
  };
  const regSurf = () => { const X = G.GFX; if (X && X.EXSRC) for (const k in SURF) if (!X.EXSRC[k]) X.EXSRC[k] = SURF[k]; };
  regSurf();

  // ================================================================ light, air, materials
  G.Tex.BIOMES.library = { name: '沈黙の図書館', stone: '#a8987c', stone2: '#9a8a70', floor: '#ffffff', trim: '#b8a888', rock: '#5e5140', wood: '#6e4a30', fog: '#1d170f', fogD: 0.0095, hemiS: '#c4b494', hemiG: '#54422c', amb: 1.03, moon: '#ffdca8', moonI: 0.7, sunDir: [0.22, 1, 0.16], torch: '#ffd08a', flame: 0xffc070, cloth: '#1f3a2c', accent: 'bones' };
  const MK = ['lbBooks', 'lbShelf', 'lbWood', 'lbTile', 'lbPlaster', 'lbRunner', 'lbBrass', 'lbGreen', 'lbMilk', 'lbPage', 'lbPaint', 'lbHole', 'lbMoon', 'lbSheet', 'lbDec', 'lbPic'];
  // what the years did to each (fieldage.js)
  const AGED = { lbBooks: 'book', lbShelf: 'wood', lbWood: 'wood', lbTile: 'floor', lbPlaster: 'wall', lbRunner: 'cloth', lbBrass: 'metal', lbGreen: 'cloth', lbPage: 'cloth', lbSheet: 'cloth', floor: 'boards', cobble: 'floor', wood: 'wood', woodDark: 'wood' };
  // plain linen: threads over and under, some thicker than the others
  function linen() {
    try {
      const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.fillStyle = '#d9d4c8'; g.fillRect(0, 0, N, N);
      for (let i = 0; i < N; i += 2) { const a = 0.05 + 0.16 * hsh(i, 3, 71), b = 0.05 + 0.16 * hsh(3, i, 72); g.fillStyle = `rgba(70,60,44,${a})`; g.fillRect(i, 0, 1, N); g.fillStyle = `rgba(70,60,44,${b})`; g.fillRect(0, i, N, 1); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.anisotropy = 8; if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace; else t.encoding = THREE.sRGBEncoding; return t;
    } catch (e) { return null; }
  }
  function mats(w) {
    const M = G.Tex.materials('library');
    if (!M.lbBooks) {
      regSurf();
      const X = G.GFX, t = G.Tex.tex || {};
      const tx = (n, fb) => { let r = null; try { r = X && X.tex ? X.tex(n) : null; } catch (e) { r = null; } return r || fb || {}; };
      const mat = (tex, color, ns, extra) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: tex.map || null, normalMap: tex.normalMap || null, color: new THREE.Color(color), roughness: 1, metalness: 0 }, tex.orm ? { roughnessMap: tex.orm, aoMap: tex.orm } : null, extra || {})); m.normalScale.set(ns, ns); m.envMapIntensity = 0.35; return m; };
      const L = {
        lbBooks: mat(tx('lbBooks', t.planks), '#ffffff', 1), lbWood: mat(tx('lbWood', t.planks), '#ffffff', 0.7), lbTile: mat(tx('lbTile', t.marble), '#ffffff', 0.6), lbPlaster: mat(tx('lbPlaster', t.smooth), '#ffffff', 0.6), lbRunner: mat(tx('lbRunner', t.cloth), '#ffffff', 0.8),
        lbBrass: M.brass.clone(), lbGreen: new THREE.MeshStandardMaterial({ color: 0x0f5a38, emissive: 0x1c8a52, emissiveIntensity: 0.85, roughness: 0.2, metalness: 0 }), lbMilk: new THREE.MeshBasicMaterial({ color: 0xffe2ae }),
        lbPage: new THREE.MeshStandardMaterial({ color: 0xc9b98f, roughness: 0.95, metalness: 0 }), lbPaint: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.1 }), lbHole: new THREE.MeshStandardMaterial({ color: 0x0c0805, roughness: 1, metalness: 0 }),
        lbMoon: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }), lbSheet: new THREE.MeshStandardMaterial({ map: linen(), color: 0xa89f8c, roughness: 0.97, metalness: 0 }),
        lbDec: G.Aged.decal(), lbPic: G.Aged.print(),
      };
      L.lbShelf = L.lbWood.clone(); for (const k of ['lbBooks', 'lbShelf', 'lbPage', 'lbPaint', 'lbBrass', 'lbMilk', 'lbMoon', 'lbPic']) L[k].userData.noCast = true;   // (the books and boards of a case stand before its back, which casts for them: half the triangles of a library, in every pass of the shadows; lbShelf, lbBrass: also what is too thin for a shadow to show, a railing's balusters, the lamps)
      L.lbBrass.color.set('#b08a48');
      for (const k of MK) { const m = L[k]; m.name = k; M[k] = m; if (m.isMeshStandardMaterial) { const c = m.clone(); c.vertexColors = true; M.vc[k] = c; } else M.vc[k] = m; }
      // (what every field shares, in this one's make: the floors, the timber)
      const as = (k, from, color) => { const m = L[from].clone(); if (color) m.color.set(color); M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; };
      { const pq = mat(tx('lbParquet', t.planks), '#ffffff', 0.8); M.floor = pq; const c = pq.clone(); c.vertexColors = true; M.vc.floor = c; }
      as('cobble', 'lbTile'); as('wood', 'lbWood', '#e8d2bc'); as('woodDark', 'lbWood', '#b8a494');
      for (const k in AGED) for (const m of [M[k], M.vc[k]]) if (m && m.isMeshStandardMaterial) G.Aged.age(m, AGED[k]);
    }
    if (w && w.mats && w.mats.vc && w.mats.vc !== M.vc) for (const k of MK) if (!w.mats.vc[k]) w.mats.vc[k] = M.vc[k];
    return M;
  }

  // ================================================================ building with it
  // a face to build on: along x (ax 'x': the plane z = at) or along z ('z': x = at), looking n (+1 or -1); u from a0 along it, y up, d out of it
  const face = (ax, at, n, a0) => (ax === 'x' ? { P: (u, y, d) => [a0 + u, y, at + n * d], n: [0, 0, n], t: [1, 0, 0] } : { P: (u, y, d) => [at + n * d, y, a0 + u], n: [n, 0, 0], t: [0, 0, 1] });
  function quad(G0, p, n, uv, c) {
    const b = G0.p.length / 3, four = c[0].length;
    if (G0.p.a instanceof Float32Array) {   // (written at once: a library is some tens of thousands of these)
      const A = G0.p.need(12), N = G0.n.need(12), U = G0.u.need(8), C = G0.c.need(12); let a = G0.p.length, m = G0.n.length, t = G0.u.length, e = G0.c.length;
      for (let k = 0; k < 4; k++) { const v = p[k], w = uv[k], q = four ? c[k] : c; A[a++] = v[0]; A[a++] = v[1]; A[a++] = v[2]; N[m++] = n[0]; N[m++] = n[1]; N[m++] = n[2]; U[t++] = w[0]; U[t++] = w[1]; C[e++] = q[0]; C[e++] = q[1]; C[e++] = q[2]; }
      G0.p.length = a; G0.n.length = m; G0.u.length = t; G0.c.length = e;
    } else for (let k = 0; k < 4; k++) { const q = four ? c[k] : c; G0.p.push(p[k][0], p[k][1], p[k][2]); G0.n.push(n[0], n[1], n[2]); G0.u.push(uv[k][0], uv[k][1]); G0.c.push(q[0], q[1], q[2]); }
    const ax = p[1][0] - p[0][0], ay = p[1][1] - p[0][1], az = p[1][2] - p[0][2], bx = p[2][0] - p[0][0], by = p[2][1] - p[0][1], bz = p[2][2] - p[0][2];
    const out = (ay * bz - az * by) * n[0] + (az * bx - ax * bz) * n[1] + (ax * by - ay * bx) * n[2] > 0;
    if (out) G0.i.push(b, b + 1, b + 2, b, b + 2, b + 3); else G0.i.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  const neg = (v) => [-v[0], -v[1], -v[2]], mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  // a box on a face: (u0, y0, d0) .. (u1, y1, d1); up: its grain runs up it; sk: faces left out ('b' behind, 'l', 'r', 't' top, 'u' under)
  function bx(B, f, mk, u0, y0, d0, u1, y1, d1, tint, up, sk) {
    const G0 = B._grp(mk), Q = (a, b, c, d, n, w, h, k) => { const s = 1 / 1.6, o = hsh(a[0] + a[1], a[2] + b[0], 5), W1 = w * s, H1 = h * s, uv = up ? [[o, 0], [o, W1], [o + H1, W1], [o + H1, 0]].map(([p, q]) => [p, q + o]) : [[o, o], [o + W1, o], [o + W1, o + H1], [o, o + H1]]; quad(G0, [a, b, c, d], n, uv, mul(tint || [1, 1, 1], k)); };
    const p = f.P, s = sk || 'b', du = u1 - u0, dy = y1 - y0, dd = d1 - d0;
    Q(p(u0, y0, d1), p(u1, y0, d1), p(u1, y1, d1), p(u0, y1, d1), f.n, du, dy, 1);
    if (!s.includes('b')) Q(p(u0, y0, d0), p(u1, y0, d0), p(u1, y1, d0), p(u0, y1, d0), neg(f.n), du, dy, 0.9);
    if (!s.includes('l')) Q(p(u0, y0, d0), p(u0, y0, d1), p(u0, y1, d1), p(u0, y1, d0), neg(f.t), dd, dy, 0.85);
    if (!s.includes('r')) Q(p(u1, y0, d0), p(u1, y0, d1), p(u1, y1, d1), p(u1, y1, d0), f.t, dd, dy, 0.85);
    if (!s.includes('t')) Q(p(u0, y1, d0), p(u1, y1, d0), p(u1, y1, d1), p(u0, y1, d1), [0, 1, 0], du, dd, 1);
    if (!s.includes('u')) Q(p(u0, y0, d0), p(u1, y0, d0), p(u1, y0, d1), p(u0, y0, d1), [0, -1, 0], du, dd, 0.6);
  }
  // ---- marks (fieldage.js DEC): on a face, about u, its foot at y, w by h, turned left to right if fl; on a floor, s across, turned by a
  const DK = (k, fl) => { const c = G.Aged.cell(k); return fl ? [c[1], c[0], c[3], c[2]] : c; }, W1 = [1, 1, 1];
  const wdec = (B, f, u, y, w, h, k, fl, d, t) => quad(B._grp('lbDec'), [f.P(u - w / 2, y, d ?? 0.006), f.P(u + w / 2, y, d ?? 0.006), f.P(u + w / 2, y + h, d ?? 0.006), f.P(u - w / 2, y + h, d ?? 0.006)], f.n, DK(k, fl), t || W1);
  const hdec = (B, x, y, z, s, k, a, t) => { const c = Math.cos(a) * s / 2, q = Math.sin(a) * s / 2, P = (i, j) => [x + i * c - j * q, y, z + i * q + j * c]; quad(B._grp('lbDec'), [P(-1, 1), P(1, 1), P(1, -1), P(-1, -1)], [0, 1, 0], DK(k), t || W1); };
  // a picture s across in a frame of wood with a gilt edge, its middle at (u, y) on a face, turned by a; st: stood on the floor and leaning there
  function picture(B, f, u, y, s, k, a, st) {
    const c = Math.cos(a), q = Math.sin(a), h = s / 2, e = s * 0.1, H2 = h + e, P = (i, j, d) => f.P(u + i * c - j * q, y + i * q + j * c, d + (st ? 0.17 * (1 - (j + H2) / (2 * H2)) : 0)), uv = [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], g = B._grp('lbWood'), T = [1.25, 1.02, 0.72], face4 = (p, n, t, mk) => quad(mk || g, p, n, uv, t);
    quad(B._grp('lbPic'), [P(-h, -h, 0.03), P(h, -h, 0.03), P(h, h, 0.03), P(-h, h, 0.03)], f.n, DK(k), [0.95, 0.93, 0.88]);
    for (const [i0, j0, i1, j1, I0, J0, I1, J1] of [[-h, -h, h, -h, -H2, -H2, H2, -H2], [h, -h, h, h, H2, -H2, H2, H2], [h, h, -h, h, H2, H2, -H2, H2], [-h, h, -h, -h, -H2, H2, -H2, -H2]]) {
      const nx = Math.sign(I0 + I1), ny = Math.sign(J0 + J1), on = f.t.map((v, i) => v * (nx * c - ny * q) + (i === 1 ? nx * q + ny * c : 0)), m = (v, V0) => v + (V0 - v) * 0.22;
      face4([P(m(i0, I0), m(j0, J0), 0.056), P(m(i1, I1), m(j1, J1), 0.056), P(I1, J1, 0.05), P(I0, J0, 0.05)], f.n, T); face4([P(i0, j0, 0.036), P(i1, j1, 0.036), P(m(i1, I1), m(j1, J1), 0.056), P(m(i0, I0), m(j0, J0), 0.056)], f.n, [1.0, 0.82, 0.5], B._grp('lbBrass'));
      face4([P(I0, J0, 0), P(I1, J1, 0), P(I1, J1, 0.05), P(I0, J0, 0.05)], on, mul(T, 0.7)); }
  }
  const PICS = ['hills', 'harbour', 'sitter', 'hills', 'harbour'];
  // two or three books left leaning on a shelf that was cleared
  function lean(B, f, u, y, sh, k) {
    const n = 2 + Math.floor(k * 4), a = 0.28 + k * 0.5, h = sh * 0.72, c = Math.cos(a), s = Math.sin(a), t = 0.045;
    for (let i = 0; i < n; i++) { const q = u + i * (t / c + 0.004), d0 = -0.28, d1 = -0.07 - 0.03 * hsh(k, i, 97), col = mul(COV[Math.floor(hsh(k * 7, i, 98) * 6)], 1.3), A = [q, y + t * s], C = [q + t * c, y], P = (p, up, d) => f.P(p[0] + (up ? h * s : 0), p[1] + (up ? h * c : 0), d), g = B._grp('lbPaint'), uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
      quad(g, [P(A, 0, d1), P(C, 0, d1), P(C, 1, d1), P(A, 1, d1)], f.n, uv, col); quad(g, [P(C, 0, d0), P(C, 0, d1), P(C, 1, d1), P(C, 1, d0)], f.t, uv, mul(col, 0.7)); quad(g, [P(A, 0, d0), P(A, 0, d1), P(A, 1, d1), P(A, 1, d0)], neg(f.t), uv, mul(col, 0.8)); quad(B._grp('lbPage'), [P(A, 1, d0), P(A, 1, d1), P(C, 1, d1), P(C, 1, d0)], [0, 1, 0], uv, [0.5, 0.46, 0.36]); }
  }
  // The front of a bookcase on f, L long, from y0 to y1: plinth, uprights, shelves every 0.36 m, a cornice; the books stand back in it in
  // bunches, some a little farther out than the next, now and then a bunch taken out (o.bare: how much of it is). o.key: whose looks; o.dep: how deep it is; o.plinth, o.cap
  const SHELF = 0.36;
  function caseFront(B, f, L, y0, y1, o) {
    const key = o.key || 0, dep = o.dep || 0.34, pl = o.plinth ?? 0.2, cap = o.cap ?? 0.3, tn = o.tint || [1, 1, 1], dk = mul(tn, 0.5);
    const shut = o.shut, nb = Math.max(1, Math.round(L / 1.15)), bw = L / nb, ya = y0 + pl, yb = y1 - cap, n = Math.max(1, Math.round((yb - ya) / SHELF)), sh = (yb - ya) / n;
    quad(B._grp('lbHole'), [f.P(0, y0, -dep), f.P(L, y0, -dep), f.P(L, y1, -dep), f.P(0, y1, -dep)], f.n, [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1]);
    if (pl > 0) { bx(B, f, 'lbWood', 0, y0, -dep, L, ya, 0.02, mul(tn, 0.8), false, 'bu'); bx(B, f, 'lbWood', 0, ya, -dep, L, ya + 0.03, 0.0, tn, false, 'bu'); }
    for (let i = 0; i <= nb; i++) { const u = i * bw, a = Math.max(0, u - 0.03), b = Math.min(L, u + 0.03); bx(B, f, 'lbShelf', a, ya, -dep, b, yb, 0.0, mul(tn, 0.92 + 0.12 * hsh(key, i, 2)), true, shut ? 'btu' + (i ? '' : 'l') + (i < nb ? '' : 'r') : 'btu'); }
    for (let r = 1; r <= n; r++) { const y = ya + r * sh; bx(B, f, 'lbShelf', 0, y - 0.028, -dep, L, y, -0.012, tn, false, y - y0 > 2.2 && !(y > UP + 0.6 && y < UP + 2.2) ? 'blrt' : y - y0 < 1 ? 'blru' : 'blr'); }
    if (cap > 0) { bx(B, f, 'lbWood', 0, yb, -dep, L, y1 - 0.12, 0.015, mul(tn, 0.9), false, 'b'); bx(B, f, 'lbWood', 0, y1 - 0.12, -dep, L, y1 - 0.05, 0.045, tn, false, 'b'); bx(B, f, 'lbWood', 0, y1 - 0.05, -dep, L, y1, 0.07, mul(tn, 1.1), false, 'b'); }
    const G0 = B._grp('lbBooks'), hB = sh - 0.03;
    for (let r = 0; r < n; r++) {
      const yy = ya + r * sh + (r ? 0 : 0.03), hi = yy > 5.6, row = Math.floor(hsh(key, r, 7) * 4), v0 = row / 4 + 0.001, v1 = row / 4 + 0.249;
      for (let i = 0; i < nb; i++) {
        const u0 = i * bw + 0.03, u1 = (i + 1) * bw - 0.03; let u = u0, j = 0; const bare = o.bare || (hsh(key + i * 1.9, r, 345) < 0.07 ? 0.8 : 0);   // (a shelf here and there all but emptied)
        while (u < u1 - 0.02) {
          const h1 = hsh(key + i * 3.1, r + j * 0.37, 8), h2 = hsh(key + i * 1.7, r + j * 0.71, 9), h3 = hsh(key + i * 2.3, r + j * 0.53, 10);
          let w = (0.36 + h1 * 0.66) * (hi ? 2 : 1); if (u1 - u - w < 0.16) w = u1 - u; j++;
          if (bare ? h2 < bare : h2 < 0.17 && w < 0.78) { if (o.bare ? h3 < 0.4 : h3 < 0.3 && yy < 3.4) lean(B, f, u + 0.05 + h1 * 0.2, yy, sh, h3); u += w; continue; }
          const d = -0.012 - h3 * 0.03, uu = Math.floor(h2 * 44) / 44 + h1, k = (0.95 + 0.6 * h3) * (o.dim || 1), c = [k * (0.96 + 0.1 * h1), k * (0.96 + 0.06 * h2), k], top = mul(c, 0.5);
          quad(G0, [f.P(u, yy, d), f.P(u + w, yy, d), f.P(u + w, yy + hB, d), f.P(u, yy + hB, d)], f.n, [[uu, v0], [uu + w / 2, v0], [uu + w / 2, v1], [uu, v1]], [c, c, top, top]);
          // (the side of the bunch, where it stands farther out than what is beside it)
          if (h3 < 0.3 && !hi) quad(G0, [f.P(u + w, yy, d - 0.06), f.P(u + w, yy, d), f.P(u + w, yy + hB * 0.7, d), f.P(u + w, yy + hB * 0.7, d - 0.06)], f.t, [[uu, v0], [uu + 0.01, v0], [uu + 0.01, v0 + 0.15], [uu, v0 + 0.15]], mul(c, 0.45));
          u += w;
        }
      }
    }
    return dk;
  }
  // the end of a case, wd wide: a framed panel, a brass holder with its card
  function endPanel(B, f, wd, y0, y1, key, card) {
    bx(B, f, 'lbWood', 0, y0, -0.05, wd, y1, 0.0, [0.92, 0.92, 0.92], true, 'b');
    for (const [a, b, c, d] of [[0.06, y0 + 0.24, 0.16, y1 - 0.34], [wd - 0.16, y0 + 0.24, wd - 0.06, y1 - 0.34], [0.16, y0 + 0.24, wd - 0.16, y0 + 0.36], [0.16, y1 - 0.46, wd - 0.16, y1 - 0.34]]) bx(B, f, 'lbWood', a, b, 0, c, d, 0.028, [1.08, 1.06, 1.02], d - b > 0.5);
    if (y1 - y0 > 4) bx(B, f, 'lbWood', 0.16, y0 + 2.3, 0, wd - 0.16, y0 + 2.42, 0.028, [1.05, 1.03, 1]);
    bx(B, f, 'lbWood', 0, y0, 0, wd, y0 + 0.2, 0.03, [0.75, 0.75, 0.75]); if (y1 < TALL - 0.5) { bx(B, f, 'lbWood', -0.02, y1 - 0.12, 0, wd + 0.02, y1 - 0.05, 0.045, [1, 1, 1]); bx(B, f, 'lbWood', -0.04, y1 - 0.05, 0, wd + 0.04, y1, 0.07, [1.1, 1.1, 1.1]); }
    { const k = hsh(key * 1.3, y1, 321); if (y1 - y0 > 4 && k < 0.5) { const s = Math.min(wd - 0.62, 0.72), a = k < 0.09 ? 0.34 : (hsh(key, y0, 322) - 0.5) * 0.14; if (k < 0.42) picture(B, f, wd / 2 + (k < 0.09 ? 0.05 : 0), y0 + 3.3 - (k < 0.09 ? 0.08 : 0), s, PICS[(k * 97 | 0) % 5], a); else { picture(B, f, wd / 2 + (k - 0.46), s * 0.6 + 0.004, s, PICS[(k * 97 | 0) % 5], 0, true); bx(B, f, 'lbBrass', wd / 2 - 0.012, y0 + 3.66, 0.0, wd / 2 + 0.012, y0 + 3.69, 0.05, [0.7, 0.6, 0.42], false, ''); } } }
    if (card !== false) { const m = wd / 2, y = y0 + 1.62; bx(B, f, 'lbBrass', m - 0.17, y, 0, m + 0.17, y + 0.24, 0.02, [0.9, 0.85, 0.75]); bx(B, f, 'lbPage', m - 0.145, y + 0.025, 0.018, m + 0.145, y + 0.215, 0.024, [0.9, 0.88, 0.8]); for (let i = 0; i < 3; i++) bx(B, f, 'lbHole', m - 0.11, y + 0.06 + i * 0.05, 0.022, m - 0.11 + 0.1 + 0.11 * hsh(key, i, 12), y + 0.075 + i * 0.05, 0.0255, [1, 1, 1]); }
  }
  // a whole case standing free: about (0, z0) in its own frame, u from x0 to x1, DEP deep, up to h. T moves it (used by the moving ones: about the middle)
  function stack(B, x0, x1, z, h, key, o) {
    const L = x1 - x0, hd = DEP / 2, full = h >= TALL - 0.1, y0 = (o && o.y0) || 0;
    for (const n of [-1, 1]) caseFront(B, face('x', z + n * hd, n, x0), L, y0, h, { key: key + n * 0.5, shut: true, dep: o && o.bare ? 0.3 : hd - 0.02, cap: full ? 0.5 : 0.3, bare: o && o.bare });
    endPanel(B, face('z', x0, -1, z - hd), DEP, y0, h, key); endPanel(B, face('z', x1, 1, z - hd), DEP, y0, h, key + 1);
    if (!full) quad(B._grp('lbWood'), [[x0, h, z - hd], [x1, h, z - hd], [x1, h, z + hd], [x0, h, z + hd]], [0, 1, 0], [[0, 0], [L / 1.6, 0], [L / 1.6, 0.8], [0, 0.8]], [0.8, 0.8, 0.8]);
  }
  // a box that stops you and is drawn by the above: wood, nothing burning on it
  const stop = (w, x0, y0, z0, x1, y1, z1, surf, tag) => { const c = w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'wood', tag }); c.vis = true; c.noFire = true; c.mk = 'lbWood'; return c; };

  // ---- lamps: none of them burns. (their light: w.addLight, no flame, nothing given off)
  const TG = {}, tg = (k, f) => TG[k] || (TG[k] = f());
  const M4 = (x, y, z, sx, sy, sz, ry, rx, rz) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')), V(sx, sy, sz));
  const cyl = () => tg('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 12)), ball = () => tg('ball', () => new THREE.SphereGeometry(1, 18, 12)), ringG = (r) => tg('ring' + r, () => new THREE.TorusGeometry(1, r, 8, 28));
  // (every lamp told to the light laid into the walls and the floor below, bake: where, how strong, how far)
  const told = (w, x, y, z, k, R) => { (w._lbL || (w._lbL = [])).push([x, y, z, k, R]); };
  // the reader's lamp: a brass foot and stem, a long shade of green glass
  const OUT = 0.22;   // (what is left of a dead lamp's own light: of the daylight of a place, so that it does not fall to nothing under it)
  function deskLamp(w, x, y, z, ry, lit, hid) {
    const off = hid || lit === false || dead(x, z, 1, 0.5); if (lit !== false) { if (!off) told(w, x, y + 0.6, z, 1.1, 5); w.addLight(x, y + 0.7, z, { flame: 0, emit: false, intensity: 2.6 * (off ? OUT : 1), range: 7, color: '#ffd592', prio: 0.9, steady: true }); } if (hid) return;
    const B = w.batch, br = { tint: [0.85, 0.78, 0.62] };
    B.geo('lbBrass', cyl(), M4(x, y + 0.015, z, 0.1, 0.03, 0.1), br); B.geo('lbBrass', cyl(), M4(x, y + 0.04, z, 0.055, 0.025, 0.055), br); B.geo('lbBrass', cyl(), M4(x, y + 0.2, z, 0.011, 0.34, 0.011), br);
    const sh = tg('shade', () => { const g = new THREE.CylinderGeometry(0.105, 0.105, 0.36, 18, 1, true, -Math.PI * 0.5, Math.PI); g.rotateZ(Math.PI / 2); return g; });
    const sh2 = tg('shadeIn', () => { const g = tg('shade').clone(), ix = g.index.array.slice(), n = g.attributes.normal; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.setIndex(new THREE.BufferAttribute(ix, 1)); for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); return g; });
    const m = M4(x, y + 0.34, z, 1, 0.85, 1, ry, -Math.PI / 2 + Math.PI / 2); if (off) { B.geo('lbPaint', sh, m, { tint: [0.012, 0.062, 0.036] }); B.geo('lbPaint', sh2, M4(x, y + 0.338, z, 0.97, 0.82, 0.94, ry), { tint: [0.30, 0.29, 0.25] }); } else { B.geo('lbGreen', sh, m); B.geo('lbMilk', sh2, M4(x, y + 0.338, z, 0.97, 0.82, 0.94, ry)); }
    for (const s of [-1, 1]) B.geo('lbBrass', cyl(), M4(x + Math.cos(ry) * 0.183 * s, y + 0.345, z - Math.sin(ry) * 0.183 * s, 0.09, 0.01, 0.1, ry, 0, Math.PI / 2), br);
  }
  // a bell of spun brass, white inside, its bulb showing under the rim (about its rim's middle; s: its rim's half width)
  const BELL = [[1, 0], [1.02, 0.05], [0.93, 0.16], [0.74, 0.34], [0.42, 0.54], [0.2, 0.68], [0.15, 0.86], [0.17, 0.9], [0.12, 1.02]].map(([r, h]) => new THREE.Vector2(r, h));
  function bell(B, x, y, z, s, m, off) {
    const out = tg('bell', () => new THREE.LatheGeometry(BELL, 16)), inn = tg('bellIn', () => { const g = new THREE.LatheGeometry([BELL[0], BELL[2], BELL[3], BELL[5]], 16), ix = g.index.array.slice(), n = g.attributes.normal; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.setIndex(new THREE.BufferAttribute(ix, 1)); for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); return g; });
    const at = m ? m.clone() : M4(x, y, z, 1, 1, 1); B.geo('lbBrass', out, at.clone().multiply(M4(0, 0, 0, s, s, s)), { tint: [0.95, 0.84, 0.62] }); B.geo('lbMoon', inn, at.clone().multiply(M4(0, 0.006, 0, s * 0.97, s * 0.97, s * 0.97)), { tint: off ? [0.030, 0.026, 0.021] : [0.56, 0.37, 0.16] }); B.geo('lbBrass', tg('rim', () => new THREE.TorusGeometry(1, 0.035, 4, 16)), at.clone().multiply(M4(0, 0, 0, s, s, s, 0, Math.PI / 2)), { tint: [1.1, 0.95, 0.68] });
    B.geo(off ? 'lbPaint' : 'lbMilk', bulb(), at.clone().multiply(M4(0, s * 0.1, 0, s * 0.27, s * 0.34, s * 0.27)), off ? { tint: [0.20, 0.19, 0.16] } : undefined);
  }
  const bulb = () => tg('bulb', () => new THREE.SphereGeometry(1, 10, 6));
  // a brass bell hung on a rod from y1, a turned collar on the rod, a rose at its head
  function pendant(w, x, y, z, y1, o) {
    const B = w.batch, br = { tint: [0.8, 0.7, 0.52] }, r = ((o && o.r) || 0.24) * 1.55, t = y + r, off = dead(x, z, 2, (o && o.out) ?? 0.4), q = hsh(x, z, 323);
    // (here and there one that has come loose of its collar hangs to a side)
    bell(B, x, y, z, r, off && q < 0.3 ? M4(x, t, z, 1, 1, 1, q * 20, 0.34).multiply(M4(0, -r, 0, 1, 1, 1)) : null, off); B.geo('lbBrass', cyl(), M4(x, (t + y1) / 2, z, 0.016, y1 - t, 0.016), br); B.geo('lbBrass', bulb(), M4(x, t + 0.06, z, 0.05, 0.07, 0.05), br); B.geo('lbBrass', bulb(), M4(x, t + 0.5, z, 0.035, 0.05, 0.035), br); B.geo('lbBrass', cyl(), M4(x, y1 - 0.03, z, 0.13, 0.06, 0.13), br);
    if (!off) told(w, x, y - 0.3, z, ((o && o.I) || 11) * 0.54, 19); w.addLight(x, y - 0.35, z, { flame: 0, emit: false, intensity: ((o && o.I) || 11) * (off ? OUT : 1), range: (o && o.R) || 16, color: '#ffd9a0', prio: (o && o.prio) || 1, steady: true });
  }
  // a wall's lamp, looking dir ('px' ...): a back plate, an arm, a small bell hung from it
  function sconce(w, x, y, z, dir, keep) {
    const off = !keep && dead(x + y * 3, z, 3, 0.42);
    const dx = dir === 'px' ? 1 : dir === 'nx' ? -1 : 0, dz = dir === 'pz' ? 1 : dir === 'nz' ? -1 : 0, B = w.batch, br = { tint: [0.8, 0.72, 0.56] };
    B.geo('lbBrass', cyl(), M4(x + dx * 0.02, y, z + dz * 0.02, 0.09, 0.05, 0.13, 0, dz ? Math.PI / 2 : 0, dx ? Math.PI / 2 : 0), br); B.geo('lbBrass', cyl(), M4(x + dx * 0.13, y, z + dz * 0.13, 0.014, 0.24, 0.014, 0, dz ? Math.PI / 2 : 0, dx ? Math.PI / 2 : 0), br);
    B.geo('lbBrass', bulb(), M4(x + dx * 0.25, y, z + dz * 0.25, 0.035, 0.035, 0.035), br); bell(B, x + dx * 0.25, y - 0.18, z + dz * 0.25, 0.17, null, off);
    if (!off) told(w, x + dx * 0.9, y + 0.2, z + dz * 0.9, 1.4, 10); w.addLight(x + dx * 0.6, y + 0.2, z + dz * 0.6, { flame: 0, emit: false, intensity: 6.5 * (off ? OUT : 1), range: 12, color: '#ffd392', prio: 1, steady: true });
  }
  // a lamp on a standard: a foot, a brass pole, a green shade (where the other fields stand a brazier)
  // (never out: the ones at the gates)
  function standard(w, x, y, z, s, collide) {
    s = s || 1; const off = z > 9 && dead(x, z, 4, 0.36); const B = w.batch, br = { tint: [0.8, 0.72, 0.56] }, hh = 1.75 * Math.min(1.15, Math.max(0.85, s));
    const cone = tg('cone', () => new THREE.CylinderGeometry(0.13, 0.3, 0.26, 24, 1, true)), coneIn = tg('coneIn', () => { const g = tg('cone').clone(), ix = g.index.array.slice(), n = g.attributes.normal; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.setIndex(new THREE.BufferAttribute(ix, 1)); for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); return g; });
    B.geo('lbBrass', cyl(), M4(x, y + 0.02, z, 0.2, 0.04, 0.2), br); B.geo('lbBrass', cyl(), M4(x, y + 0.06, z, 0.12, 0.05, 0.12), br); B.geo('lbBrass', cyl(), M4(x, y + hh / 2, z, 0.022, hh, 0.022), br); B.geo('lbBrass', ball(), M4(x, y + hh * 0.5, z, 0.045, 0.06, 0.045), br);
    if (off) { const m = M4(x, y + hh, z, 1, 1, 1, hsh(x, z, 324) * 6, 0.16); B.geo('lbPaint', cone, m, { tint: [0.012, 0.062, 0.036] }); B.geo('lbPaint', coneIn, m.clone().multiply(M4(0, 0, 0, 0.98, 0.98, 0.98)), { tint: [0.28, 0.27, 0.23] }); } else { B.geo('lbGreen', cone, M4(x, y + hh, z, 1, 1, 1)); B.geo('lbMilk', coneIn, M4(x, y + hh, z, 0.98, 0.98, 0.98)); } B.geo(off ? 'lbPaint' : 'lbMilk', ball(), M4(x, y + hh - 0.02, z, 0.07, 0.09, 0.07), off ? { tint: [0.2, 0.19, 0.16] } : undefined);
    if (collide !== false) { const c = w.addCollider(x - 0.16, y, z - 0.16, x + 0.16, y + hh + 0.13, z + 0.16, { surf: 'metal' }); c.vis = true; c.noFire = true; w.openWork(c, [[x - 0.23, y + hh - 0.13, z - 0.23, x + 0.23, y + hh + 0.13, z + 0.23]]); }
    if (!off) told(w, x, y + hh + 0.2, z, 1.5 * s, 9); w.addLight(x, y + hh + 0.25, z, { flame: 0, emit: false, intensity: 8 * s * (off ? OUT : 1), range: 12, color: '#ffd592', prio: 1, steady: true });
  }
  // a ring of brass bells hung from the ceiling (where the other fields hang a chandelier)
  function crown(w, x, y, z, top) {
    const B = w.batch, br = { tint: [0.72, 0.64, 0.5] }, R = 1.3, y1 = top || y + 4;
    B.geo('lbBrass', ringG(0.035), M4(x, y, z, R, R, R, 0, Math.PI / 2), br); B.geo('lbBrass', ringG(0.06), M4(x, y, z, 0.35, 0.35, 0.35, 0, Math.PI / 2), br); B.geo('lbBrass', cyl(), M4(x, (y + y1) / 2, z, 0.03, y1 - y, 0.03), br); B.geo('lbBrass', cyl(), M4(x, y1 - 0.05, z, 0.2, 0.1, 0.2), br);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832, X = x + Math.cos(a) * R, Z = z + Math.sin(a) * R; bell(B, X, y - 0.3, Z, 0.26, null, dead(X, Z, 5, 0.34)); B.geo('lbBrass', bulb(), M4(X, y + 0.02, Z, 0.06, 0.08, 0.06), br); if (i < 3) B.geo('lbBrass', cyl(), M4(x, y, z, 0.016, R * 2, 0.016, a, 0, Math.PI / 2), br); }
    told(w, x, y - 0.4, z, 13.5, 30); w.addLight(x, y - 0.5, z, { flame: 0, emit: false, intensity: 14, range: 24, color: '#ffd9a0', prio: 1.3, steady: true });
  }
  // The light of all the lamps, laid into the colours of what is drawn (a handful of them at a time are lights of their own, by whoever is
  // near: the rest would be dots in the dark). Nothing of it is in the way of the world's own light: it lifts what a lamp reaches
  const UNLIT = new Set(['lbMilk', 'lbGreen', 'lbMoon', 'water', 'lava']);
  function bake(w, base) {
    const L = w._lbL; if (!L || !L.length) return; w._lbL = null; const MP = w._lbM || []; w._lbM = null; const C = 6, bins = new Map(), key = (i, j) => i * 4096 + j;
    for (const l of L) for (let j = Math.floor((l[2] - l[4]) / C); j <= Math.floor((l[2] + l[4]) / C); j++) for (let i = Math.floor((l[0] - l[4]) / C); i <= Math.floor((l[0] + l[4]) / C); i++) { const k = key(i + 64, j + 64); let b = bins.get(k); if (!b) bins.set(k, (b = [])); b.push(l); }
    // (each square's lamps laid out flat; what lies within 0.7 m of the last point worked out and looks the same way takes its light: the
    // four corners of a bunch of books, a whole small thing. Worked corner by corner it was more than half of the time an area took)
    for (const [k, b] of bins) { const q = new Float64Array(b.length * 5); b.forEach((l, i) => { q[i * 5] = l[0]; q[i * 5 + 1] = l[1]; q[i * 5 + 2] = l[2]; q[i * 5 + 3] = l[3]; q[i * 5 + 4] = l[4] * l[4]; }); bins.set(k, q); }
    const light = (x, y, z, nx, ny, nz) => {
      const b = bins.get(key(Math.floor(x / C) + 64, Math.floor(z / C) + 64)); let e = 1.2;
      if (b) for (let k = 0, m = b.length; k < m; k += 5) { const dx = b[k] - x, dy = b[k + 1] - y, dz = b[k + 2] - z, d2 = dx * dx + dy * dy + dz * dz, R2 = b[k + 4]; if (d2 >= R2) continue; const nl = (dx * nx + dy * ny + dz * nz) / (Math.sqrt(d2) + 0.01), f = 1 - d2 / R2; e += b[k + 3] * (nl > 0 ? 0.14 + 0.86 * nl : 0.14) * f * f / (1 + d2 / 7); }
      e = e > 1.5 ? 1.5 + (e - 1.5) * 0.45 : e; return (e > 2.6 ? 2.6 : e) * (base || 1);
    };
    for (const mk in w.batch.g) {
      if (UNLIT.has(mk)) continue; const d = w.batch.g[mk], raw = (g) => (Array.isArray(g) ? g : g.a), P0 = raw(d.p), N0 = raw(d.n), C0 = raw(d.c), n = d.p.length, pool = MP.length && (mk === 'floor' || mk === 'lbRunner' || mk === 'lbDec');
      let lx = 1e9, ly = 0, lz = 0, lu = 0, lv = 0, lw = 0, e = 1;
      for (let q = 0; q < n; q += 3) {
        const x = P0[q], y = P0[q + 1], z = P0[q + 2], nx = N0[q], ny = N0[q + 1], nz = N0[q + 2], ax = x - lx, ay = y - ly, az = z - lz;
        if (ax * ax + ay * ay + az * az > 0.49 || nx * lu + ny * lv + nz * lw < 0.9) { e = light(x, y, z, nx, ny, nz); lx = x; ly = y; lz = z; lu = nx; lv = ny; lw = nz; }
        C0[q] *= e; C0[q + 1] *= e * 0.985; C0[q + 2] *= e * 0.95;
        if (pool) for (const m of MP) if (x > m[0] && x < m[2] && z > m[1] && z < m[3]) { C0[q] *= 1.2; C0[q + 1] *= 1.5; C0[q + 2] *= 1.95; break; }
      }
    }
  }
  // the floor: boards, a grid of two metres (that light needs its corners)
  function ground(w, x0, z0, x1, z1) {
    const c = w.addCollider(x0, -0.6, z0, x1, 0, z1, { surf: 'wood' }); c.vis = true; c.noFire = true; c.mk = 'floor'; const c2 = w.addCollider(x0, -14, z0, x1, -0.6, z1, { surf: 'stone' }); c2.vis = true;
    const G0 = w.batch._grp('floor'); for (let z = z0; z < z1 - 1e-6; z += 2) for (let x = x0; x < x1 - 1e-6; x += 2) { const a = Math.min(x1, x + 2), b = Math.min(z1, z + 2); quad(G0, [[x, 0, b], [a, 0, b], [a, 0, z], [x, 0, z]], [0, 1, 0], [[x / 2, -b / 2], [a / 2, -b / 2], [a / 2, -z / 2], [x / 2, -z / 2]], [1, 1, 1]); }
    if (w._fmask) for (let z = Math.max(0, Math.floor(z0)); z < Math.min(w.D, z1); z++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(w.W, x1); x++) w._fmask[z * w.W + x] = 1;
  }
  // (the fires of the shared builders - a gate's torches, a room's braziers - are lamps here: P's own put aside while a place of this field is built)
  // ---- what may be broken here: volumes stacked as high as a crate (or a crate, as it ever was), a drum of lamp oil, a drum of rolled charts.
  // Their rules are the crate's and the barrel's (props.js); only what is drawn is this field's
  const PR0 = {}, COV = [[0.13, 0.022, 0.014], [0.018, 0.045, 0.03], [0.022, 0.026, 0.07], [0.18, 0.09, 0.035], [0.05, 0.03, 0.02], [0.3, 0.22, 0.12]];
  const ubox = () => tg('ubox', () => { const q = new THREE.BoxGeometry(1, 1, 1); q.translate(0, 0.5, 0); return q; });
  const own = (d, w, n0, x, y, z, ry, draw) => { w.deferred.splice(n0); w.deferred.push((grp) => { const g = new THREE.Group(), B = new G.Batch(); draw(B); B.build(w.mats, g, true, null); g.position.set(x, y || 0, z); g.rotation.y = ry; grp.add(g); d.mesh = g; }); return d; };
  function volumes(B, s, k) {
    const g = ubox(), h = s / 2; for (const a of [-1, 1]) for (const b of [-1, 1]) {
      let y = 0, i = 0; const end = s - (hsh(k, a * 2 + b, 70) < 0.35 ? 0.14 * hsh(k, a + b * 2, 71) : 0);
      while (y < end - 0.03) {
        i++; const q = k + a * 1.7 + b * 3.1 + i * 0.37; let t = 0.05 + 0.055 * hsh(q, i, 72); if (end - y - t < 0.05) t = end - y; const w = h * (0.84 + 0.14 * hsh(q, i, 73)), l = h * (0.86 + 0.12 * hsh(q, i, 74)), c = mul(COV[Math.floor(hsh(q, i, 75) * 6)], 0.8 + 0.6 * hsh(q, i, 76)), m = M4(a * h / 2, y, b * h / 2, 1, 1, 1, (hsh(q, i, 77) - 0.5) * 0.1 + (hsh(q, i, 78) < 0.5 ? Math.PI : 0) + 0), p = (x, yy, z, sx, sy, sz, mk, tint) => B.geo(mk, g, m.clone().multiply(M4(x, yy, z, sx, sy, sz)), { tint });
        p(0, 0, 0, w, 0.007, l, 'lbPaint', c); p(0, t - 0.007, 0, w, 0.007, l, 'lbPaint', c); p(-w / 2 + 0.006, 0, 0, 0.012, t, l, 'lbPaint', c); p(0.008, 0.007, 0, w - 0.03, t - 0.014, l - 0.024, 'lbPage', [0.42, 0.37, 0.27]); if (hsh(q, i, 79) < 0.6) for (const e of [-0.3, 0.3]) p(-w / 2 - 0.0005, t * 0.12, l * e, 0.004, t * 0.76, 0.012, 'lbBrass', [0.8, 0.66, 0.36]);
        y += t;
      }
    }
  }
  function drum(B, hot, k) {
    const c = hot ? [0.24, 0.018, 0.012] : [0.022, 0.04, 0.032], br = [0.8, 0.7, 0.5], R = 0.36; B.geo('lbPaint', tg('drum', () => new THREE.CylinderGeometry(1, 1, 1, 26)), M4(0, 0.48, 0, R, 0.96, R), { tint: c });
    for (const y of [0.02, 0.33, 0.64, 0.95]) B.geo('lbPaint', ringG(0.035), M4(0, y, 0, R, R, R, 0, Math.PI / 2), { tint: mul(c, 0.7) });
    if (hot) { B.geo('lbBrass', cyl(), M4(0.17, 1.0, 0.08, 0.055, 0.09, 0.055), { tint: br }); B.geo('lbBrass', cyl(), M4(-0.12, 0.985, -0.1, 0.035, 0.05, 0.035), { tint: br }); B.geo('lbBrass', cyl(), M4(0, 0.16, R + 0.05, 0.022, 0.12, 0.022, 0, Math.PI / 2), { tint: br }); B.geo('lbBrass', cyl(), M4(0, 0.2, R + 0.09, 0.012, 0.09, 0.012), { tint: br }); const g = tg('drop', () => { const q = new THREE.SphereGeometry(1, 14, 10), a = q.attributes.position; for (let i = 0; i < a.count; i++) if (a.getY(i) > 0) { a.setX(i, a.getX(i) * (1 - a.getY(i) * 0.7)); a.setY(i, a.getY(i) * 1.7); } q.computeVertexNormals(); return q; }); B.geo('lbBrass', g, M4(0, 0.46, R - 0.005, 0.075, 0.085, 0.014), { tint: [1, 0.85, 0.5] }); }
    else { B.geo('lbHole', cyl(), M4(0, 0.965, 0, R * 0.94, 0.004, R * 0.94), {}); for (let i = 0; i < 7; i++) { const a = i * 2.4 + k * 6, q = i ? 0.2 : 0, h = 0.2 + 0.12 * hsh(k, i, 84), e = 0.03 + 0.016 * hsh(k, i, 85), m = M4(Math.cos(a) * q, 0.9 + h / 2, Math.sin(a) * q, e, h + 0.1, e, 0, Math.sin(a) * 0.12, -Math.cos(a) * 0.12); B.geo('lbPage', cyl(), m, { tint: mul([0.95, 0.88, 0.7], 0.8 + 0.4 * hsh(k, i, 86)) }); B.geo('lbHole', cyl(), m.clone().multiply(M4(0, 0.5, 0, 0.45, 0.01, 0.45)), {}); } }
  }
  function lbCrate(w, x, z, y, rng, s) { const k = hsh(x, z, 80); if (k < 0.4) return PR0.crate(w, x, z, y, rng, s); s = s || (rng ? rng.range(0.8, 1.05) : 0.92); const n0 = w.deferred.length; return own(PR0.crate(w, x, z, y, null, s), w, n0, x, y, z, 0, (B) => volumes(B, s, x * 1.3 + z)); }
  function lbBarrel(w, x, z, y, rng, hot) { const n0 = w.deferred.length, k = hsh(x, z, 81); return own(PR0.barrel(w, x, z, y, null, hot), w, n0, x, y, z, k * 6.28, (B) => drum(B, !!hot, k)); }
  const SWAP = { crate: lbCrate, barrel: lbBarrel, torch: (w, x, y, z, dir) => sconce(w, x, y, z, dir), brazier: (w, x, y, z, s, c) => standard(w, x, y, z, s, c), chandelier: (w, x, y, z, top) => crown(w, x, y, z, top), chain: () => {} };
  let busy = false;
  const within = (fn) => { if (busy) return fn(); const PR = G.Props, was = {}; for (const k in SWAP) { was[k] = PR0[k] = PR[k]; PR[k] = SWAP[k]; } busy = true; try { return fn(); } finally { busy = false; for (const k in was) PR[k] = was[k]; } };

  // ================================================================ walls: a case in every bay of them, between pilasters; a balcony's worth of cases over it
  // the wall on side ('N' | 'S' | 'W' | 'E') of a place RW by RD, from a to b along it: what stops you is its face, the cases stand back in it.
  // o.h: how high; o.tiers: [[y0, y1] ...] of the cases (plaster and panel between and over them)
  function wall(w, RW, RD, side, a, b, o) {
    if (b - a < 0.05) return; const T = 3, h = o.h, y0 = o.y0 || 0;
    const ax = side === 'N' || side === 'S' ? 'x' : 'z', at = side === 'N' ? (o.at || 0) : side === 'S' ? (o.at ?? RD) : side === 'W' ? (o.at || 0) : (o.at ?? RW), n = side === 'N' || side === 'W' ? 1 : -1, f = face(ax, at, n, a), L = b - a;
    const c0 = f.P(0, 0, -T), c1 = f.P(L, 0, 0); const c = stop(w, Math.min(c0[0], c1[0]), y0 - 1, Math.min(c0[2], c1[2]), Math.max(c0[0], c1[0]), h + 1, Math.max(c0[2], c1[2]), 'wood'); if (o.nav === false) c.navIgnore = true;
    const B = w.batch, PW = 0.7, tiers = o.tiers || [[0, Math.min(h, 3.6)]], nb = Math.max(1, Math.round((L - PW) / 6.2)), st = (L - PW) / nb;
    const flatW = (u0, ya, u1, yb, d, mk, tint) => { if (yb - ya > 0.01 && u1 - u0 > 0.01) quad(B._grp(mk), [f.P(u0, ya, d), f.P(u1, ya, d), f.P(u1, yb, d), f.P(u0, yb, d)], f.n, [[(a + u0) / 3, ya / 3], [(a + u1) / 3, ya / 3], [(a + u1) / 3, yb / 3], [(a + u0) / 3, yb / 3]], tint || [1, 1, 1]); };
    if (L < 2.2) { bx(B, f, 'lbWood', 0, y0, -0.2, L, h, 0, [0.9, 0.9, 0.9], true); return; }
    // (behind everything, the wall itself)
    flatW(0, y0, L, h, -0.42, 'lbPlaster', [0.75, 0.72, 0.68]);
    for (let i = 0; i <= nb; i++) {
      const u = i * st; bx(B, f, 'lbWood', u, y0, -0.42, u + PW, h, 0, [0.95, 0.94, 0.92], true, 'b');
      bx(B, f, 'lbWood', u + 0.1, y0 + 0.5, 0, u + PW - 0.1, Math.min(h - 0.6, 3.3), 0.03, [1.08, 1.06, 1.02], true); bx(B, f, 'lbWood', u - 0.03, y0, 0, u + PW + 0.03, y0 + 0.3, 0.05, [0.8, 0.8, 0.8]);
    }
    for (let i = 0; i < nb; i++) {
      const u0 = i * st + PW, u1 = (i + 1) * st, l = u1 - u0; if (l < 0.3) continue; let y = y0;
      const skip = o.bare && o.bare(a + (u0 + u1) / 2, l / 2);
      for (const [ya, yb] of tiers) {
        const ff = { P: (u, yy, d) => f.P(u0 + u, yy, d), n: f.n, t: f.t };
        if (ya > y + 0.01) { bx(B, ff, 'lbWood', 0, y, -0.42, l, ya, -0.02, [0.85, 0.84, 0.82]); for (let q = 0; q < Math.round(l / 1.6); q++) { const pw = l / Math.round(l / 1.6), e = q * pw; if (ya - y > 0.35) bx(B, ff, 'lbWood', e + 0.12, y + 0.1, -0.02, e + pw - 0.12, ya - 0.1, 0.005, [1.02, 1, 0.97]); } }
        if (skip) { bx(B, ff, 'lbWood', 0, ya, -0.42, l, yb, -0.02, [0.85, 0.84, 0.82], true); for (let q = 0; q < Math.round(l / 1.6); q++) { const pw = l / Math.round(l / 1.6), e = q * pw; bx(B, ff, 'lbWood', e + 0.12, ya + 0.3, -0.02, e + pw - 0.12, Math.min(yb - 0.3, ya + 2.6), 0.005, [1.02, 1, 0.97], true); } const k = hsh(a + u0, at + ya, 325); if (k < 0.62 && l > 2.4 && yb - ya > 2.6) { const s1 = 0.95 + 0.4 * k; if (k < 0.12 && ya < 0.1) picture(B, ff, l * (0.3 + k * 3), s1 * 0.6 + 0.004, s1, PICS[(k * 97 | 0) % 5], 0, true); else picture(B, ff, l * (0.35 + 0.3 * hsh(at, a + u0, 326)), Math.min(yb - 1, ya + 2.35), s1, PICS[(k * 97 | 0) % 5], (k * 31 % 1 - 0.5) * 0.2); } }
        else caseFront(B, ff, l, ya, yb, { key: (at + 3) * 1.7 + (a + u0) * 2.3 + ya, dep: 0.4, plinth: 0.2, cap: 0.3 });
        { const k = hsh(a + u0, at + ya, 327); if (k < 0.24 && yb < 9) { const fl = k < 0.12, e = 0.6 + k; wdec(B, ff, fl ? l - e / 2 - 0.01 : e / 2 + 0.01, yb - 0.3 - e, e, e, 'web', fl, 0.012); } }
        y = yb;
      }
      if (h > y + 0.01) { flatW(u0, y, u1, h, -0.06, 'lbPlaster'); const k = hsh(a + u0, at, 328), e = Math.min(h - y, 2.4); if (k < 0.5 && e > 0.6) wdec(B, { P: (u, yy, d) => f.P(u0 + u, yy, d), n: f.n, t: f.t }, l * (0.3 + 0.8 * k), h - e, Math.min(l * 0.7, 2.2), e, k < 0.2 ? 'leak' : 'run', k * 40 % 1 < 0.5, -0.054); }
    }
    // (over the cases: a frieze of dark wood where the vaults spring, o.fr)
    { const q = o.fr || h; bx(B, f, 'lbWood', 0, q - 0.5, -0.3, L, q, 0.04, [0.8, 0.8, 0.8]); bx(B, f, 'lbWood', 0, q - 0.08, -0.3, L, q, 0.1, [1, 0.98, 0.95]); }
    // lamps on every other pilaster
    if (o.lamps !== false) for (let i = o.lampAt || 0; i <= nb; i += o.lampEvery || 2) { const p = f.P(i * st + PW / 2, 0, 0.03), dir = side === 'N' ? 'pz' : side === 'S' ? 'nz' : side === 'W' ? 'px' : 'nx'; for (const yl of o.lampY || [2.7]) sconce(w, p[0], yl, p[2], dir); }
  }
  // the ceiling: a row of low vaults of plaster from wall to wall, each from one dark beam to the next, thin ribs across them. y: their
  // crowns; o.rise: how much lower they spring; o.step: from beam to beam, o.first: where the first one lies; o.lap: how far the slab runs on
  // past x0 and x1. (The foes' grid takes a case that runs up into it for ground as high as its top: a second slab close over it leaves no
  // room to stand there)
  const vy = (t) => Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), 2.3)));
  const firstOf = (z0, z1, st) => z0 + ((z1 - z0) % st) / 2;
  function ceiling(w, x0, z0, x1, z1, y, main, o) {
    o = o || {}; const st = o.step || 8, rise = o.rise || RISE, ys = y - rise, lap = o.lap || [3, 3], A = x0 - lap[0], B1 = x1 + lap[1], top = o.top || y + 1.2, B = w.batch, G0 = B._grp('lbPlaster');
    const c = stop(w, A, y, z0 - 3, B1, top, z1 + 3, 'stone'); c.vault = true; if (!o.top) { const c2 = stop(w, A, top + 0.84, z0 - 3, B1, top + 2, z1 + 3, 'stone'); c2.vault = true; } if (main) w.ceilingY = y;
    const nx = Math.max(1, Math.round((x1 - x0) / 5)), X = (i) => x0 + (x1 - x0) * i / nx, N = 8, hard = (za, zb, yy) => { const q = stop(w, x0, yy, za, x1, y + 0.1, zb, 'wood'); q.navIgnore = true; };
    let z = (o.first ?? firstOf(z0, z1, st)); while (z > z0) z -= st;
    for (; z < z1; z += st) {
      // (the vault from this beam to the next, as much of it as is in the place)
      const ya = (t) => ys + rise * vy(t);
      for (let k = 0; k < N; k++) {
        const t0 = Math.max(k / N, (z0 - z) / st), t1 = Math.min((k + 1) / N, (z1 - z) / st); if (t1 - t0 < 1e-4) continue;
        const za = z + st * t0, zb = z + st * t1, a = ya(t0), b = ya(t1), l = Math.hypot(zb - za, b - a), n = [0, -(zb - za) / l, (b - a) / l], v0 = z + st * t0, v1 = v0 + l;
        for (let i = 0; i < nx; i++) quad(G0, [[X(i), a, za], [X(i + 1), a, za], [X(i + 1), b, zb], [X(i), b, zb]], n, [[X(i) / 3, v0 / 3], [X(i + 1) / 3, v0 / 3], [X(i + 1) / 3, v1 / 3], [X(i) / 3, v1 / 3]], [0.92, 0.88, 0.82]);
        for (let i = 0; i <= nx; i++) { const x = Math.min(x1 - 0.07, Math.max(x0 + 0.07, X(i))), g = B._grp('woodDark'), T = [1.6, 1.48, 1.35], d = 0.14, uv = [[0, 0], [0.1, 0], [0.1, 1], [0, 1]]; quad(g, [[x - 0.07, a - d, za], [x + 0.07, a - d, za], [x + 0.07, b - d, zb], [x - 0.07, b - d, zb]], n, uv, T); for (const s of [-1, 1]) quad(g, [[x + s * 0.07, a - d, za], [x + s * 0.07, b - d, zb], [x + s * 0.07, b, zb], [x + s * 0.07, a, za]], [s, 0, 0], uv, T); }
      }
      // (where the rain came through: a stain on the vault, each part of it on its own flat of the plaster)
      for (let i = 0; i < nx; i++) { const k = hsh(X(i), z, 329); if (k > 0.2) continue; const w2 = Math.min((X(i + 1) - X(i)) * 0.45, 1.3 + 2 * k), xm = X(i) + (X(i + 1) - X(i)) * 0.5, L = Math.round(Math.min(N * 0.5, Math.max(2, w2 * 2 / (st / N)))), k0 = 1 + Math.floor(hsh(z, X(i), 330) * (N - 1 - L)), C = DK('ring', k < 0.1); for (let j = 0; j < L; j++) { const t0 = (k0 + j) / N, t1 = (k0 + j + 1) / N, za = z + st * t0, zb = z + st * t1; if (za < z0 || zb > z1) continue; const a = ya(t0), b = ya(t1), l = Math.hypot(zb - za, b - a), n = [0, -(zb - za) / l, (b - a) / l], e = (q, v) => [q[0], q[1] + n[1] * v, q[2] + n[2] * v], V1 = (u, v) => [C[u ? 1 : 0][0], C[0][1] + (C[3][1] - C[0][1]) * v]; quad(B._grp('lbDec'), [e([xm - w2, a, za], 0.008), e([xm + w2, a, za], 0.008), e([xm + w2, b, zb], 0.008), e([xm - w2, b, zb], 0.008)], n, [V1(0, j / L), V1(1, j / L), V1(1, (j + 1) / L), V1(0, (j + 1) / L)], [0.62, 0.54, 0.44]); } }
      // (what stops a shot, a hook, a head under it: the beam, and the vault's haunches in steps)
      for (const [q, h] of [[0.9, rise * 0.45], [0.4, 0]]) { if (z - q < z1 && z + q > z0 && z > z0 - 0.3) hard(Math.max(z0, z - q), Math.min(z1, z + q), ys + h - (h ? 0 : 0.7)); }
      if (z > z0 - 0.3) { B.flat('woodDark', x0, ys - 0.62, z - 0.3, x1, ys + 0.3, z + 0.3, { uv: 1.6, grad: false, tint: [1.8, 1.65, 1.5] }); B.flat('woodDark', x0, ys - 0.7, z - 0.38, x1, ys - 0.62, z + 0.38, { uv: 1.6, grad: false, tint: [1.8, 1.65, 1.5] }); B.flat('woodDark', x0, ys - 0.1, z - 0.4, x1, ys + 0.02, z + 0.4, { uv: 1.6, grad: false }); (w.visBoxes || (w.visBoxes = [])).push([x0, ys - 0.7, z - 0.38, x1, ys + 0.3, z + 0.38]); }
    }
    return c;
  }
  // The great vault down the middle (cx - VW .. cx + VW): on either side a wall over the aisles' beams with a window to each bay, the barrel
  // from SPR to CRN with a rib over every row; at its north end, over the gates, one window as wide as it is: what one goes toward.
  // The moon comes in from the west: its shafts, and where they fall
  const TOP = 20.4, arch = (VW, dx) => { const h = CRN - SPR, R = (VW * VW + h * h) / (2 * h); return CRN - R + Math.sqrt(R * R - dx * dx); };
  function nave(w, D, VW, piers) {
    const cx = W / 2, B = w.batch, G0 = B._grp('lbPlaster'), M = 12, y0 = TALL - 0.9, xs = []; for (let i = 0; i <= M; i++) xs.push(-VW + 2 * VW * i / M);
    const c2 = stop(w, -3, TOP + 0.84, -3, W + 3, TOP + 2, D + 3, 'stone'); c2.vault = true;
    for (let i = 0; i < M; i++) {
      const c = stop(w, cx + xs[i], arch(VW, (xs[i] + xs[i + 1]) / 2), -3, cx + xs[i + 1], TOP, D + 3, 'stone'); c.vault = true;
      const a = arch(VW, xs[i]), b = arch(VW, xs[i + 1]), l = Math.hypot(xs[i + 1] - xs[i], b - a), n = [(b - a) / l, -(xs[i + 1] - xs[i]) / l, 0], nz = Math.round(D / 4);
      for (let j = 0; j < nz; j++) { const za = D * j / nz, zb = D * (j + 1) / nz, u0 = i * l / 3, u1 = u0 + l / 3; quad(G0, [[cx + xs[i], a, za], [cx + xs[i + 1], b, za], [cx + xs[i + 1], b, zb], [cx + xs[i], a, zb]], n, [[u0, za / 3], [u1, za / 3], [u1, zb / 3], [u0, zb / 3]], [1.0, 0.97, 0.9]); const k = hsh(xs[i], j, 331); if (k < 0.15) { const P = (u, v) => [cx + xs[i] + (xs[i + 1] - xs[i]) * u + n[0] * 0.01, a + (b - a) * u + n[1] * 0.01, za + (zb - za) * v], h = Math.min(0.48, l / (zb - za) * 0.5); quad(B._grp('lbDec'), [P(0, 0.5 - h), P(1, 0.5 - h), P(1, 0.5 + h), P(0, 0.5 + h)], n, DK('ring', k < 0.07), [0.62, 0.54, 0.44]); } }
      const g = B._grp('woodDark'), T = [1.7, 1.56, 1.42], uv = [[0, 0], [1, 0], [1, 0.3], [0, 0.3]];
      for (let z = 1; z < D; z += 8) { const d = 0.45, hw = 0.24, P = (x, y, q) => [cx + x, y, z + q]; quad(g, [P(xs[i], a - d, -hw), P(xs[i + 1], b - d, -hw), P(xs[i + 1], b - d, hw), P(xs[i], a - d, hw)], n, uv, T); for (const s of [-1, 1]) quad(g, [P(xs[i], a - d, s * hw), P(xs[i + 1], b - d, s * hw), P(xs[i + 1], b, s * hw), P(xs[i], a, s * hw)], [0, 0, s], uv, mul(T, 0.85)); }
    }
    for (const q of [-0.5, 0, 0.5]) { const x = cx + q * VW, y = arch(VW, q * VW); B.flat('woodDark', x - 0.14, y - 0.3, 0, x + 0.14, y + 0.1, D, { uv: 1.6, grad: false, tint: [1.7, 1.56, 1.42] }); }
    const moon = (k) => [0.30 * k, 0.40 * k, 0.60 * k];
    for (const s of [-1, 1]) {
      const X = cx + s * VW, f = face('z', X, -s, 0), fo = face('z', X + s * 0.5, s, 0);
      const c = stop(w, Math.min(X, X + s * 0.5), y0, 0, Math.max(X, X + s * 0.5), HT + 0.1, D, 'wood'); c.navIgnore = true;
      // (the beam the piers bear, moulded; the wall over it, both its faces)
      for (const [F, h] of [[f, 0.1], [fo, 0.08]]) { bx(B, F, 'lbWood', 0, y0, -0.25, D, y0 + 0.9, h, [1, 0.98, 0.95]); bx(B, F, 'lbWood', 0, y0 + 0.8, 0, D, y0 + 0.92, h + 0.12, [1.1, 1.06, 1]); }
      const pl = (F, a, ya, b, yb, d, k) => quad(G0, [F.P(a, ya, d), F.P(b, ya, d), F.P(b, yb, d), F.P(a, yb, d)], F.n, [[a / 3, ya / 3], [b / 3, ya / 3], [b / 3, yb / 3], [a / 3, yb / 3]], [k, k * 0.96, k * 0.88]);
      for (let z = -7; z < D; z += 8) {
        const a = Math.max(0, z), b = Math.min(D, z + 8), m = z + 4, q0 = m - 2.6, q1 = m + 2.6, h0 = HT + 0.35, h1 = SPR - 0.2; pl(fo, a, y0 + 0.9, b, HT + 0.05, 0, 0.8);
        if (q0 < 0.4 || q1 > D - 0.4) { pl(f, a, y0 + 0.9, b, SPR, 0, 0.9); continue; }
        pl(f, a, y0 + 0.9, b, h0, 0, 0.9); pl(f, a, h0, q0, SPR, 0, 0.9); pl(f, q1, h0, b, SPR, 0, 0.9); pl(f, q0, h1, q1, SPR, 0, 0.9); { const k = hsh(X, z, 332); if (k < 0.55) wdec(B, f, k < 0.28 ? a + 0.66 : b - 0.66, h0 - 0.2, 1.1, SPR - h0 + 0.1, k * 10 % 1 < 0.5 ? 'leak' : 'run', k < 0.28, 0.006); if (k > 0.3) wdec(B, f, m, h0, q1 - q0, 1.1, 'scratch', k > 0.6, -0.19); }
        quad(B._grp('lbMoon'), [f.P(q0, h0, -0.22), f.P(q1, h0, -0.22), f.P(q1, h1, -0.22), f.P(q0, h1, -0.22)], f.n, [[0, 0], [1, 0], [1, 1], [0, 1]], [moon(0.7), moon(0.7), moon(1.25), moon(1.25)]);
        bx(B, f, 'lbWood', q0 - 0.16, h0 - 0.16, -0.25, q1 + 0.16, h0, 0.12, [1.05, 1.02, 0.98], false, ''); bx(B, f, 'lbWood', q0 - 0.16, h1, -0.25, q1 + 0.16, h1 + 0.14, 0.08, [1, 0.98, 0.95], false, ''); for (const u of [q0 - 0.16, q1]) bx(B, f, 'lbWood', u, h0, -0.25, u + 0.16, h1, 0.06, [1, 0.98, 0.95], true, '');
        for (let i = 1; i < 6; i++) { const u = q0 + (q1 - q0) * i / 6, t = i % 2 ? 0.025 : 0.05; bx(B, f, 'lbHole', u - t, h0, -0.2, u + t, h1, -0.12 + t, [2, 1.8, 1.6]); } bx(B, f, 'lbHole', q0, (h0 + h1) / 2 + 0.25, -0.2, q1, (h0 + h1) / 2 + 0.31, -0.1, [2, 1.8, 1.6]);
      }
      for (const u of [0]) bx(B, f, 'lbWood', u, SPR - 0.06, -0.1, D, SPR + 0.16, 0.16, [0.95, 0.93, 0.9]);
    }
    // the piers: square, panelled, a foot and a head, two brackets up to the beam along the vault
    for (const p of piers) {
      const h = 0.34, x = p.x, z = p.z, c = stop(w, x - h, 0, z - h, x + h, TALL, z + h); if (p.y0) c.navIgnore = true;
      for (const [ax, at, n, a0] of [['x', z + h, 1, x - h], ['x', z - h, -1, x - h], ['z', x + h, 1, z - h], ['z', x - h, -1, z - h]]) {
        const F = face(ax, at, n, a0), y = p.y0, L = h * 2; bx(B, F, 'lbWood', 0, y, -0.05, L, TALL - 0.6, 0, [1, 0.98, 0.95], true); bx(B, F, 'lbWood', 0, y, 0, L, y + 0.35, 0.06, [0.85, 0.84, 0.82]); for (const e of [y + 0.5, y + (TALL - y) * 0.5]) bx(B, F, 'lbWood', 0.12, e, 0, L - 0.12, e + (TALL - y) * 0.5 - 1.1, 0.025, [1.12, 1.08, 1.02], true); bx(B, F, 'lbWood', -0.04, TALL - 1.25, 0, L + 0.04, TALL - 0.9, 0.1, [1.1, 1.06, 1]);
      }
      for (const s of [-1, 1]) { const q = stop(w, x - 0.14, y0 - 0.95, Math.min(z + s * h, z + s * (h + 0.95)), x + 0.14, y0, Math.max(z + s * h, z + s * (h + 0.95))); q.navIgnore = true; const g = B._grp('lbWood'), K = 5, P = (k) => { const a = k / K * Math.PI / 2; return [z + s * (h + 1.9 * (1 - Math.cos(a))), y0 - 1.9 * (1 - Math.sin(a))]; }; for (let k = 0; k < K; k++) { const [za, a] = P(k), [zb, b] = P(k + 1), uv = [[0, 0], [0.2, 0], [0.2, 0.4], [0, 0.4]]; const nn = [0, -Math.abs(zb - za), s * (b - a)], l = Math.hypot(nn[1], nn[2]); quad(g, [[x - 0.14, a, za], [x + 0.14, a, za], [x + 0.14, b, zb], [x - 0.14, b, zb]], [0, nn[1] / l, nn[2] / l], uv, [1.05, 1.02, 0.98]); for (const e of [-1, 1]) quad(g, [[x + e * 0.14, a, za], [x + e * 0.14, b, zb], [x + e * 0.14, b + 0.3, zb], [x + e * 0.14, a + 0.3, za]], [e, 0, 0], uv, [0.9, 0.88, 0.85]); } }
    }
    // the two ends: plaster up into the vault; the north one nearly all glass
    const end = (z, n, lit) => {
      const f = face('x', z, n, cx), N = 16, E = VW - 1.3, lo = HT + 0.55, yt = (x) => arch(VW, x) - 0.55, pn = (a, ya, yb, b, yc, yd, d, mk, c0, c1) => quad(B._grp(mk), [f.P(a, ya, d), f.P(b, yc, d), f.P(b, yd, d), f.P(a, yb, d)], f.n, [[a / 3, ya / 3], [b / 3, yc / 3], [b / 3, yd / 3], [a / 3, yb / 3]], c1 ? [c0, c0, c1, c1] : c0), K = [0.95, 0.91, 0.84];
      const c = stop(w, cx - VW, HT, n > 0 ? -3 : D, cx + VW, TOP, n > 0 ? 0 : D + 3, 'stone'); c.navIgnore = true;
      if (!lit) { for (let i = 0; i < N; i++) { const a = -VW + 2 * VW * i / N, b = -VW + 2 * VW * (i + 1) / N; pn(a, HT - 0.1, arch(VW, a), b, HT - 0.1, arch(VW, b), 0.02, 'lbPlaster', K); } for (const q of [-0.5, 0, 0.5]) bx(B, f, 'lbWood', q * VW - 0.2, HT - 0.1, 0.02, q * VW + 0.2, arch(VW, q * VW) + 0.05, 0.14, [1, 0.98, 0.95], true); return; }
      pn(-VW, HT - 0.1, lo, VW, HT - 0.1, lo, 0.02, 'lbPlaster', K); for (const s of [-1, 1]) { const a = s < 0 ? -VW : E, b = s < 0 ? -E : VW; pn(a, lo, arch(VW, a), b, lo, arch(VW, b), 0.02, 'lbPlaster', K); }
      for (let i = 0; i < N; i++) { const a = -E + 2 * E * i / N, b = -E + 2 * E * (i + 1) / N; pn(a, lo, yt(a), b, lo, yt(b), -0.3, 'lbMoon', moon(1.5), moon(3)); pn(a, yt(a), arch(VW, a), b, yt(b), arch(VW, b), 0.02, 'lbPlaster', K); pn(a, yt(a) - 0.05, yt(a) + 0.16, b, yt(b) - 0.05, yt(b) + 0.16, 0.1, 'lbWood', [1.1, 1.06, 1]); quad(B._grp('lbWood'), [f.P(a, yt(a) - 0.05, -0.3), f.P(b, yt(b) - 0.05, -0.3), f.P(b, yt(b) - 0.05, 0.1), f.P(a, yt(a) - 0.05, 0.1)], [0, -1, 0], [[0, 0], [1, 0], [1, 0.3], [0, 0.3]], [0.8, 0.78, 0.75]); }
      for (let i = 0; i <= N; i++) { const a = -E + 2 * E * i / N, t = i % 4 ? 0.035 : 0.12; bx(B, f, i % 4 ? 'lbHole' : 'lbWood', a - t, lo, -0.28, a + t, yt(a) + 0.02, i % 4 ? -0.16 : 0.08, i % 4 ? [2, 1.8, 1.6] : [1.05, 1.02, 0.98], true); }
      for (const y of [lo + 1.25, lo + 2.5]) bx(B, f, 'lbHole', -E, y, -0.28, E, y + 0.06, -0.16, [2, 1.8, 1.6]); bx(B, f, 'lbWood', -E - 0.2, lo - 0.2, -0.3, E + 0.2, lo, 0.16, [1.1, 1.06, 1], false, '');
    };
    end(0, 1, true); end(D, -1, false);
    w.addLight(cx, HT - 1.5, 5, { flame: 0, emit: false, intensity: 20, range: 26, color: '#a9c2ee', prio: 1.6, steady: true }); w.addLight(cx, 7, 19, { flame: 0, emit: false, intensity: 9, range: 18, color: '#a9c2ee', prio: 1.1, steady: true });
    // the moon's shafts, every other window of the west side
    const Mp = (w._lbM = w._lbM || []), Q = []; for (let z = 5; z < D - 4; z += 16) { const xa = cx - VW + 6.5, xb = xa + 4.4; Mp.push([xa - 0.6, z - 3.2, xb + 0.6, z + 3.2]); for (const dz of [-1.7, 1.7]) Q.push([cx - VW + 0.1, HT + 0.35, SPR - 0.2, xa, xb, z + dz]); }
    Mp.push([cx - 5, 0, cx + 5, 15]);
    (w._lbAir || (w._lbAir = [])).push(...Q.map(([x, a, b, xa, xb, z]) => [x + 1, 1, z - 0.9, xa + 1.5, a, z + 0.9, 34, 0.85]));
    w.deferred.push((grp) => {
      const g = new THREE.BufferGeometry(), p = [], u = [], ix = []; for (const [x, a, b, xa, xb, z] of Q) { const n = p.length / 3; p.push(x, b, z, x, a, z, xa, 0.05, z, xb, 0.05, z); u.push(0, 1, 1, 1, 1, 0, 0, 0); ix.push(n, n + 1, n + 2, n, n + 2, n + 3); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(u), 2)); g.setIndex(ix);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: G.Tex.spr.lightshaft, color: 0x9db8e8, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.renderOrder = 8; m.name = 'library-moon'; grp.add(m);
    });
  }
  const beamZs = (z0, z1, st) => { const L = []; for (let z = z0 + ((z1 - z0) % st) / 2; z < z1 + 0.1; z += st) L.push(z); return L; };
  // what a gate needs of the walls: the stretches of wall between the gates' own (perimeter, walls: false, stub)
  const STUB = 1.9;
  function gateWalls(w, RW, RD, gxs, o, south) {
    let a = 0; for (const g of gxs) { wall(w, RW, RD, 'N', a, g - 2.5 - STUB, o); a = g + 2.5 + STUB; } wall(w, RW, RD, 'N', a, RW, o);
    // (over each gate's frame a panel of plaster in dark wood: the gate's sign hangs clear before it, 1.2 m off the wall)
    for (const g of gxs) over(w, g, 0, 1, o.h);
    if (south !== false) { wall(w, RW, RD, 'S', 0, RW / 2 - 4.6 - STUB, o); wall(w, RW, RD, 'S', RW / 2 + 4.6 + STUB, RW, o); if (!w.arrCove) over(w, RW / 2, RD, -1, o.h); }
  }
  function over(w, x, z, n, h) {
    if (h < 9.4) return; const d = 0.5, f = face('x', z, n, x - 4.75), B = w.batch, z1 = z + n * d;
    const c = stop(w, x - 4.75, 8.9, Math.min(z, z1), x + 4.75, h, Math.max(z, z1), 'wood'); c.navIgnore = true; c.gateFrame = true;
    bx(B, f, 'lbPlaster', 0, 8.9, 0, 9.5, h, d - 0.08, [0.8, 0.77, 0.7]); for (const [a, b] of [[0, 0.35], [9.15, 9.5]]) bx(B, f, 'lbWood', a, 8.9, 0, b, h, d, [0.95, 0.94, 0.92], true); { const k = hsh(x, z, 333), e = Math.min(2.6, h - 9.7); for (const u of k < 0.5 ? [2.2] : [2.6, 7.1]) if (e > 0.6) wdec(B, f, u, h - 0.5 - e, 2, e, (k * 20 + u) % 1 < 0.5 ? 'leak' : 'run', k < 0.3, d - 0.07); } bx(B, f, 'lbWood', 0.35, 8.9, 0, 9.15, 9.2, d, [0.95, 0.94, 0.92]); bx(B, f, 'lbWood', 0.35, h - 0.5, 0, 9.15, h, d, [0.85, 0.84, 0.82]);
  }
  // a strip of carpet from (x0, z0) to (x1, z1), its border along its longer sides
  // flat: no rucks in it (a guardian's floor). Its far end (z1, or x1) lies folded over where its length lets it
  function runner(w, x0, z0, x1, z1, k, flat) {
    const lz = z1 - z0 >= x1 - x0, y = 0.012 + (k || 0) * 0.004, L = lz ? z1 - z0 : x1 - x0, r = L / 1.6, G0 = w.batch._grp('lbRunner');
    const fold = !flat && lz && L > 14 ? 0.75 : 0, S = [0]; for (let u = 2; u < L - 0.5; u += 2) S.push(u); S.push(L); if (fold) S[0] = fold;
    // (the rucks: a hand high at the most, across it)
    const RK = []; if (!flat && lz) for (let u = 4; u < L - 3; u += 5.3) { const q = hsh(x0 + u, z0, 334); if (q < 0.5) { const c = u + q * 3, w1 = 0.2 + 0.2 * q; RK.push([c, w1, 0.035 + 0.05 * q]); for (let j = -3; j <= 3; j++) S.push(c + w1 * j / 3); } } S.sort((a, b) => a - b);
    const hy = (u) => { for (const [c, w1, h] of RK) { const e = Math.abs(u - c) / w1; if (e < 1) return y + h * (0.5 + 0.5 * Math.cos(e * Math.PI)); } return y; }, at2 = (v, u, yy) => (lz ? [v ? x1 : x0, yy, z1 - u] : [x0 + u, yy, v ? z1 : z0]);
    for (let i = 0; i < S.length - 1; i++) { const a = S[i], b = S[i + 1]; if (b - a < 1e-4) continue; const ya = hy(a), yb = hy(b), l = Math.hypot(b - a, yb - ya), s = (yb - ya) / l, n = lz ? [0, (b - a) / l, s] : [-s, (b - a) / l, 0], t = 1.35 * (1 - 0.5 * Math.abs(s)), ra = a / 1.6, rb = b / 1.6; quad(G0, [at2(0, a, ya), at2(1, a, ya), at2(1, b, yb), at2(0, b, yb)], n, [[0, ra], [1, ra], [1, rb], [0, rb]], [t, t, t]); }
    if (fold) { // (its end turned back over itself: round, then the under side of it, not quite straight)
      const g = w.batch._grp('lbSheet'), r1 = 0.035, M = 5, P = (v, j) => { const q = j / M * Math.PI; return at2(v, fold - Math.sin(q) * r1 * 1.4, y + r1 * (1 - Math.cos(q))); }, bk = [0.42, 0.34, 0.25]; for (let j = 0; j < M; j++) { const q = (j + 0.5) / M * Math.PI; quad(j < 2 ? G0 : g, [P(0, j), P(1, j), P(1, j + 1), P(0, j + 1)], [0, -Math.cos(q), Math.sin(q)], [[0, 0.4], [1, 0.4], [1, 0.45], [0, 0.45]], j < 2 ? [0.9, 0.9, 0.9] : mul(bk, 0.7 + 0.06 * j)); }
      const e0 = fold * 1.9, e1 = fold * 2.15, yt = y + 0.006; quad(g, [at2(0, fold, y + r1 * 2), at2(1, fold, y + r1 * 2), [x1 + 0.03, yt, z1 - e1], [x0 + 0.02, yt, z1 - e0]], [0, 1, 0], [[0, 0], [3.2, 0], [3.2, 0.9], [0, 0.7]], [bk, bk, mul(bk, 1.15), mul(bk, 1.15)]); }
    (w.paved || (w.paved = [])).push([x0, z0, x1, z1, y]);
  }

  // ================================================================ the area
  // a railing of turned balusters along a face, u0..u1, its foot at y: you see through it and it stops you
  function railing(w, ax, at, u0, u1, y) {
    if (u1 - u0 < 0.15) return; const f = face(ax, at, 1, u0), L = u1 - u0, B = w.batch, bal = tg('bal', () => new THREE.LatheGeometry([[0.028, 0], [0.028, 0.08], [0.014, 0.13], [0.03, 0.3], [0.012, 0.62], [0.024, 0.72]].map(([r, h]) => new THREE.Vector2(r, h)), 6));
    bx(B, f, 'lbWood', 0, y, -0.06, L, y + 0.1, 0.06, [0.8, 0.8, 0.8], false, ''); bx(B, f, 'lbWood', 0, y + 0.88, -0.05, L, y + 0.93, 0.05, [0.95, 0.95, 0.95], false, ''); bx(B, f, 'lbWood', 0, y + 0.93, -0.075, L, y + 0.98, 0.075, [1.1, 1.08, 1.05], false, '');
    const n = Math.max(1, Math.round(L / 0.24)); for (let i = 0; i < n; i++) { const p = f.P((i + 0.5) * L / n, y + 0.1, 0); B.geo('lbShelf', bal, M4(p[0], p[1], p[2], 1, 1, 1), { tint: [1.1, 1.05, 1] }); }
    const np = Math.max(1, Math.round(L / 3)); for (let i = 0; i <= np; i++) { const u = Math.min(L - 0.07, Math.max(0.07, i * L / np)); bx(B, f, 'lbWood', u - 0.07, y, -0.07, u + 0.07, y + 1.06, 0.07, [0.9, 0.9, 0.9], true, ''); }
    const p0 = f.P(0, 0, -0.07), p1 = f.P(L, 0, 0.07), c = w.addCollider(p0[0], y, p0[2], p1[0], y + 1.0, p1[2], { surf: 'wood', tag: 'grate' }); c.noFire = true; c.vis = true; w.openWork(c, [[p0[0], y, p0[2], p1[0], y + 0.1, p1[2]], [p0[0], y + 0.88, p0[2], p1[0], y + 0.98, p1[2]]]);
  }
  // a floor up at y: boards on a dark frame, its under side coffered
  const UND = [2.3, 2.1, 1.9];
  function deck(w, x0, z0, x1, z1, y, tag) {
    const c = w.addCollider(x0, y - 0.35, z0, x1, y, z1, { surf: 'wood', tag }); c.vis = true; c.noFire = true; c.mk = 'floor';
    w.batch.flat('floor', x0, y - 0.05, z0, x1, y, z1, { uv: 2, grad: false, skip: { bottom: true } }); w.batch.flat('woodDark', x0 - 0.05, y - 0.35, z0 - 0.05, x1 + 0.05, y - 0.05, z1 + 0.05, { uv: 1.6, grad: false, tint: UND }); w.batch.flat('woodDark', x0 - 0.09, y - 0.14, z0 - 0.09, x1 + 0.09, y - 0.05, z1 + 0.09, { uv: 1.6, grad: false });
    const ax = x1 - x0 > z1 - z0, L = ax ? x1 - x0 : z1 - z0; for (let u = 1; u < L; u += 2) { if (ax) w.batch.flat('woodDark', x0 + u - 0.1, y - 0.5, z0, x0 + u + 0.1, y - 0.35, z1, { uv: 1.6, grad: false, tint: UND }); else w.batch.flat('woodDark', x0, y - 0.5, z0 + u - 0.1, x1, y - 0.35, z0 + u + 0.1, { uv: 1.6, grad: false, tint: UND }); }
  }
  // a post of turned iron under a deck, painted dark green, its foot and head of brass
  function post(w, x, z, y) {
    const B = w.batch, gr = { tint: [0.018, 0.036, 0.026] }, br = { tint: [0.75, 0.66, 0.5] };
    B.geo('lbPaint', cyl(), M4(x, y / 2, z, 0.13, y, 0.13), gr); B.geo('lbPaint', cyl(), M4(x, 0.12, z, 0.24, 0.24, 0.24), gr); B.geo('lbBrass', cyl(), M4(x, 0.27, z, 0.18, 0.06, 0.18), br); B.geo('lbBrass', cyl(), M4(x, y - 0.42, z, 0.17, 0.06, 0.17), br); B.geo('lbPaint', cyl(), M4(x, y - 0.2, z, 0.22, 0.4, 0.22), gr);
    const c = w.addCollider(x - 0.17, 0, z - 0.17, x + 0.17, y, z + 0.17, { surf: 'metal' }); c.vis = true; c.noFire = true;
  }
  // a reader's desk, 3.2 by 1.4 m: panelled down to the floor, a top let with green leather, two lamps, what was being read
  function desk(w, x, z, al, key) {
    const hx = al ? 1.6 : 0.7, hz = al ? 0.7 : 1.6, h = 0.86, B = w.batch;
    const c = stop(w, x - hx, 0, z - hz, x + hx, h, z + hz);
    for (const [ax, at, n, a0, L] of [['x', z + hz - 0.06, 1, x - hx + 0.06, hx * 2 - 0.12], ['x', z - hz + 0.06, -1, x - hx + 0.06, hx * 2 - 0.12], ['z', x + hx - 0.06, 1, z - hz + 0.06, hz * 2 - 0.12], ['z', x - hx + 0.06, -1, z - hz + 0.06, hz * 2 - 0.12]]) {
      const f = face(ax, at, n, a0); bx(B, f, 'lbWood', 0, 0, -0.04, L, h - 0.06, 0, [0.9, 0.9, 0.9], true); bx(B, f, 'lbWood', 0, 0, 0, L, 0.12, 0.03, [0.75, 0.75, 0.75]);
      const k = Math.max(1, Math.round(L / 0.8)); for (let i = 0; i < k; i++) bx(B, f, 'lbWood', i * L / k + 0.07, 0.2, 0, (i + 1) * L / k - 0.07, h - 0.16, 0.022, [1.08, 1.05, 1]);
    }
    const f = face('x', z, 1, x - hx); bx(B, f, 'lbWood', 0, h - 0.06, -hz, hx * 2, h, hz, [1.05, 1.03, 1], false, '');
    quad(B._grp('lbPaint'), [[x - hx + 0.1, h + 0.002, z + hz - 0.1], [x + hx - 0.1, h + 0.002, z + hz - 0.1], [x + hx - 0.1, h + 0.002, z - hz + 0.1], [x - hx + 0.1, h + 0.002, z - hz + 0.1]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.012, 0.042, 0.026]);
    const cov = hsh(x, z, 335) < 0.36; for (const s of [-1, 1]) deskLamp(w, x + (al ? s * 0.8 : 0), h, z + (al ? 0 : s * 0.8), al ? 0 : Math.PI / 2, s < 0, cov); if (cov) { sheet(B, x - hx, x + hx, z, h, hz); return c; }
    hdec(B, x + (al ? 0.3 : 0), h + 0.0035, z + (al ? 0 : 0.3), 0.8, hsh(x, z, 336) < 0.5 ? 'paper' : 'paper2', hsh(z, x, 337) * 6.28, [0.8, 0.77, 0.68]);
    for (let i = 0; i < 5; i++) { const u = (hsh(x, z, 20 + i) - 0.5) * 2.6, v = (hsh(x, z, 30 + i) - 0.5) * 0.8; if (Math.abs(Math.abs(u) - 0.8) < 0.32 && Math.abs(v) < 0.3) continue; openBook(B, x + (al ? u : v), h + 0.003, z + (al ? v : u), hsh(x, z, 40 + i) * 6.28, key + i); }
    return c;
  }
  // a book left open, or shut
  function openBook(B, x, y, z, ry, k) {
    const m = M4(x, y, z, 1, 1, 1, ry), h = hsh(k, x, 50), col = [[0.13, 0.022, 0.014], [0.018, 0.045, 0.03], [0.022, 0.026, 0.07], [0.18, 0.09, 0.035]][Math.floor(h * 4)], g = tg('ubox', () => { const q = new THREE.BoxGeometry(1, 1, 1); q.translate(0, 0.5, 0); return q; });
    if (h < 0.45) { B.geo('lbPaint', g, m.clone().multiply(M4(0, 0, 0, 0.42, 0.008, 0.29)), { tint: col }); for (const s of [-1, 1]) B.geo('lbPage', g, m.clone().multiply(M4(s * 0.1, 0.006, 0, 0.195, 0.022, 0.27, 0, 0, s * 0.06)), { tint: [0.95, 0.92, 0.82] }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) B.geo('lbPaint', tg('line', () => { const q = new THREE.PlaneGeometry(1, 1); q.rotateX(-Math.PI / 2); return q; }), m.clone().multiply(M4(s * 0.1, 0.0335, -0.1 + i * 0.036, 0.14, 1, 0.007, 0, 0, s * 0.06)), { tint: [0.006, 0.004, 0.002] }); }
    else { let yy = 0; const n = 1 + Math.floor(hsh(k, z, 51) * 3); for (let i = 0; i < n; i++) { const t = 0.035 + 0.03 * hsh(k, i, 52), a = (hsh(k, i, 53) - 0.5) * 0.7, c = mul(col, 0.7 + 0.7 * hsh(k, i, 54)), q = m.clone().multiply(M4(0, yy, 0, 1, 1, 1, a)); B.geo('lbPaint', g, q.clone().multiply(M4(0, 0, 0, 0.21, 0.006, 0.29)), { tint: c }); B.geo('lbPage', g, q.clone().multiply(M4(0.004, 0.006, 0, 0.19, t - 0.012, 0.275)), {}); B.geo('lbPaint', g, q.clone().multiply(M4(0, t - 0.006, 0, 0.21, 0.006, 0.29)), { tint: c }); B.geo('lbPaint', g, q.clone().multiply(M4(-0.1, 0, 0, 0.012, t, 0.29)), { tint: c }); yy += t; } }
  }
  // a ladder up to a gallery's edge at y1, on the side dir points from (x, z): strata.js climbs it
  function ladder(w, x, z, y1, dir) {
    (w.ladders = w.ladders || []).push({ x, z, y0: 0, y1, dir });
    const f = dir[0] ? face('z', x + dir[0] * 0.38, -dir[0], z - 0.3) : face('x', z + dir[1] * 0.38, -dir[1], x - 0.3), B = w.batch;
    for (const u of [0, 0.54]) bx(B, f, 'lbWood', u, 0, -0.05, u + 0.06, y1 + 1.0, 0.03, [1.25, 1.15, 1.05], true, '');
    for (let y = 0.3; y < y1 + 0.9; y += 0.3) bx(B, f, 'lbWood', 0.06, y, -0.03, 0.54, y + 0.04, 0.02, [1.3, 1.2, 1.1], false, '');
    for (const u of [-0.015, 0.525]) { bx(B, f, 'lbBrass', u, y1 - 0.3, -0.08, u + 0.09, y1 - 0.2, 0.04, [0.9, 0.8, 0.6], false, ''); bx(B, f, 'lbBrass', u, 0, -0.06, u + 0.09, 0.07, 0.04, [0.9, 0.8, 0.6], false, ''); }
  }

  // ---- a case that moves: its box (filed over its whole way), its body, its rails. a0..a1: the opening it runs in, about z
  function moving(w, s, z, rng, i) {
    const x0 = s.a0 + (s.k === 'bay' ? GAPE : 0), run = s.a1 - s.a0 - s.L - (s.k === 'bay' ? GAPE * 2 : 0), hd = DEP / 2;
    const col = stop(w, x0, 0, z - hd, x0 + run + s.L, HS, z + hd);
    const m = { col, x0, z0: z - hd, x1: x0 + s.L, z1: z + hd, y: HS, dx: run, dy: 0, dz: 0, ox: 0, oy: 0, oz: 0, t: rng.range(0, 40), period: s.k === 'rail' ? 58 : 26, mesh: null, bay: s.k === 'bay' ? [s.a0, s.a1] : null, book: true, v: 0 };
    w.movers.push(m); col.follow = () => m.mesh; set(m, at(m)); m.cell = cellOf(m); m.at = col.x0;
    w.deferred.push((grp) => { const g = new THREE.Group(), B = new G.Batch(); body(B, s.L, z * 1.3 + i); for (const k in B.g) if (!UNLIT.has(k)) { const c = B.g[k].c, a = Array.isArray(c) ? c : c.a; for (let q = 0; q < c.length; q++) a[q] *= 1.05; } B.build(w.mats, g, true, null); g.position.set(m.x0 + m.ox + s.L / 2, 0, z); g.userData.library = true; grp.add(g); m.mesh = g; });
    // (the rails: two of steel in a dark slot, let into the floor; a buffer at each end of a way that ends in the open)
    for (const q of [-0.42, 0.42]) { w.batch.flat('lbHole', s.a0, 0, z + q - 0.05, s.a1, 0.006, z + q + 0.05, { uv: 1, grad: false }); w.batch.flat('lbBrass', s.a0, 0, z + q - 0.018, s.a1, 0.014, z + q + 0.018, { uv: 1, grad: false, tint: [0.75, 0.68, 0.55] }); }
    if (s.k === 'rail') for (const e of [s.a0 - 0.12, s.a1 + 0.12]) for (const q of [-0.42, 0.42]) { w.batch.flat('lbBrass', e - 0.09, 0, z + q - 0.09, e + 0.09, 0.22, z + q + 0.09, { uv: 1, grad: false, tint: [0.7, 0.62, 0.48] }); }
  }
  function body(B, L, key) {
    stack(B, -L / 2, L / 2, 0, HS, key, { y0: 0.24 });
    // (its carriage: an iron frame a hand off the floor, wheels on the rails, a brass bumper and a green lamp at each end)
    const f = face('x', 0, 1, -L / 2), ir = [0.022, 0.022, 0.022]; bx(B, f, 'lbPaint', 0, 0.12, -DEP / 2, L, 0.24, DEP / 2, ir, false, 't'); for (const n of [-1, 1]) bx(B, face('x', n * DEP / 2, n, -L / 2), 'lbBrass', 0, 0.2, 0, L, 0.235, 0.012, [0.8, 0.7, 0.5]);
    for (const x of [-L / 2 + 0.5, -L / 6, L / 6, L / 2 - 0.5]) for (const q of [-0.42, 0.42]) B.geo('lbPaint', cyl(), M4(x, 0.105, q, 0.1, 0.07, 0.1, 0, Math.PI / 2), { tint: [0.05, 0.048, 0.045] });
    for (const n of [-1, 1]) { const e = face('z', n * L / 2, n, -DEP / 2); bx(B, e, 'lbBrass', 0.1, 0.1, 0, DEP - 0.1, 0.2, 0.06, [0.85, 0.75, 0.55]); bx(B, e, 'lbBrass', DEP / 2 - 0.09, 2.58, 0, DEP / 2 + 0.09, 2.86, 0.05, [0.8, 0.7, 0.5]); B.geo('lbGreen', ball(), M4(n * (L / 2 + 0.05), 2.72, 0, 0.035, 0.07, 0.06)); }
  }
  // how far along its way a case is: at one end for a fifth of its round, over, at the other end for a fifth, back
  const ease = (k) => k * k * (3 - 2 * k);
  const at = (m) => { const ph = (((m.t / m.period) % 1) + 1) % 1; return ph < 0.2 ? 0 : ph < 0.5 ? ease((ph - 0.2) / 0.3) : ph < 0.7 ? 1 : ease(1 - (ph - 0.7) / 0.3); };
  const set = (m, k) => { const c = m.col; m.ox = m.dx * k; c.x0 = m.x0 + m.ox; c.x1 = m.x1 + m.ox; };
  // (which cells of the foes' grid it stands in: a cell's floor is asked at its middle, its room 0.32 m round that, world.js buildNav)
  const cellOf = (m) => { const a = m.col.x0, b = m.col.x1; return Math.floor(a - 0.49) + Math.floor(a - 0.18) + Math.floor(b - 0.51) + Math.floor(b - 0.82); };
  LB.at = at; LB.set = set;

  function genLibrary(area, seed, extraChests, gateN, kind) {
    const rng = new G.RNG(seed), D = 92 + rng.int(0, 2) * 4, layout = F.pickLayout(rng, 'library', LB.LAYOUTS), cx = W / 2;
    const w = new G.World(W, D, 'library'); mats(w);
    w._fmask = new Uint8Array(W * D); w._floorDone = {}; w.platTops = []; w.movers = []; w.ladders = []; w.navLayers = 2; w._dressed = true; w.layout = layout;
    const occ = H.Occ(W, D), PL = LB.plan(rng.fork ? rng.fork('plan') : rng, D, layout), gxs = LG.gateXs(W, gateN || 1); w.lib = { layout, plan: PL };
    FB.reserve(occ, W, D, gateN);
    ground(w, 0, 0, W, D);
    H.perimeter(w, rng, W, D, { gates: gateN, h: HT + 0.1, top: HT + 2, walls: false, beams: 0, stub: STUB });
    const WO = { h: HT + 0.1, fr: TALL, tiers: [[0, UP - 0.55], [UP, 8.2], [8.5, 12.6]], lampY: [2.6, UP + 2.4] };
    gateWalls(w, W, D, gxs, Object.assign({}, WO, { tiers: [[0, 4.2], [4.5, 8.6], [8.9, 12.6]], lampY: [2.8] }));
    wall(w, W, D, 'W', 0, D, WO); wall(w, W, D, 'E', 0, D, WO);
    { const VW = PL.VW; for (const [a, b, lap] of [[0, cx - VW, [3, 0]], [cx + VW, W, [0, 3]]]) ceiling(w, a, 0, b, D, HT, true, { first: 1, top: TOP, lap }); nave(w, D, VW, PL.piers); for (const p of PL.piers) if (!p.y0) occ.mark(p.x - 0.8, p.z - 0.8, p.x + 0.8, p.z + 0.8, 2); }
    // ---- the galleries down both sides, a stair at each end of them, posts under their edge
    const gz0 = 22, gz1 = D - 22, run = LG.stairsLen(UP), px = [GAL - 0.25, W - GAL + 0.25];
    const doors = PL.bridges.map((z) => [z - 1.5, z + 1.5]), lad = [];
    for (const s of [0, 1]) {
      const x0 = s ? W - GAL : 0, x1 = s ? W : GAL, ex = s ? W - GAL : GAL, sx = s ? W - 2.1 : 2.1;
      deck(w, x0, gz0, x1, gz1, UP);
      H.stairs(w, 'N', gz0, sx, 2.6, 0, UP, 'wood'); H.stairs(w, 'S', gz1, sx, 2.6, 0, UP, 'wood');
      for (const [z, dz] of [[gz0, -1], [gz1, 1]]) for (const e of [sx - 1.36, sx + 1.36]) stairRail(w, e, z, dz, run);
      const gaps = doors.slice(); const lz = PL.mid[Math.floor((PL.mid.length - 1) * (s ? 0.75 : 0.25))]; let lq = lz; if (doors.some((q) => lq > q[0] - 1.2 && lq < q[1] + 1.2)) lq += ROW; if (lq > gz1 - 2) lq = lz - ROW; gaps.push([lq - 0.4, lq + 0.4]); lad.push([ex, lq, s]);
      gaps.sort((a, b) => a[0] - b[0]); let a = gz0; for (const [p, q] of gaps) { railing(w, 'z', ex + (s ? 0.07 : -0.07), a, p, UP); a = q; } railing(w, 'z', ex + (s ? 0.07 : -0.07), a, gz1, UP);
      for (const [zz, i] of [[gz0, 0], [gz1, 1]]) for (const [a0, a1] of [[x0, sx - 1.3], [sx + 1.3, x1]]) if (a1 - a0 > 0.2) railing(w, 'x', zz + (i ? -0.07 : 0.07), a0, a1, UP);
      for (let z = gz0 + 0.3; z < gz1; z += (gz1 - gz0 - 0.6) / Math.round((gz1 - gz0) / 6) - 1e-6) if (!lad.some((l) => l[2] === s && Math.abs(l[1] - z) < 0.8)) post(w, px[s], z, UP - 0.35);
      ladder(w, ex + (s ? -0.45 : 0.45), lq, UP, [s ? 1 : -1, 0]);
      w.platTops.push({ x0: x0 + 0.4, z0: gz0 + 2, x1: x1 - 0.4, z1: cx, y: UP, cx: (x0 + x1) / 2, cz: gz0 + 8 }, { x0: x0 + 0.4, z0: cx, x1: x1 - 0.4, z1: gz1 - 2, y: UP, cx: (x0 + x1) / 2, cz: gz1 - 8 });
      for (let z = gz0 + 6; z < gz1; z += 12) w.addLight(s ? W - 2 : 2, UP - 0.9, z, { flame: 0, emit: false, intensity: 4, range: 8, color: '#ffd08a', prio: 0.7, steady: true });
      occ.mark(x0, gz0 - run - 1.2, x1, gz0, 2); occ.mark(x0, gz1, x1, gz1 + run + 1.2, 2); occ.mark(x0, gz0, x1, gz1, 2);
    }
    // ---- the gallery round the hall's middle, open in it up to the ceiling, the bridges to it from both sides
    const RG = PL.ring;
    const bridge = (x0, x1, z) => { deck(w, x0, z - 1.5, x1, z + 1.5, UP, 'bridge'); for (const q of [-1.43, 1.43]) railing(w, 'x', z + q, x0, x1, UP); const n = Math.max(1, Math.round((x1 - x0) / 9)); for (let i = 1; i < n; i++) for (const q of [-1.2, 1.2]) { const x = x0 + (x1 - x0) * i / n; post(w, x, z + q, UP - 0.35); occ.mark(x - 0.5, z + q - 0.5, x + 0.5, z + q + 0.5, 2); } };
    if (RG) {
      const r = RG.r, q = r - 3.4, z = RG.z, xa = cx - r, xb = cx + r, za = z - r + 3, zb = z + r - 3, qa = za + 3.2, qb = zb - 3.2;
      deck(w, xa, za, xb, qa, UP); deck(w, xa, qb, xb, zb, UP); deck(w, xa, qa, xa + 3.4, qb, UP); deck(w, xb - 3.4, qa, xb, qb, UP);
      bridge(GAL, xa, z); bridge(xb, W - GAL, z);
      // (two stairs down from it into the aisles north and south)
      const sN = cx - 6, sS = cx + 6; H.stairs(w, 'N', za, sN, 2.6, 0, UP, 'wood'); H.stairs(w, 'S', zb, sS, 2.6, 0, UP, 'wood'); for (const [e, zz, d] of [[sN, za, -1], [sS, zb, 1]]) for (const k of [-1.36, 1.36]) stairRail(w, e + k, zz, d, run);
      occ.mark(sN - 1.8, za - run - 1.2, sN + 1.8, za, 2); occ.mark(sS - 1.8, zb, sS + 1.8, zb + run + 1.2, 2);
      railing(w, 'x', za + 0.07, xa, sN - 1.3, UP); railing(w, 'x', za + 0.07, sN + 1.3, xb, UP); railing(w, 'x', zb - 0.07, xa, sS - 1.3, UP); railing(w, 'x', zb - 0.07, sS + 1.3, xb, UP);
      for (const x of [xa + 0.07, xb - 0.07]) { railing(w, 'z', x, za, z - 1.5, UP); railing(w, 'z', x, z + 1.5, zb, UP); }
      railing(w, 'x', qa - 0.07, xa + 3.4, xb - 3.4, UP); railing(w, 'x', qb + 0.07, xa + 3.4, xb - 3.4, UP); railing(w, 'z', xa + 3.33, qa, qb, UP); railing(w, 'z', xb - 3.33, qa, qb, UP);
      for (const x of [xa + 0.4, xa + 3.1, cx - 3.2, cx + 3.2, xb - 3.1, xb - 0.4]) for (const zz of [za + 0.4, qa - 0.3, qb + 0.3, zb - 0.4]) if (!(Math.abs(x - sN) < 1.7 && zz < za + 1) && !(Math.abs(x - sS) < 1.7 && zz > zb - 1) && !PL.piers.some((p) => Math.hypot(p.x - x, p.z - zz) < 0.9)) { post(w, x, zz, UP - 0.35); occ.mark(x - 0.5, zz - 0.5, x + 0.5, zz + 0.5, 2); }
      for (const [x0, z0, x1, z1] of [[xa, za, xb, qa], [xa, qb, xb, zb]]) w.platTops.push({ x0: x0 + 0.4, z0: z0 + 0.4, x1: x1 - 0.4, z1: z1 - 0.4, y: UP, cx, cz: (z0 + z1) / 2 });
      // (under the opening: the keepers' desks, two and two with the way between them, a globe at either side)
      for (const s of [-1, 1]) { for (const q of [-1, 1]) desk(w, cx + s * 3.9, z + q * 2.3, false, 8 + s + q * 3); globe(w, cx + s * 6.3, z, 1.15, s); } occ.mark(cx - 7.3, z - 4.2, cx + 7.3, z + 4.2, 2);
      crown(w, cx, 8.6, z, CRN); for (const s of [-1, 1]) pendant(w, cx + s * 9.6, 2.75, z, UP - 0.35, { I: 7, R: 11 });
    } else for (const z of PL.bridges) bridge(GAL, W - GAL, z);
    // ---- the rows
    let i = 0;
    for (const r of PL.rows) for (const s of r.segs) {
      i++; const hd = DEP / 2;
      if (s.k === 'fix') { stop(w, s.a0, 0, r.z - hd, s.a1, s.h, r.z + hd); { const look = s.lead || s.h > HS ? 1 : hsh(s.a0, r.z, 110); stack(w.batch, s.a0, s.a1, r.z, s.h, r.z * 1.3 + s.a0 * 0.7 + i, look < 0.14 ? { bare: 0.94 } : look < 0.34 ? { bare: 0.5 } : look < 0.46 ? { bare: 0.85 } : null); if (look >= 0.34 && look < 0.46) sheet(w.batch, s.a0, s.a1, r.z, s.h); }
        if (s.lead && Math.min(Math.abs(s.a0 - cx), Math.abs(s.a1 - cx)) < 6) sconce(w, s.a0 > cx ? s.a0 - 0.02 : s.a1 + 0.02, 3.0, r.z, s.a0 > cx ? 'nx' : 'px'); occ.mark(s.a0 - 0.3, r.z - hd - 0.3, s.a1 + 0.3, r.z + hd + 0.3, 2); }
      else { moving(w, s, r.z, rng, i); occ.mark(s.a0 - (s.k === 'rail' ? 1.6 : 0), r.z - hd - 1.5, s.a1 + (s.k === 'rail' ? 1.6 : 0), r.z + hd + 1.5, 2); }
    }
    // (the middle way is kept clear from end to end: what one sees the gates along)
    occ.mark(cx - 2.6, 0, cx + 2.6, D, 2);
    for (const d of PL.desks) if (occ.free(d.x - 2.0, d.z - 1.4, d.x + 2.0, d.z + 1.4)) { occ.mark(d.x - 2.2, d.z - 1.8, d.x + 2.2, d.z + 1.8, 2); desk(w, d.x, d.z, d.al, d.x + d.z); for (const s of [-1, 1]) for (const u of [-0.8, 0.8]) if (rng.chance(0.65)) chair(w, d.x + u + rng.range(-0.15, 0.15), d.z + s * (1.12 + rng.range(0, 0.2)), (s > 0 ? Math.PI : 0) + rng.range(-0.5, 0.5)); }
    // ---- carpets: from the way in to the gates, and along before them
    for (const g of gxs) { for (const s of [-1, 1]) standard(w, g + s * 3.5, 0, 6.2, 1.1, true); told(w, g, 6, 7.5, 5, 17); told(w, g, 11.5, 6, 3, 14); } for (const g of [cx - 12.5, cx + 12.5]) told(w, g, 5, 7, 4, 15);
    runner(w, cx - 1.6, 12.4, cx + 1.6, D - 1.6, 0); runner(w, Math.min(...gxs) - 1.6, 9.6, Math.max(...gxs) + 1.6, 12.4, 1); for (const g of gxs) runner(w, g - 1.6, 0.2, g + 1.6, 9.6, 0);
    // ---- the lamps: two rows of them low down the middle way, the others over the aisles, hung from the vaults' crowns
    const inRing = (x, z) => RG && Math.abs(x - cx) < RG.r + 0.8 && Math.abs(z - RG.z) < RG.r - 1.5;
    for (let z = 5; z < D - 3; z += 8) { if (PL.bridges.some((q) => Math.abs(q - z) < 2)) continue; for (const s of [-1, 1]) { const dx = layout === 'nave' ? 4.6 : 4.2; if (!inRing(cx + s * dx, z)) pendant(w, cx + s * dx, 5.6, z, arch(PL.VW, dx) - 0.02, { r: 0.27, I: 10, R: 15, prio: 1.05 }); } }
    for (let z = 13; z < D - 8; z += 8) for (const x of [13, 27.5, W - 27.5, W - 13]) { const X = x + (hsh(x, z, 61) - 0.5) * 2; if (hsh(x, z, 60) < 0.86 && !inRing(X, z) && !PL.bridges.some((q) => Math.abs(q - z) < 2)) pendant(w, X, 7.6, z, HT - 0.02, { r: 0.3, I: 12, R: 17 }); }
    // ---- what makes one aisle other than the next
    furnish(w, rng, occ, PL);
    // ---- books let fall before the cases, singly and by threes
    for (const q of PL.rows) for (const g of q.segs) if (g.k === 'fix') for (const n of [-1, 1]) { if (hsh(g.a0, q.z + n, 90) > 0.85) continue; const m = 1 + Math.floor(hsh(g.a0, q.z + n, 91) * 6), u = g.a0 + 0.5 + hsh(g.a0, q.z + n, 92) * (g.a1 - g.a0 - 1); for (let j = 0; j < m; j++) openBook(w.batch, u + (hsh(u, j, 93) - 0.5) * 1.3, 0.004, q.z + n * (DEP / 2 + 0.35 + hsh(u, j, 94) * 0.7), hsh(u, j, 95) * 6.28, u + j * 1.3); }
    // ---- what may be broken
    scatter(w, rng, occ, D);
    if (G.Graves) G.Graves.scatter(w, rng, occ, W, D, 2);
    H.placeChests(w, rng, occ, LG.chestCount(rng, area, kind, extraChests), area);
    w.fireRects = w.fireRects || [];
    w.miniSlots = [-6, -2, 2].map((dx) => ({ x: cx + dx, y: 1.15, z: 12, face: 1 })); w.miniHeal = V(cx + 6, 0, 12);
    w.spawn = { x: cx, y: 0, z: D - 4.5, yaw: 0 };
    litter(w, [[0, 0, W, D]]); bake(w);
    return w;
  }
  // the slope beside a stair: a string of wood and a handrail on posts, in the steps' own rise (its boxes a step long each)
  function stairRail(w, x, e, dz, run) {
    const n = Math.round(run / 0.5), rise = UP / n; for (let i = 0; i < n; i++) { const a = e + dz * i * 0.5, b = a + dz * 0.5, y = UP - i * rise, z0 = Math.min(a, b), z1 = Math.max(a, b); w.batch.flat('lbWood', x - 0.06, Math.max(0, y - 0.34), z0, x + 0.06, y + 0.06, z1, { uv: 1.6, grad: false, tint: [0.8, 0.8, 0.8] }); if (i % 2 === 0) w.batch.flat('lbWood', x - 0.03, y, (a + b) / 2 - 0.03, x + 0.03, y + 0.86, (a + b) / 2 + 0.03, { uv: 1.6, grad: false }); const c = w.addCollider(x - 0.05, Math.max(0, y - 0.34), z0, x + 0.05, y + 0.95, z1, { surf: 'wood', tag: 'grate' }); c.noFire = true; c.vis = true; w.openWork(c, [[x - 0.06, Math.max(0, y - 0.34), z0, x + 0.06, y + 0.06, z1]]); }
    const L = Math.hypot(run, UP), g = tg('ubox', () => { const q = new THREE.BoxGeometry(1, 1, 1); q.translate(0, 0.5, 0); return q; }); w.batch.geo('lbWood', g, M4(x, UP / 2 + 0.86 - rise / 2, e + dz * run / 2, 0.09, 0.06, L, 0, dz * Math.atan2(UP, run)), { tint: [1.1, 1.08, 1.05] });
  }
  function chair(w, x, z, ry) {
    const B = w.batch, m = M4(x, 0, z, 1, 1, 1, ry), g = tg('ubox', () => { const q = new THREE.BoxGeometry(1, 1, 1); q.translate(0, 0.5, 0); return q; }), p = (a, b, c, d, e, f, mk, t) => B.geo(mk || 'lbWood', g, m.clone().multiply(M4(a, b, c, d, e, f)), { tint: t || [0.95, 0.92, 0.88] });
    for (const s of [-1, 1]) { p(s * 0.19, 0, 0.18, 0.04, 0.44, 0.04); p(s * 0.19, 0, -0.19, 0.04, 0.98, 0.04); p(s * 0.19, 0.18, 0, 0.025, 0.03, 0.36); } p(0, 0.43, 0, 0.44, 0.04, 0.42); p(0, 0.47, 0.01, 0.38, 0.03, 0.36, 'lbPaint', [0.014, 0.045, 0.028]); p(0, 0.86, -0.19, 0.4, 0.12, 0.03); p(0, 0.62, -0.19, 0.36, 0.05, 0.02);
    const c = w.addCollider(x - 0.23, 0, z - 0.23, x + 0.23, 0.9, z + 0.23, { surf: 'wood' }); c.vis = true; c.noFire = true; w.openWork(c, [[x - 0.2, 0.42, z - 0.2, x + 0.2, 0.5, z + 0.2]]);
  }
  // a sheet thrown over a case or a desk, one cloth all round: flat on its top, over the edge in a round, hanging in folds that open towards
  // the hem, what there is too much of standing out at the corners; its hem a hand or two off the floor, lower at the corners
  function sheet(B, x0, x1, z, h, hz) {
    const TAU = Math.PI * 2, lerp = (p, q, t) => p + (q - p) * t, g = B._grp('lbSheet'), e = 0.045, D2 = (hz || DEP / 2) + e, a0 = x0 - e, a1 = x1 + e, b0 = z - D2, b1 = z + D2, y = h + 0.02, H0 = hz ? 0.2 : 0.42, st = hz ? 0.085 : 0.12, rc = 0.05, P = [];
    const side = (ax, az, bx1, bz1, nx, nz) => { const L = Math.hypot(bx1 - ax, bz1 - az), n = Math.ceil(L / st); for (let i = 0; i < n; i++) P.push([lerp(ax, bx1, i / n), lerp(az, bz1, i / n), nx, nz, Math.max(0, 1 - Math.min(i / n, 1 - i / n) * L / 0.5)]); };
    const turn = (cx, cz, q) => { for (let i = 0; i < 6; i++) { const t = q - i / 6 * Math.PI / 2, nx = Math.cos(t), nz = Math.sin(t); P.push([cx + nx * rc, cz + nz * rc, nx, nz, 1]); } };
    side(a0 + rc, b1, a1 - rc, b1, 0, 1); turn(a1 - rc, b1 - rc, Math.PI / 2); side(a1, b1 - rc, a1, b0 + rc, 1, 0); turn(a1 - rc, b0 + rc, 0);
    side(a1 - rc, b0, a0 + rc, b0, 0, -1); turn(a0 + rc, b0 + rc, -Math.PI / 2); side(a0, b0 + rc, a0, b1 - rc, -1, 0); turn(a0 + rc, b1 - rc, Math.PI);
    const N = P.length, k0 = hsh(x0, z, 120) * 6; let S = 0; for (let i = 0; i < N; i++) { const q = P[(i + 1) % N]; P[i][5] = S; S += Math.hypot(q[0] - P[i][0], q[1] - P[i][1]); }
    // (folds: whole numbers of them round the cloth, or its end would not meet its beginning)
    const w1 = Math.round(S * 1.9) * TAU / S, w2 = Math.round(S * 0.8) * TAU / S, w3 = Math.round(S * 3.7) * TAU / S, w4 = TAU * 2 / S;
    const fold = (t) => { const v = Math.sin(t * w1 + k0 + 1.1 * Math.sin(t * w2 + k0 * 2)); return 1.2 * (1 - Math.sqrt(v * v + 0.03)) - 0.5 + 0.4 * Math.sin(t * w3 + k0 * 3); };
    const ROW = [[-0.05, 0.012, 0], [-0.018, 0.008, 0], [0.008, -0.012, 0]], R = hz ? 5 : 8; for (let r = 1; r <= R; r++) ROW.push([0.016, 0, r / R]);
    const at = (i, r) => { const q = P[((i % N) + N) % N], o = ROW[r], c = o[2], f = fold(q[5]), hem = H0 + 0.07 * Math.sin(q[5] * w4 + k0) + 0.02 * f - 0.09 * q[4] * q[4], out = o[0] + Math.pow(c, 0.8) * (0.034 + 0.034 * f + 0.085 * q[4] * q[4]);
      return [q[0] + q[2] * out, c ? lerp(y - 0.03, hem, c) : y + o[1], q[1] + q[3] * out]; };
    const b = g.p.length / 3, v = new THREE.Vector3(), t = new THREE.Vector3(), put = (p, n, u, uv, k) => { g.p.push(p[0], p[1], p[2]); g.n.push(n.x, n.y, n.z); g.u.push(u, uv); g.c.push(k, k * 0.985, k * 0.95); };
    for (let r = 0; r < ROW.length; r++) for (let i = 0; i <= N; i++) {
      const p = at(i, r), l = at(i - 1, r), m = at(i + 1, r), up = at(i, Math.max(0, r - 1)), dn = at(i, Math.min(ROW.length - 1, r + 1)); v.set(m[0] - l[0], m[1] - l[1], m[2] - l[2]); t.set(up[0] - dn[0], up[1] - dn[1], up[2] - dn[2]); v.cross(t).normalize(); if (r === 0) v.set(0, 1, 0);
      const c = ROW[r][2], f = fold(P[i % N][5]), k = r < 3 ? 1.04 : (1.0 + 0.16 * f * c) * (1 - 0.3 * c); put(p, v, i === N ? S : P[i][5], r < 3 ? h : p[1], k); }
    for (let r = 0; r < ROW.length - 1; r++) for (let i = 0; i < N; i++) { const A = b + r * (N + 1) + i, C = A + N + 1; g.i.push(C, C + 1, A + 1, C, A + 1, A); }
    // (its top: from the middle line out to the round)
    const T = g.p.length / 3; v.set(0, 1, 0); for (let i = 0; i <= N; i++) { const p = at(i, 0); put(p, v, p[0] - x0, p[2] - z, 1.04); } const cx = (a0 + a1) / 2, M = T + N + 1; put([cx, y + 0.004, z], v, cx - x0, 0, 1.08); for (let i = 0; i < N; i++) g.i.push(M, T + i, T + i + 1);
  }
  // a globe on a stand of three legs, in a ring of brass, its lands nobody's
  function globe(w, x, z, s, k) {
    const B = w.batch, wd = { tint: [1.05, 1, 0.95] }, br = { tint: [0.95, 0.84, 0.6] }, r = 0.52 * s, y = 0.98 * s;
    const g = tg('globe', () => { const q = new THREE.SphereGeometry(1, 40, 24), p = q.attributes.position, c = new Float32Array((p ? p.count : 0) * 3); for (let i = 0; i < c.length / 3; i++) { const a = p.getX(i), b = p.getY(i), d = p.getZ(i), v = Math.sin(a * 3.1 + 1) * Math.cos(d * 2.7 + b * 1.9) + 0.6 * Math.sin(b * 5.3 + d * 4.1) + 0.4 * Math.sin(a * 9 + d * 7 - b * 6), L = v > 0.25; const g1 = 0.8 + 0.4 * Math.abs(Math.sin(a * 23 + b * 17)); c.set(L ? [0.17 * g1, 0.105 * g1, 0.04 * g1] : [0.016, 0.04, 0.04], i * 3); } q.setAttribute && q.setAttribute('color', new THREE.BufferAttribute(c, 3)); return q; });
    // (by colours of its own, which B.geo does not take: laid in by hand)
    { const G0 = B._grp('lbPaint'), b = G0.p.length / 3, m = M4(x, y, z, r, r, r, k * 2.1, 0, 0.4), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color, v = new THREE.Vector3(); if (p && p.count && g.index && c) { for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(m); G0.p.push(v.x, v.y, v.z); v.set(n.getX(i), n.getY(i), n.getZ(i)).transformDirection(m); G0.n.push(v.x, v.y, v.z); G0.u.push(u.getX(i), u.getY(i)); G0.c.push(c.getX(i), c.getY(i), c.getZ(i)); } for (const i of g.index.array) G0.i.push(b + i); } }
    B.geo('lbWood', ringG(0.07), M4(x, y, z, r * 1.14, r * 1.14, r * 1.14, 0, Math.PI / 2), wd); B.geo('lbBrass', ringG(0.02), M4(x, y, z, r * 1.06, r * 1.06, r * 1.06, k * 2.1, 0, 0.4), br);
    for (let i = 0; i < 4; i++) { const a = i / 4 * 6.2832 + 0.4, X = x + Math.cos(a) * r * 1.12, Z = z + Math.sin(a) * r * 1.12; B.geo('lbWood', cyl(), M4(X, y / 2, Z, 0.035, y, 0.035), wd); B.geo('lbWood', bulb(), M4(X, y * 0.55, Z, 0.06, 0.12, 0.06), wd); B.geo('lbBrass', bulb(), M4(X, 0.04, Z, 0.05, 0.05, 0.05), br); }
    for (const a of [0.4, 0.4 + Math.PI / 2]) B.geo('lbWood', cyl(), M4(x, 0.22, z, 0.022, r * 2.2, 0.022, -a, 0, Math.PI / 2), wd);
    const c = w.addCollider(x - r * 1.05, 0, z - r * 1.05, x + r * 1.05, y + r * 0.85, z + r * 1.05, { surf: 'wood' }); c.vis = true; c.noFire = true;
  }
  // a cabinet of small drawers, a brass pull and a blank card on each
  function drawers(w, x, z, al) {
    const B = w.batch, L = 2.3, D1 = 0.56, H1 = 1.36, hx = al ? L / 2 : D1 / 2, hz = al ? D1 / 2 : L / 2; stop(w, x - hx, 0, z - hz, x + hx, H1, z + hz);
    for (const n of [-1, 1]) { const f = al ? face('x', z + n * hz, n, x - hx) : face('z', x + n * hx, n, z - hz); bx(B, f, 'lbWood', 0, 0, -0.1, L, H1 - 0.06, 0, [0.9, 0.9, 0.9]); for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) { const u = 0.07 + i * 0.27, y = 0.2 + j * 0.215, o = hsh(x + i, z + j, 130 + n) < 0.07 ? 0.22 : 0.02; bx(B, f, 'lbWood', u, y, 0, u + 0.25, y + 0.195, o, [1.15, 1.1, 1.04], false, 'b'); bx(B, f, 'lbPage', u + 0.075, y + 0.1, o, u + 0.175, y + 0.155, o + 0.004, [0.75, 0.72, 0.62]); B.geo('lbBrass', bulb(), M4(...f.P(u + 0.125, y + 0.055, o + 0.02), 0.018, 0.018, 0.018), { tint: [1, 0.88, 0.62] }); } bx(B, f, 'lbWood', 0, 0, 0, L, 0.15, 0.03, [0.75, 0.75, 0.75]);
      const e = al ? face('z', x + n * hx, n, z - hz) : face('x', z + n * hz, n, x - hx); bx(B, e, 'lbWood', 0, 0, -0.1, D1, H1 - 0.06, 0, [0.92, 0.9, 0.88], true); }
    bx(B, face('x', z, 1, x - hx - 0.04), 'lbWood', 0, H1 - 0.06, -hz - 0.04, hx * 2 + 0.08, H1, hz + 0.04, [1.1, 1.06, 1], false, ''); openBook(B, x + (al ? 0.5 : 0), H1 + 0.003, z + (al ? 0 : 0.5), hsh(x, z, 131) * 6, x + z); openBook(B, x - (al ? 0.6 : 0), H1 + 0.003, z - (al ? 0 : 0.6), hsh(x, z, 132) * 6, x - z);
  }
  // steps on wheels, to the upper shelves: n steps up along dir ('px' | 'nx'), a rail of brass at one side
  function steps(w, x, z, d) {
    const B = w.batch, n = 5, r = 0.32, t = 0.3, W1 = 0.7; for (let i = 0; i < n; i++) { const a = x + d * (i - n / 2) * t, b = a + d * t, xa = Math.min(a, b), xb = Math.max(a, b), y = (i + 1) * r; B.flat('lbWood', xa - 0.02, y - 0.045, z - W1 / 2, xb + 0.02, y, z + W1 / 2, { uv: 1.6, grad: false, tint: [1.25, 1.18, 1.1] }); for (const s of [-1, 1]) B.flat('lbWood', xa, y - (i ? r : 0.24) - 0.05, z + s * (W1 / 2 - 0.03) - 0.025, xb, y - 0.04, z + s * (W1 / 2 - 0.03) + 0.025, { uv: 1.6, grad: false, tint: [1.05, 1, 0.95] }); if (i) { const q = d > 0 ? xb - 0.05 : xa; B.flat('lbWood', q, 0.1, z - W1 / 2 + 0.01, q + 0.05, y - 0.04, z + W1 / 2 - 0.01, { uv: 1.6, grad: false, tint: [0.9, 0.86, 0.82] }); } const c = w.addCollider(xa, 0, z - W1 / 2, xb, y, z + W1 / 2, { surf: 'wood' }); c.vis = true; c.noFire = true; if (i) w.openWork(c, [[xa, y - 0.05, z - W1 / 2, xb, y, z + W1 / 2], [xa, y - r - 0.05, z - W1 / 2, xb, y - 0.04, z - W1 / 2 + 0.06], [xa, y - r - 0.05, z + W1 / 2 - 0.06, xb, y - 0.04, z + W1 / 2]]); }
    const br = { tint: [0.95, 0.84, 0.6] }, L = n * t; for (const i of [0, n - 1]) B.geo('lbBrass', cyl(), M4(x + d * (i - n / 2 + 0.5) * t, (i + 1) * r + 0.42, z - W1 / 2 + 0.03, 0.016, 0.84, 0.016), br); B.geo('lbBrass', cyl(), M4(x, r * (n + 1) / 2 + 0.84, z - W1 / 2 + 0.03, 0.02, Math.hypot((n - 1) * t, (n - 1) * r) + 0.1, 0.02, 0, 0, -d * Math.atan2((n - 1) * t, (n - 1) * r)), br); for (const s of [-1, 1]) for (const q of [-1, 1]) B.geo('lbBrass', cyl(), M4(x + s * (L / 2 - 0.1), 0.05, z + q * (W1 / 2 - 0.05), 0.05, 0.04, 0.05, 0, Math.PI / 2), br);
  }
  // a trolley of books put by, two shelves of them
  function trolley(w, x, z, k) {
    const B = w.batch, hx = 0.62, hz = 0.28; for (const y of [0.16, 0.62, 1.04]) B.flat('lbWood', x - hx, y, z - hz, x + hx, y + 0.035, z + hz, { uv: 1.6, grad: false, tint: [1.15, 1.1, 1.04] }); for (const s of [-1, 1]) { B.flat('lbWood', x + s * hx - 0.025, 0.1, z - hz, x + s * hx + 0.025, 1.12, z + hz, { uv: 1.6, grad: false }); for (const q of [-1, 1]) B.geo('lbBrass', cyl(), M4(x + s * (hx - 0.05), 0.055, z + q * (hz - 0.05), 0.055, 0.03, 0.055, 0, Math.PI / 2), { tint: [0.7, 0.62, 0.46] }); }
    const g = ubox(); for (const y of [0.195, 0.655, 1.075]) for (const n of y > 1 ? [1] : [-1, 1]) { let u = -hx + 0.05, i = 0; while (u < hx - 0.12) { i++; const t = 0.03 + 0.045 * hsh(k + y, u * 3, 140), h = 0.24 + 0.12 * hsh(k + y, u * 5, 141); if (hsh(k, u * 7 + y, 142) > 0.16) { B.geo('lbPaint', g, M4(x + u + t / 2, y, z + n * 0.125, t, h, 0.2), { tint: mul(COV[Math.floor(hsh(k + n, u * 9 + y, 143) * 6)], 1.2) }); B.geo('lbPage', g, M4(x + u + t / 2, y + h - 0.004, z + n * 0.12, t * 0.7, 0.006, 0.185), { tint: [0.7, 0.66, 0.55] }); } u += t + 0.003; } }
    const c = w.addCollider(x - hx, 0, z - hz, x + hx, 1.2, z + hz, { surf: 'wood' }); c.vis = true; c.noFire = true;
  }
  // books that came down with nobody to take them up: piles leaning together, the rest spilled round them
  function heap(w, x, z, k) {
    const B = w.batch, P1 = [[0, 0, 0.62], [0.36, 0.14, 0.4], [-0.2, 0.34, 0.3]]; for (const [a, b, h] of P1) { let y = 0, i = 0; while (y < h) { i++; const t = 0.04 + 0.04 * hsh(k + a, i, 150), q = M4(x + a + (hsh(k, i + a, 151) - 0.5) * 0.07, y, z + b + (hsh(k, i + b, 152) - 0.5) * 0.07, 1, 1, 1, (hsh(k + b, i, 153) - 0.5) * 1.1), g = ubox(), c = mul(COV[Math.floor(hsh(k + a * 3, i, 154) * 6)], 1.15); B.geo('lbPaint', g, q.clone().multiply(M4(0, 0, 0, 0.23, 0.007, 0.31)), { tint: c }); B.geo('lbPaint', g, q.clone().multiply(M4(0, t - 0.007, 0, 0.23, 0.007, 0.31)), { tint: c }); B.geo('lbPaint', g, q.clone().multiply(M4(-0.11, 0, 0, 0.012, t, 0.31)), { tint: c }); B.geo('lbPage', g, q.clone().multiply(M4(0.004, 0.007, 0, 0.205, t - 0.014, 0.29)), { tint: [0.72, 0.68, 0.56] }); y += t; } }
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + hsh(k, i, 155), d = 0.55 + 0.5 * hsh(k, i, 156); openBook(B, x + Math.cos(a) * d, 0.004, z + Math.sin(a) * d, hsh(k, i, 157) * 6.28, k + i * 1.7); }
    const c = w.addCollider(x - 0.14, 0, z - 0.17, x + 0.5, 0.45, z + 0.32, { surf: 'wood' }); c.vis = true; c.noFire = true;
  }
  // a low stand of two steps with a figure or a globe on it
  function stand(w, x, z, fig, rng) {
    const B = w.batch; for (const [hx, hz, y] of [[2.1, 1.6, 0.18], [1.75, 1.25, 0.36]]) { const c = w.addCollider(x - hx, 0, z - hz, x + hx, y, z + hz, { surf: 'stone' }); c.vis = true; c.noFire = true; B.flat('lbTile', x - hx, 0, z - hz, x + hx, y, z + hz, { uv: 2.4, grad: false, tint: [1.1, 1.08, 1.02] }); }
    const n = w.colliders.length, l = w.batch; void l; P().statue(w, x, z, 0.36, fig, null, 0.62); for (let i = n; i < w.colliders.length; i++) w.colliders[i].noFire = true;
  }
  // In each aisle a few of these, by the field's own dice: the steps and the heaps by the cases, the rest in the open
  function furnish(w, rng, occ, PL) {
    const Z = [13].concat(PL.mid, [PL.D - 13]), K = rng.shuffle ? rng.shuffle(['globe', 'stand', 'drawers', 'trolley', 'stand', 'drawers', 'globe', 'trolley']) : ['globe', 'stand', 'drawers', 'trolley', 'stand']; let n = 0; const T = (w.lib.things = []);   // (what stands where: [kind, x, z])
    for (const z of Z) for (const s of [-1, 1]) for (let j = 0; j < 2; j++) {
      const k = K[n % K.length], hx = k === 'stand' ? 2.2 : 1.3, hz = k === 'stand' ? 1.7 : 0.8; if (!rng.chance(0.62)) continue;
      for (let t = 0; t < 6; t++) { const x = W / 2 + s * rng.range(j ? 22 : 8, j ? 34 : 21), q = z + (k === 'stand' ? 0 : rng.range(-1, 1)); if (!occ.free(x - hx - 0.9, q - hz - 0.5, x + hx + 0.9, q + hz + 0.5)) continue; occ.mark(x - hx - 0.6, q - hz - 0.4, x + hx + 0.6, q + hz + 0.4, 2); n++; T.push([k, x, q]); if (k === 'globe') globe(w, x, q, 1, x); else if (k === 'stand') stand(w, x, q, s > 0 ? -Math.PI / 2 : Math.PI / 2, rng); else if (k === 'drawers') drawers(w, x, q, true); else trolley(w, x, q, x + q); break; }
    }
    for (const r of PL.rows) for (const g of r.segs) if (g.k === 'fix' && g.a1 - g.a0 > 3.2) for (const sd of [-1, 1]) { const h = hsh(g.a0, r.z + sd, 160), x = (g.a0 + g.a1) / 2 + (h - 0.1) * 3, z = r.z + sd * (DEP / 2 + 0.55); if (h > 0.18 || !occ.free(x - 1, z - (sd > 0 ? 0.1 : 0.6), x + 1, z + (sd > 0 ? 0.6 : 0.1))) continue; occ.mark(x - 1.2, z - 0.7, x + 1.2, z + 0.7, 2); T.push([h < 0.08 ? 'steps' : 'heap', x, z]); if (h < 0.08) steps(w, x, z, h < 0.04 ? 1 : -1); else heap(w, x, z + sd * 0.1, x + z); }
  }
  function scatter(w, rng, occ, D) {
    const n = 11 + Math.floor(W * D / 600);
    for (let i = 0; i < n; i++) { const k = rng.next(), r = occ.place(rng, 2, 2, 0.6, 24); if (!r) continue; const x = r.x0 + 1, z = r.z0 + 1; if (k < 0.5) { P().crate(w, x - 0.4, z, 0, rng); if (rng.chance(0.4)) P().crate(w, x + 0.6, z + 0.3, 0, rng, 0.8); } else if (k < 0.78) P().urn(w, x, z, 0, rng); else P().barrel(w, x, z, 0, rng, rng.chance(0.4)); }
  }
  // what has come to lie on the floor: leaves out of books, dust in the foot of the cases, stains, all of it flat; where nothing stands and no
  // case moves. side: only so near a wall (a guardian's hall, a merchant's). Z: [[x0, z0, x1, z1] ...] the floors there are
  function litter(w, Z, side) {
    const B = w.batch; if (!B || !B._grp) return; const mv = (w.movers || []).filter((m) => m.book), ok = (x, z, r) => w.boxFree(x - r, 0.05, z - r, x + r, 0.9, z + r) && !mv.some((m) => x > m.x0 - r - 0.3 && x < m.x1 + m.dx + r + 0.3 && z > m.z0 - r && z < m.z1 + r), K = ['paper', 'scuff', 'grit', 'ring', 'paper2', 'scuff', 'paper', 'drift'];
    for (const [x0, z0, x1, z1] of Z) { const L = x1 - x0, D = z1 - z0, n = Math.round(side ? (L + D) / 3.4 : L * D / 19); for (let i = 0; i < n; i++) { const a = hsh(x0 + i * 3, z0 + i, 341), b = hsh(z0 + i, x1 + i * 3, 342), k = hsh(i, x0 + z1, 343); let x = x0 + a * L, z = z0 + b * D; if (side) { const e = 0.5 + b * side, p = a * 2 * (L + D); if (p < L) { x = x0 + p; z = z0 + e; } else if (p < 2 * L) { x = x0 + p - L; z = z1 - e; } else if (p < 2 * L + D) { x = x0 + e; z = z0 + p - 2 * L; } else { x = x1 - e; z = z0 + p - 2 * L - D; } } const t = K[(k * 977 | 0) % 8]; if (t === 'drift' || !ok(x, z, 0.45)) continue; const pp = t[0] === 'p'; hdec(B, x, 0.021, z, pp ? 0.95 + 0.5 * b : 1.3 + 1.1 * b, t, k * 40, pp ? [0.82, 0.78, 0.68] : W1); } }
    // (along the cases and the walls, where no broom came)
    const foot = (f, L, k0) => { for (let u = 1; u < L - 0.9; u += 2.1) { const k = hsh(k0 + u, L, 344); if (k > 0.55) continue; const p = f.P(u, 0, 0.45), e = 0.6 + k; if (!ok(p[0], p[2], 0.3)) continue; quad(B._grp('lbDec'), [f.P(u - 1, 0.0205, 0), f.P(u + 1, 0.0205, 0), f.P(u + 1, 0.0205, e), f.P(u - 1, 0.0205, e)], [0, 1, 0], DK('drift', k < 0.27), [0.9, 0.84, 0.74]); } };
    if (w.lib) for (const r of w.lib.plan.rows) for (const g of r.segs) if (g.k === 'fix') for (const n of [-1, 1]) foot(face('x', r.z + n * DEP / 2, n, g.a0), g.a1 - g.a0, r.z + n + g.a0);
    for (const [x0, z0, x1, z1] of Z) { foot(face('x', z0, 1, x0), x1 - x0, z0); foot(face('x', z1, -1, x0), x1 - x0, z1); foot(face('z', x0, 1, z0), z1 - z0, x0); foot(face('z', x1, -1, z0), z1 - z0, x1); }
    const air = w._lbAir || []; delete w._lbAir; for (const [x0, z0, x1, z1] of Z) air.push([x0 + 0.5, 0.4, z0 + 0.5, x1 - 0.5, 6, z1 - 0.5, Math.round((x1 - x0) * (z1 - z0) * 0.11), 0.34]); G.Aged.motes(w, air, '#f0dfc0');
  }
  F.gen.library = (...a) => within(() => genLibrary(...a));

  // ================================================================ the cases at work
  // whoever stands on one goes with it; whoever stands before its end is moved along by it, and out to the side into the aisle where the
  // opening is shutting (evenly over the time that is left, so that nobody is thrown); the foes' grid follows it cell by cell
  const free = (w, x, y, z, r, h, own) => !w.query(x - r + 0.02, y + 0.55, z - r + 0.02, x + r - 0.02, y + h, z + r - 0.02).some((c) => c !== own && !c.navIgnore && !c.ghost && !c.temp);
  LB.push = function (w, m, p, r, h, dt, dd) {
    const c = m.col, s = Math.sign(dd); if (p.y > c.y1 - 0.3 || p.y + h < 0.1) return false;
    const zc = (c.z0 + c.z1) / 2, hd = (c.z1 - c.z0) / 2, dz = p.z - zc, need = hd + r + 0.01 - Math.abs(dz); if (need <= 0) return false;
    const lead = s > 0 ? c.x1 : c.x0, ahead = (p.x - lead) * s;   // (how far its middle is before the end that comes)
    const side = (d) => { const sg = dz >= 0 ? 1 : -1; for (const q of [sg, -sg]) { const go = Math.min(d, hd + r + 0.01 - dz * q), z = p.z + q * go, end = zc + q * (hd + r + 0.01); if (free(w, p.x, p.y, end, r, h, c)) { p.z = z; return true; } } p.z += sg * Math.min(d, need); return true; };
    // in the opening that is shutting: out of it in the time there is
    if (m.bay && ahead > -r && ahead < m.dx + r) { const jamb = s > 0 ? m.bay[1] : m.bay[0], gap = (jamb - lead) * s, tl = (gap - 2 * r - 0.1) / Math.max(0.05, m.v); if (gap < 2 * r + 1.9 && (p.x - jamb) * s < r) side(Math.min(Math.max(0.05, 7 * dt), tl <= dt ? need : need * dt / tl)); }
    if (!(p.x + r > c.x0 && p.x - r < c.x1 && p.z + r > c.z0 && p.z - r < c.z1)) return true;
    // it has come up to the body: along with it, if there is room
    if (ahead > -r - 0.05 - Math.abs(dd)) { const x = lead + s * (r + 0.004); if (ahead > -0.6 && free(w, x, p.y, p.z, r, h, c)) { const go = Math.abs(dd) + Math.max(0.05, 7 * dt); p.x = Math.abs(x - p.x) <= go ? x : p.x + s * go; return true; } }
    side(Math.max(0.05, 7 * dt)); return true;   // (no room along it: out to the side, quickly, not at one stroke)
  };
  // (one case a frame: the others' cells wait for the next)
  function mend(w) {
    for (const m of w.movers) {
      const k = cellOf(m); if (k === m.cell) continue;
      const c = m.col, a = Math.min(m.at, c.x0), b = Math.max(m.at, c.x0), L = c.x1 - c.x0; m.cell = k; m.at = c.x0;
      w.navPatch(a - 0.6, c.z0 - 0.4, b + 0.6, c.z1 + 0.4); w.navPatch(a + L - 0.6, c.z0 - 0.4, b + L + 0.6, c.z1 + 0.4); w._vn = null; return;
    }
  }
  const tick0 = F.tickMovers;
  F.tickMovers = function (w, dt) {
    if (!w.lib) return tick0(w, dt);
    const Pl = G.player, hw = Pl ? Pl.hw : 0.3;
    for (const m of w.movers) {
      m.t += dt; const c = m.col, was = m.ox; const nx = m.dx * at(m), dd = nx - was; if (!dd) { m.v = 0; if (Pl && !Pl.dead && Pl.pos.y < c.y1 - 0.3 && Pl.pos.x > c.x0 && Pl.pos.x < c.x1 && Pl.pos.z > c.z0 && Pl.pos.z < c.z1) LB.push(w, m, Pl.pos, hw, Pl.height, dt, 1e-6); continue; }   // (a game taken up again, where it now stands)
      m.v = dt > 0 ? Math.abs(dd) / dt : 0; const top = c.y1, on = (p, r) => p.x > c.x0 - r && p.x < c.x1 + r && p.z > c.z0 - r && p.z < c.z1 + r && Math.abs(p.y - top) < 0.2;
      const ride = Pl && !Pl.dead && Pl.grounded && on(Pl.pos, hw * 0.6), foes = G.enemies ? G.enemies.list.filter((e) => e.alive && !e._rep && !e.def.flyer && on(e.pos, 0)) : [];
      m.ox = nx; c.x0 = m.x0 + nx; c.x1 = m.x1 + nx; if (m.mesh) m.mesh.position.x = (m.x0 + m.x1) / 2 + nx;
      if (ride) { w.pp = true; try { w.moveBox(Pl.pos, V(dd / (dt || 1), 0, 0), dt, hw, Pl.height, {}); } finally { w.pp = false; } }
      for (const e of foes) e.pos.x += dd;
      // (a hired hand, and the engineer's machines, which see to what bears them on their own)
      const A = G.Rooms2 && G.Rooms2.mercAlly, me = A && !A.dead && A.ent && A.ent.pos, EN = G.Engineer && G.Engineer.list; const up = me && on(me, 0); if (up) me.x += dd;
      if (Math.abs(dd) < 3) {
        if (Pl && !Pl.dead && !ride) LB.push(w, m, Pl.pos, hw, Pl.height, dt, dd);
        if (G.enemies) for (const e of G.enemies.list) if (e.alive && !e._rep && !e.burrowed && !foes.includes(e)) LB.push(w, m, e.pos, Math.min(1.6, (e.radius || 0.45) * (e.flyer ? 1 : 0.9)), e.height || 1.8, dt, dd);
        if (me && !up) LB.push(w, m, me, 0.4, 1.8, dt, dd);
        if (EN) for (const q of EN) if (!q.hop && q.pos.y < top - 0.3) LB.push(w, m, q.pos, 0.45, 1.2, dt, dd);
      }
    }
    if (w.nf) mend(w);
  };

  // ================================================================ the other places of a run through this field
  // the merchant's hall and the rooms (LG.shop, LG.room: what stands in them is theirs)
  (LG.roomShell = LG.roomShell || {}).library = function (w, rng, RW, RD, o) {
    const h = 14, gxs = LG.gateXs(RW, o.gates || 1), rise = 1.2; mats(w); w._dressed = true;
    ground(w, 0, 0, RW, RD); H.perimeter(w, rng, RW, RD, { gates: o.gates, h, top: h + 2, walls: false, beams: 0, stub: STUB });
    const WO = { h, fr: h - rise, tiers: [[0, 4.4], [4.7, 8.6], [8.9, 12.25]], lampY: [2.8, 7], lampEvery: 2 }; gateWalls(w, RW, RD, gxs, WO); wall(w, RW, RD, 'W', 0, RD, WO); wall(w, RW, RD, 'E', 0, RD, WO);
    ceiling(w, 0, 0, RW, w.arrCove ? RD - 0.1 : RD, h, true, { step: 7, rise });
    if (o.kind !== 'shop') for (const s of [-1, 1]) pendant(w, RW / 2 + s * 9, 6.6, near0(RD, 7, RD / 2), h - rise - 0.7, { r: 0.28, I: 10, R: 16 });
  };
  const near0 = (D, st, z) => beamZs(0, D, st).reduce((p, q) => (Math.abs(q - z) < Math.abs(p - z) ? q : p));

  // ---- the way to the guardian: a long passage between cases up to its ceiling, the merchant's bay half way down; a pair of oak doors slides
  // aside at its end; then the great reading room: cases round it up to 20 m, eight piers of cases, the floor clear
  const GATE = 3.2, RHW = 6.2, HR = 10, HB = 22;
  F.SHELL.library = Object.assign({}, F.SHELL.hall, {
    outdoor: false, shafts: false, perim: () => ({ walls: false, stub: STUB, h: 16, top: HB, beams: 0 }),
    ring(w, rng, RW, AD) {
      const gxs = w.exits.map((e) => e.x), WO = { h: HB, fr: HB - 1.8, tiers: [[0, 4.6], [5.0, 9.6], [10.0, 14.6], [15.0, 19.6]], lampY: [3.0, 7.6], lampEvery: 2 };
      let a = 0; for (const g of gxs) { wall(w, RW, AD, 'N', a, g - 2.5 - STUB, WO); a = g + 2.5 + STUB; } wall(w, RW, AD, 'N', a, RW, WO);
      for (const g of gxs) { over(w, g, 0, 1, HB); const c = stop(w, g - 2.5 - STUB, 16, -3, g + 2.5 + STUB, HB, 0, 'wood'); c.navIgnore = true; bx(w.batch, face('x', 0, 1, g - 2.5 - STUB), 'lbWood', 0, 7, -0.1, 5 + STUB * 2, HB, 0, [0.85, 0.84, 0.82], true); }
      wall(w, RW, AD, 'W', 0, AD, WO); wall(w, RW, AD, 'E', 0, AD, WO); ceiling(w, 0, 0, RW, AD + 1, HB, true, { step: 9, rise: 1.8 });
    },
    road(w, rng, RW, AD, RD) {
      const cx = RW / 2, gz0 = AD, gz1 = AD + 3, HC = HB + 1, nz = gz1 + (RD - gz1) * 0.5, B = w.batch;
      ground(w, cx - RHW - 6, gz0, cx + RHW, RD); w._lbZ = [[0, 0, RW, AD], [cx - RHW, gz1, cx + RHW, RD]];
      const WO = { h: HR, fr: HR - 0.9, tiers: [[0, 4.4], [4.7, 8.6]], lampY: [2.8], lampEvery: 2 };
      // (each side in its own stretch; behind them all is solid)
      wall(w, RW, RD, 'W', gz1, nz - 5, Object.assign({ at: cx - RHW }, WO)); wall(w, RW, RD, 'W', nz + 5, RD, Object.assign({ at: cx - RHW }, WO)); wall(w, RW, RD, 'E', gz1, RD, Object.assign({ at: cx + RHW }, WO)); wall(w, RW, RD, 'W', nz - 5, nz + 5, Object.assign({ at: cx - RHW - 6 }, WO));
      stop(w, 0, 0, gz1, cx - RHW, HC, nz - 5); stop(w, 0, 0, nz + 5, cx - RHW, HC, RD); stop(w, 0, 0, nz - 5, cx - RHW - 6, HC, nz + 5); stop(w, cx + RHW, 0, gz1, RW, HC, RD);
      for (const [z, n] of [[nz - 5, 1], [nz + 5, -1]]) { const f = face('x', z, n, cx - RHW - 6); bx(B, f, 'lbWood', 0, 0, -0.1, 6, HR, 0, [0.9, 0.9, 0.9], true); for (let q = 0; q < 3; q++) bx(B, f, 'lbWood', q * 2 + 0.25, 0.4, 0, q * 2 + 1.75, 3.4, 0.03, [1.05, 1.03, 1], true); }
      ceiling(w, cx - RHW - 7, gz1, cx + RHW + 1, w.arrCove ? RD - 0.1 : RD, HR, false, { step: 7, rise: 0.9 }); w.ceilingRoad = HR;
      for (const [x0, x1] of [[cx - RHW, cx - 4.6 - STUB], [cx + 4.6 + STUB, cx + RHW]]) if (x1 > x0) bx(B, face('x', RD, -1, x0), 'lbWood', 0, 0, -0.2, x1 - x0, HR, 0, [0.9, 0.9, 0.9], true);
      { const c = stop(w, 0, 0, RD, RW, HC, RD + 3); c.navIgnore = true; if (w.arrCove) c.alive = false; }
      if (!w.arrCove) over(w, cx, RD, -1, HR);
      runner(w, cx - 1.6, gz1 + 0.4, cx + 1.6, RD - 1.6, 0);
      for (const z of beamZs(gz1, RD, 7)) if (z > gz1 + 4 && z < RD - 4 && Math.round((z - gz1) / 7) % 2) pendant(w, cx, 6.0, z, HR - 1.6, { r: 0.26, I: 10, R: 15 });
      for (let z = gz1 + 8; z < RD - 8; z += 13) for (const s of [-1, 1]) { if (s < 0 && Math.abs(z - nz) < 9) continue; const x = cx + s * (RHW - 0.55); standard(w, x, 0, z, 0.9, true); }
      // the wall between the passage and the hall, its doorway, the doors
      const dh = 6.4; stop(w, 0, 0, gz0, cx - GATE, HC, gz1); stop(w, cx + GATE, 0, gz0, RW, HC, gz1); const ov = stop(w, cx - GATE, dh, gz0, cx + GATE, HC, gz1); ov.navIgnore = true;
      { const f = face('x', gz1, 1, cx - RHW); for (const [a, b] of [[0, RHW - GATE], [RHW + GATE, RHW * 2]]) { bx(B, f, 'lbWood', a, 0, -0.1, b, HR, 0, [0.9, 0.9, 0.9], true); bx(B, f, 'lbWood', a + 0.3, 0.5, 0, b - 0.3, 5.6, 0.04, [1.05, 1.03, 1], true); } bx(B, f, 'lbWood', RHW - GATE, dh, -0.1, RHW + GATE, HR, 0, [0.9, 0.9, 0.9]); frame(B, f, RHW - GATE, RHW + GATE, dh); }
      for (const [x0, x1] of [[cx - GATE, 1], [cx + GATE, -1]]) bx(B, face('z', x0, x1, gz0), 'lbWood', 0, 0, -0.1, 3, dh, 0, [0.8, 0.8, 0.8], true); quad(B._grp('lbWood'), [[cx - GATE, dh, gz0], [cx + GATE, dh, gz0], [cx + GATE, dh, gz1], [cx - GATE, dh, gz1]], [0, -1, 0], [[0, 0], [4, 0], [4, 2], [0, 2]], [0.6, 0.6, 0.6]);
      const WA = { h: HB, fr: HB - 1.8, tiers: [[0, 4.6], [5.0, 9.6], [10.0, 14.6], [15.0, 19.6]], lampY: [3.0, 7.6], lampEvery: 2, at: AD, nav: true };
      wall(w, RW, AD, 'S', 0, cx - GATE - 1.4, WA); wall(w, RW, AD, 'S', cx + GATE + 1.4, RW, WA); { const f = face('x', AD, -1, cx - GATE - 1.4); for (const [a, b] of [[0, 1.4], [GATE * 2 + 1.4, GATE * 2 + 2.8]]) bx(B, f, 'lbWood', a, 0, -0.2, b, HB, 0, [0.92, 0.91, 0.9], true); bx(B, f, 'lbWood', 1.4, dh, -0.2, GATE * 2 + 1.4, HB, 0, [0.88, 0.87, 0.85], true); frame(B, f, 1.4, GATE * 2 + 1.4, dh); }
      for (const s of [-1, 1]) sconce(w, cx + s * (GATE + 1.0), 3.6, gz1 + 0.05, 'pz', true);
      const col = w.addCollider(cx - GATE, 0, gz0 + 1.2, cx + GATE, dh, gz1 - 0.6, { surf: 'wood' }); col.vis = true; col.noFire = true;
      const door = { x: cx, gate: GATE, dh, z: (gz0 + gz1) / 2 + 0.3, col, k: 0, mesh: null, state: 'closed' }; col.follow = () => door.mesh;
      w.deferred.push((grp) => { const g = new THREE.Group(), b = new G.Batch(); doors(b, GATE, dh); b.build(w.mats, g, true, null); g.position.set(cx, 0, door.z); grp.add(g); door.mesh = g; });
      w.slideDoor = door; w.bossGate = { x: cx, z0: gz0, z1: gz1, w: GATE * 2, pc: null, slide: door };
      const bX = cx - RHW - 6 + 0.95; return { nz, side: -1, stands: [-3.2, -1.2, 0.8].map((dz) => [bX, nz + dz]), heal: [bX, nz + 3.6] };
    },
    dress(w, rng, RW, AD, cx) {
      runner(w, cx - 1.6, 9.6, cx + 1.6, AD - 0.4, 0, true);
      for (const z of beamZs(0, AD + 1, 9)) for (const x of [cx - 24, cx, cx + 24]) if (Math.round(z / 9) % 2 && z > 6 && z < AD - 6) crown(w, x, 11, z, HB - 2.5);
    },
    text: { sub: '— 書庫の奥へ —', icon: '📚', obj: '書庫の奥へ進め' },
  });
  function frame(B, f, a, b, h) { for (const [p, q] of [[a - 0.35, a], [b, b + 0.35]]) bx(B, f, 'lbWood', p, 0, 0, q, h + 0.4, 0.12, [1.12, 1.08, 1.02], true); bx(B, f, 'lbWood', a - 0.35, h, 0, b + 0.35, h + 0.4, 0.14, [1.12, 1.08, 1.02]); bx(B, f, 'lbWood', a - 0.5, h + 0.4, 0, b + 0.5, h + 0.55, 0.22, [1.15, 1.1, 1.05]); }
  function doors(B, hw, h) {
    for (const n of [-1, 1]) for (const s of [-1, 1]) {
      const f = face('x', n * 0.45, n, s < 0 ? -hw : 0); bx(B, f, 'lbWood', 0.01, 0, -0.45, hw - 0.01, h, 0, [0.95, 0.93, 0.9], true, 'b');
      for (const [y0, y1] of [[0.4, 1.7], [1.95, 4.3], [4.55, h - 0.35]]) for (const q of [0, 1]) { const a = 0.25 + q * (hw / 2 - 0.12), b = a + hw / 2 - 0.4; bx(B, f, 'lbWood', a, y0, 0, b, y1, 0.035, [1.12, 1.08, 1.02], true); bx(B, f, 'lbWood', a + 0.1, y0 + 0.1, 0.035, b - 0.1, y1 - 0.1, 0.06, [1.2, 1.14, 1.06], true); }
      const e = s < 0 ? hw - 0.2 : 0.12; bx(B, f, 'lbBrass', e, 1.72, 0, e + 0.08, 2.5, 0.03, [0.9, 0.8, 0.6]); bx(B, f, 'lbBrass', e + 0.02, 1.85, 0.03, e + 0.06, 2.35, 0.1, [1, 0.88, 0.66]);
    }
  }
  // the guardian's hall: eight piers of bookcases, square, up to 12 m; low desks by the side walls. LB.PIERS: where they stand (from the middle), PR: half their width
  LB.PIERS = [[-14, 15], [14, 15], [-14, 29], [14, 29], [-14, 45], [14, 45], [-14, 59], [14, 59]]; LB.PR = 1.1;
  H.ARENA.library = function (w, rng, RW, AD, cx) {
    const r = LB.PR; for (const [dx, z] of LB.PIERS) {
      const x = cx + dx; stop(w, x - r, 0, z - r, x + r, HB, z + r); w.bossPillars.push(V(x, 0, z)); const B = w.batch, T = [[0, 4.2], [4.2, 8.4], [8.4, 12.6]];
      for (const [f] of [[face('x', z + r, 1, x - r)], [face('x', z - r, -1, x - r)], [face('z', x + r, 1, z - r)], [face('z', x - r, -1, z - r)]]) { for (const [a, b] of T) caseFront(B, { P: (u, y, d) => f.P(u + 0.18, y, d), n: f.n, t: f.t }, r * 2 - 0.36, a, b, { key: x * 1.1 + z + a + f.n[0] * 3 + f.n[2] * 5, dep: 0.4 }); for (const u of [0, r * 2 - 0.18]) bx(B, f, 'lbWood', u, 0, -0.4, u + 0.18, HB, 0.02, [0.95, 0.94, 0.92], true); bx(B, f, 'lbWood', 0.18, 12.6, -0.4, r * 2 - 0.18, HB, -0.03, [0.88, 0.87, 0.85], true); }
      const f0 = face('x', z + r, 1, x); void f0; sconce(w, x, 3.1, z + r + 0.02, 'pz');
    }
    for (const s of [-1, 1]) for (const z of [14, 23.5, 44, 53.5]) desk(w, cx + s * 29, z, false, z + s);
  };
  // (LG.boss in this field: the hall above in place of the one its guardian's name draws, and nothing of the shared dressing)
  for (const k of ['shop', 'room', 'boss']) {
    const f0 = LG[k]; if (!f0) continue;
    LG[k] = function (area, ...r) {
      if (!(G.Tex.biomeFor && G.Tex.biomeFor(area) === 'library')) return f0.call(this, area, ...r);
      return within(() => {
        if (k !== 'boss' || (Array.isArray(r[1]) ? r[1][0] : r[1]) === 'sovereign') { const w = f0.call(this, area, ...r); if (w && w.batch) { litter(w, [[0, 0, w.W, w.D]], 1.4); bake(w); } return w; }
        const ad = H.arenaDressing, st = LG.bossStyle, fl = H.floors; H.arenaDressing = () => {}; H.floors = (w, a, b) => { mats(w); w._dressed = true; ground(w, 0, 0, a, b); };
        LG.bossStyle = function () { return Object.assign({}, st.apply(this, arguments), { arena: 'library' }); };
        try { const w = f0.call(this, area, ...r); if (w && w.batch) { litter(w, w._lbZ || [], 1.5); delete w._lbZ; bake(w, 2.0); } return w; } finally { H.arenaDressing = ad; LG.bossStyle = st; H.floors = fl; }
      });
    };
  }
  Object.assign(LB, { mats, bake, ground, face, quad, bx, caseFront, stack, desk, standard, sconce, pendant, crown, wall, ceiling, runner, openBook, within });
})();
