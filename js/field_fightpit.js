'use strict';
// 地下闘技場 (fightpit, the middle tier): a great amphitheatre under the ground. The whole area is its floor: a podium of brick all round with
// cells and drapes in it, over that nine tiers of stone seats with the dead sitting in them, an arcade, and a dome with a round hole in its
// crown that lets one broad shaft of daylight down. On the floor stands one of three places: a round pit of pale sand in a ring of cells with a
// gallery over them; two small pits with the box of honour between them; or a timber stage with its undercroft.
// What moves (one thing only): in the sand a groove is let in, two rails of iron with a stain as wide as the danger; toothed blades run along
// it, always the same way at the same pace. Studs of red glass beside it light up before a blade comes by. It cuts foes as it cuts you; the
// groove itself is stepped over. Where a blade is follows from one clock (F.tickMovers, below): the same on every screen.
// The seats stand outside the area's bounds: nobody gets among the dead, who never stir.
(function () {
  const LG = G.LevelGen, H = LG._, F = G.FieldGen, FB = F._;
  const P = () => G.Props;
  const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
  const FP = (G.Fightpit = {});
  // a number from 0 to 1 by place (the field's dice are not thrown for looks)
  const hsh = (x, z, k) => { let h = Math.imul(Math.round(x * 97) | 0, 374761393) ^ Math.imul(Math.round(z * 89) | 0, 668265263) ^ Math.imul((k | 0) + 1, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

  // ================================================================ the measures
  // W: the area's width. HP: the podium. UP: the galleries. TN tiers of seats, TH high and TD deep each. HA: the arcade over them. HC: the
  // dome's crown, RH: the hole in it. CR: the round of the area's corners. GH: the gatehouses
  const W = 90, HP = 5.4, UP = 4.5, SLAB = 0.4, TN = 9, TH = 0.56, TD = 1.02, HA = 17.4, HC = 27, RH = 9, CR = 12, GH = 14;
  FP.LAYOUTS = ['pit', 'twin', 'stage'];
  // the blades: R round, V metres a second, GAP between one and the next; what one does: a share of the whole HP of a foe and of yours
  const BL = (FP.BLADE = { R: 1.25, V: 6.5, GAP: 31, FOE: 0.2, ME: 0.12, AGAIN: 1.1, LEAD: 1.5 });
  Object.assign(FP, { W, HP, UP, HC });

  // ================================================================ surfaces (baked on the GPU by gfx.js, X.tex)
  const SURF = {
    // raked sand, trodden: fine grain, long soft ripples, scuffs of feet, old stains (4 m a tile)
    fpSand: [1024, 0.9, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 14., 2.), g1 = vnoise(uv * 512., 512., 3.), g2 = vnoise(uv * 256., 256., 4.), w = fbm(uv, 5., 6.);
  float rk = .5 + .5 * sin((uv.y * 44. + (w - .5) * 5.) * 6.2832), on = smoothstep(.42, .62, fbm(uv, 3., 9.));
  float ft = 0.; for (int i = 0; i < 2; i++) { vec2 q = uv * (7. + float(i) * 4.), c = floor(q), f = fract(q) - .5, r = hash22(mod(c, 7. + float(i) * 4.) + 13. * float(i)); f -= (r - .5) * .4; float a = r.x * 6.28, cs = cos(a), sn = sin(a); f = mat2(cs, -sn, sn, cs) * f; float d = length(f * vec2(2.6, 1.15)); ft = max(ft, smoothstep(.3, .16, d) * step(.35, r.y)); }
  vec3 c = mix(vec3(.57, .50, .39), vec3(.78, .715, .585), n1 * .6 + n2 * .4); c *= .86 + .28 * g1; c *= .94 + .12 * g2; c *= 1. - .13 * (1. - rk) * on; c *= 1. - ft * .07;
  float st = smoothstep(.64, .74, fbm(uv + .31, 4., 12.)) * smoothstep(.35, .6, n2); c = mix(c, vec3(.40, .22, .14), st * .34);
  float peb = smoothstep(.93, .97, vnoise(uv * 90., 90., 15.)); c = mix(c, vec3(.44, .41, .37), peb * .7);
  h = .5 + (n2 - .5) * .25 + (rk - .5) * .1 * on - ft * .09 + (g1 - .5) * .1 + peb * .12; col = S(c); rough = .97; metal = 0.;
}`],
    // thin flat bricks, warm, laid in thick pale mortar, soot in the hollows (1.6 m a tile: 16 courses)
    fpBrick: [1024, 1.0, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float r = floor(uv.y * 16.), x = uv.x * 5. + .5 * mod(r, 2.) + (hash12(vec2(r, 3.)) - .5) * .16, i = mod(floor(x), 5.); vec2 f = vec2(fract(x), fract(uv.y * 16.));
  float id = hash12(vec2(i + 7., r + 3.)), id2 = hash12(vec2(i + 31., r + 17.)), n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 24., 2.), g = vnoise(uv * 512., 512., 3.);
  vec2 e = min(f, 1. - f) * vec2(.32, .1); float wob = (n2 - .5) * .012, ed = min(e.x, e.y) + wob, b = smoothstep(.006, .014, ed);
  vec3 c = mix(vec3(.37, .19, .145), vec3(.52, .30, .22), id); c = mix(c, vec3(.47, .39, .31), step(.84, id2) * .75); c = mix(c, vec3(.21, .145, .135), step(id2, .14) * .85); c *= .8 + .4 * n2; c *= .93 + .14 * g;
  vec3 m = vec3(.50, .47, .42) * (.75 + .4 * n2); c = mix(m, c, b);
  float soot = smoothstep(.5, .85, n1); c *= 1. - soot * .36; float chip = smoothstep(.66, .74, vnoise(uv * 60., 60., 8.)) * smoothstep(.03, .01, ed) * b; c = mix(c, vec3(.52, .36, .26), chip * .6);
  h = .3 + b * (.35 + (id2 - .5) * .16) + (n2 - .5) * .16 - chip * .2 + (g - .5) * .05; col = S(c); rough = .93; metal = 0.;
}`],
    // travertine: pale gold, its long pits lying along the bed; dressed blocks 1.2 by 0.6 m (2.4 m a tile)
    fpStone: [1024, 0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float r = floor(uv.y * 4.), x = uv.x * 2. + .5 * mod(r, 2.), i = mod(floor(x), 2.); vec2 f = vec2(fract(x), fract(uv.y * 4.)); float id = hash12(vec2(i + 3., r + 9.));
  float n1 = fbm(uv + id * .3, 3., 1.), bed = fbmA(uv + vec2(id * .7, 0.), vec2(5., 60.), 2.), n2 = fbm(uv, 20., 3.), g = vnoise(uv * 512., 512., 4.), pit = smoothstep(.66, .76, fbmA(uv, vec2(26., 120.), 5.));
  vec3 c = mix(vec3(.53, .505, .455), vec3(.755, .73, .665), bed * .7 + id * .3); c *= .86 + .26 * n1; c *= .95 + .1 * g; c = mix(c, vec3(.44, .38, .31), pit * .34);
  vec2 e = min(f, 1. - f) * vec2(1.2, .6); float ed = min(e.x, e.y) + (n2 - .5) * .01, jn = smoothstep(.012, .003, ed), ar = smoothstep(.03, .008, ed); c = mix(c, vec3(.25, .19, .13), jn * .85); c *= 1. + ar * (1. - jn) * .12;
  float dirt = smoothstep(.5, .8, fbm(uv, 5., 11.)); c = mix(c, c * vec3(.66, .63, .58), dirt * .42);
  h = .62 - jn * .4 - pit * .18 + (n2 - .5) * .1 + (id - .5) * .05; col = S(c); rough = .84; metal = 0.;
}`],
    // the floor outside the sand: broad worn slabs, sand lodged in their joints (4 m a tile)
    fpPave: [1024, 0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float r = floor(uv.y * 5.), sh = hash12(vec2(r, 41.)) * .6, x = uv.x * 4. + sh, i = mod(floor(x), 4.); vec2 f = vec2(fract(x), fract(uv.y * 5.)); float id = hash12(vec2(i + 11., r + 2.)), id2 = hash12(vec2(i + 5., r + 27.));
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 22., 2.), g = vnoise(uv * 512., 512., 3.); vec2 e = min(f, 1. - f) * vec2(1., .8); float ed = min(e.x, e.y) + (n2 - .5) * .035;
  vec3 c = mix(vec3(.335, .33, .325), vec3(.50, .485, .46), id); c *= .82 + .36 * n2; c *= .95 + .1 * g; float cr = smoothstep(.012, .0, abs(fbm(uv + id2, 6., 7.) - .5)) * step(.72, id2); c = mix(c, vec3(.2, .15, .11), cr * .7);
  float jn = smoothstep(.03, .012, ed), sd = clamp(smoothstep(.5, .72, n1) * .75 + jn, 0., 1.); c = mix(c, vec3(.60, .535, .43) * (.82 + .3 * g), sd * .7); c *= 1. - smoothstep(.02, .0, abs(ed - .03)) * .15;
  h = .6 + (id - .5) * .08 + (n2 - .5) * .14 - jn * .22 - cr * .2; h = mix(h, .46 + (g - .5) * .06, sd * .5); col = S(c); rough = mix(.8, .97, sd); metal = 0.;
}`],
    // boards of a stage: thick, grey-brown, split, nailed, sand trodden in (2 m a tile: 7 boards)
    fpPlank: [1024, 0.9, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float y = uv.y * 7., i = floor(y), f = fract(y), id = hash12(vec2(i, 5.)), cut = fract(id * 7.3), dx = abs(fract(uv.x - cut + .5) - .5);
  float gr = fbmA(uv + vec2(0., id), vec2(4., 130.), 1.), f2 = fbmA(uv, vec2(16., 320.), 2.), n1 = fbm(uv, 4., 3.), g = vnoise(uv * 512., 512., 4.);
  vec3 c = mix(vec3(.27, .19, .13), vec3(.47, .36, .26), gr * .75 + id * .3); c *= .84 + .3 * f2; float sp = smoothstep(.72, .8, f2); c *= 1. - sp * .4;
  float ed = min(min(f, 1. - f) / 7., dx), gap = smoothstep(.0055, .002, ed); float nl = smoothstep(.007, .004, length(vec2(dx - .025, (abs(f - .5) - .28) / 7.)));
  float sd = smoothstep(.55, .75, n1) * .55; c = mix(c, vec3(.68, .56, .39) * (.85 + .3 * g), sd); c = mix(c, vec3(.06, .045, .03), gap * .9); c = mix(c, vec3(.13, .10, .085), nl);
  h = .6 + (gr - .5) * .2 - sp * .15 - gap * .4 + (id - .5) * .08 + nl * .06; col = S(c); rough = .9; metal = 0.;
}`],
    // heavy red cloth, its weave, faded along the folds, moth and dust (2 m a tile)
    fpCloth: [512, 0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float wv = .5 + .25 * sin(uv.x * 3.1416 * 420.) + .25 * sin(uv.y * 3.1416 * 420.), n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 16., 2.), n3 = vnoise(uv * 256., 256., 3.), st = fbmA(uv, vec2(40., 3.), 5.);
  vec3 c = mix(vec3(.37, .035, .045), vec3(.53, .07, .065), n1); c *= .78 + .4 * st; c *= .88 + .24 * n3; c = mix(c, vec3(.55, .32, .22), smoothstep(.6, .85, n2) * .25); c *= .9 + .2 * wv;
  h = .5 + (wv - .5) * .25 + (n2 - .5) * .2; col = S(c); rough = .96; metal = 0.;
}`],
    // the cloth of the gates: undyed wool, pale, its weave, a little gold thread in it (2 m a tile)
    fpLinen: [512, 0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float wv = .5 + .25 * sin(uv.x * 3.1416 * 300.) + .25 * sin(uv.y * 3.1416 * 300.), n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 16., 2.), st = fbmA(uv, vec2(40., 3.), 5.);
  vec3 c = mix(vec3(.80, .74, .58), vec3(.95, .91, .79), n1); c *= .84 + .28 * st; c = mix(c, vec3(.78, .58, .26), smoothstep(.62, .8, n2) * .35); c *= .92 + .16 * wv;
  h = .5 + (wv - .5) * .25 + (n2 - .5) * .2; col = S(c); rough = .95; metal = 0.;
}`],
    // ground steel: dark, scored in rings of the grindstone, rust in it, blood dried on it
    fpSteel: [512, 0.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 p = uv - .5; float r = length(p), a = atan(p.y, p.x), sc = vnoise(vec2(r * 300., 1.), 300., 2.) * .6 + vnoise(uv * 256., 256., 4.) * .4, n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 18., 3.);
  vec3 c = vec3(.66, .65, .62) * (.7 + .5 * sc); float ru = smoothstep(.52, .72, n1 * .6 + n2 * .4); c = mix(c, vec3(.33, .17, .09), ru * .75); float bl = smoothstep(.55, .7, fbm(uv + .4, 6., 9.)) * smoothstep(.25, .42, r); c = mix(c, vec3(.20, .025, .02), bl * .85);
  h = .5 + (sc - .5) * .2 - ru * .1; col = S(c); rough = .42 + ru * .45 + bl * .2; metal = .35 - ru * .3 - bl * .2; a = a;
}`],
  };
  const regSurf = () => { const X = G.GFX; if (X && X.EXSRC) for (const k in SURF) if (!X.EXSRC[k]) X.EXSRC[k] = SURF[k]; };
  regSurf();

  // ================================================================ light, air, materials
  // (the moon of the other fields is the day over the dome here: the dome's own shadow leaves only what comes through its hole)
  G.Tex.BIOMES.fightpit = { name: '地下闘技場', stone: '#b9b2a2', stone2: '#a29a8a', floor: '#ffffff', trim: '#c6bda8', rock: '#8a6f52', wood: '#8a6444', fog: '#4b443d', fogD: 0.0052, hemiS: '#cfd2d2', hemiG: '#83725f', amb: 1.08, moon: '#fff0d4', moonI: 3.6, sunDir: [0.13, 1, 0.1], torch: '#ffb066', flame: 0xffa040, cloth: '#6a1214', accent: 'bones' };
  const MK = ['fpSand', 'fpBrick', 'fpStone', 'fpPave', 'fpPlank', 'fpCloth', 'fpSteel', 'fpDark', 'fpGold', 'fpIron', 'fpStain', 'fpLinen', 'fpInlay'];
  function mats(w) {
    const M = G.Tex.materials('fightpit');
    if (!M.fpSand) {
      regSurf();
      const X = G.GFX, t = G.Tex.tex || {};
      const tx = (n, fb) => { let r = null; try { r = X && X.tex ? X.tex(n) : null; } catch (e) { r = null; } return r || fb || {}; };
      const mat = (tex, color, ns, extra) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: tex.map || null, normalMap: tex.normalMap || null, color: new THREE.Color(color), roughness: 1, metalness: 0 }, tex.orm ? { roughnessMap: tex.orm, aoMap: tex.orm } : null, extra || {})); m.normalScale.set(ns, ns); m.envMapIntensity = 0.3; return m; };
      const sd = tx('fpSand', t.smooth);
      const L = {
        fpSand: mat(sd, '#ffffff', 0.9, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), fpBrick: mat(tx('fpBrick', t.bricks), '#ffffff', 1), fpStone: mat(tx('fpStone', t.smooth), '#ffffff', 0.9), fpPave: mat(tx('fpPave', t.smooth), '#ffffff', 0.9), fpPlank: mat(tx('fpPlank', t.planks), '#ffffff', 1),
        fpCloth: mat(tx('fpCloth', t.cloth), '#ffffff', 0.7, { side: THREE.DoubleSide }), fpSteel: mat(tx('fpSteel', t.smooth), '#ffffff', 0.5, { metalness: 1, emissive: new THREE.Color(0.42, 0.37, 0.32), emissiveMap: tx('fpSteel', t.smooth).map || null }), fpDark: new THREE.MeshStandardMaterial({ color: 0x0b0705, roughness: 1, metalness: 0 }),
        fpGold: new THREE.MeshStandardMaterial({ color: 0xc89a44, roughness: 0.46, metalness: 0.4 }), fpIron: new THREE.MeshStandardMaterial({ color: 0x4c423a, roughness: 0.62, metalness: 0.25 }), fpStain: mat(sd, '#ffffff', 0.9, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
        fpLinen: mat(tx('fpLinen', t.cloth), '#ffffff', 0.7, { side: THREE.DoubleSide, emissive: new THREE.Color(0.34, 0.27, 0.15), emissiveMap: tx('fpLinen', t.cloth).map || null }), fpInlay: mat(tx('fpStone', t.smooth), '#ffffff', 0.9, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
      };
      for (const k of MK) { const m = L[k]; m.name = k; if (k === 'fpGold') m.userData.noCast = true; M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; }
      // (what every field shares, in this one's make: floors, blocks, timber)
      const as = (k, from, color) => { const m = L[from].clone(); m.name = k; if (k === 'trim') m.userData.noCast = true; if (color) m.color.set(color); M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; };
      as('floor', 'fpPave'); as('cobble', 'fpPave'); as('block', 'fpStone'); as('trim', 'fpStone', '#fff4e2'); as('wall', 'fpBrick'); as('woodDark', 'fpPlank', '#dcc8b4'); as('wood', 'fpPlank', '#e6d4be');
    }
    if (w && w.mats && w.mats.vc && w.mats.vc !== M.vc) for (const k of MK) if (!w.mats.vc[k]) w.mats.vc[k] = M.vc[k];
    // (drawn without shadows, the day would come through the dome: there it is only as bright as what it sheds about the hall)
    const S = G.save && G.save.data && G.save.data.settings; if (w && S && S.quality === 'low') w.envOverride = Object.assign({}, w.envOverride, { moonI: 0.75 });
    return M;
  }

  // ================================================================ building with it
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k], ONE = [1, 1, 1];
  const M4 = (x, y, z, sx, sy, sz, ry, rx, rz) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')), V(sx, sy, sz));
  const TG = {}, tg = (k, f) => TG[k] || (TG[k] = f());
  const cyl = (n) => tg('cyl' + (n || 10), () => new THREE.CylinderGeometry(1, 1, 1, n || 10)), rod = () => tg('rod', () => new THREE.CylinderGeometry(1, 1, 1, 5, 1, true)), ball = () => tg('ball', () => new THREE.SphereGeometry(1, 14, 9)), bead = () => tg('bead', () => new THREE.SphereGeometry(1, 7, 4)), ubox = () => tg('ubox', () => new THREE.BoxGeometry(1, 1, 1));
  function quad(G0, p, n, uv, c) {
    const b = G0.p.length / 3, four = c[0].length;
    if (G0.p.a instanceof Float32Array) {
      const A = G0.p.need(12), N = G0.n.need(12), U = G0.u.need(8), C = G0.c.need(12); let a = G0.p.length, m = G0.n.length, t = G0.u.length, e = G0.c.length; const fn = n[0].length;
      for (let k = 0; k < 4; k++) { const v = p[k], w = uv[k], q = four ? c[k] : c, o = fn ? n[k] : n; A[a++] = v[0]; A[a++] = v[1]; A[a++] = v[2]; N[m++] = o[0]; N[m++] = o[1]; N[m++] = o[2]; U[t++] = w[0]; U[t++] = w[1]; C[e++] = q[0]; C[e++] = q[1]; C[e++] = q[2]; }
      G0.p.length = a; G0.n.length = m; G0.u.length = t; G0.c.length = e;
    } else return;
    const nn = n[0].length ? n[0] : n, ax = p[1][0] - p[0][0], ay = p[1][1] - p[0][1], az = p[1][2] - p[0][2], bx = p[2][0] - p[0][0], by = p[2][1] - p[0][1], bz = p[2][2] - p[0][2];
    const out = (ay * bz - az * by) * nn[0] + (az * bx - ax * bz) * nn[1] + (ax * by - ay * bx) * nn[2] > 0;
    if (out) G0.i.push(b, b + 1, b + 2, b, b + 2, b + 3); else G0.i.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  // a face to build on: u along it from (x, z), y up, d out of it. face: along an axis ('x': the plane z = at; 'z': x = at), looking n; chord: from p to q ([x, z]), looking to the side o is on
  const face = (ax, at, n, a0) => (ax === 'x' ? { P: (u, y, d) => [a0 + u, y, at + n * d], n: [0, 0, n], t: [1, 0, 0], key: at * 3.1 + a0 } : { P: (u, y, d) => [at + n * d, y, a0 + u], n: [n, 0, 0], t: [0, 0, 1], key: at * 3.7 + a0 });
  const chord = (p, q, o) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), tx = (q[0] - p[0]) / L, tz = (q[1] - p[1]) / L; let nx = -tz, nz = tx; if ((o[0] - p[0]) * nx + (o[1] - p[1]) * nz < 0) { nx = -nx; nz = -nz; } return { P: (u, y, d) => [p[0] + tx * u + nx * d, y, p[1] + tz * u + nz * d], n: [nx, 0, nz], t: [tx, 0, tz], L, key: p[0] * 3.1 + p[1] * 1.7 }; };
  const UVM = { fpSand: 4, fpBrick: 1.6, fpStone: 2.4, fpPave: 4, fpPlank: 2, fpCloth: 2, fpLinen: 2, fpInlay: 2.4, fpSteel: 2, block: 2.4, trim: 2.4, wall: 1.6, woodDark: 2, wood: 2 };
  // a stretch of wall on a face, at depth d
  function flat(B, f, mk, u0, y0, u1, y1, d, c) { if (u1 - u0 < 0.005 || y1 - y0 < 0.005) return; const s = UVM[mk] || 2, k = f.key || 0; if (mk === 'fpPlank' && y1 - y0 > (u1 - u0) * 1.4) { quad(B._grp(mk), [f.P(u0, y0, d), f.P(u1, y0, d), f.P(u1, y1, d), f.P(u0, y1, d)], f.n, [[y0 / s, (k + u0) / s], [y0 / s, (k + u1) / s], [y1 / s, (k + u1) / s], [y1 / s, (k + u0) / s]], c || ONE); return; } quad(B._grp(mk), [f.P(u0, y0, d), f.P(u1, y0, d), f.P(u1, y1, d), f.P(u0, y1, d)], f.n, [[(k + u0) / s, y0 / s], [(k + u1) / s, y0 / s], [(k + u1) / s, y1 / s], [(k + u0) / s, y1 / s]], c || ONE); }
  // a box on a face; sk: faces left out ('b' behind, 'f' front, 'l', 'r', 't' top, 'u' under)
  function bx(B, f, mk, u0, y0, d0, u1, y1, d1, c, sk) {
    c = c || ONE; if (sk === undefined) sk = 'b'; const G0 = B._grp(mk), s = UVM[mk] || 2, k = f.key || 0, p = f.P, n = f.n, t = f.t, Q = (a, nn, ua, ub, va, vb, m) => quad(G0, a, nn, [[ua / s, va / s], [ub / s, va / s], [ub / s, vb / s], [ua / s, vb / s]], m === 1 ? c : mul(c, m)), neg = (v) => [-v[0], -v[1], -v[2]];
    if (!sk.includes('f')) Q([p(u0, y0, d1), p(u1, y0, d1), p(u1, y1, d1), p(u0, y1, d1)], n, k + u0, k + u1, y0, y1, 1);
    if (!sk.includes('b')) Q([p(u0, y0, d0), p(u1, y0, d0), p(u1, y1, d0), p(u0, y1, d0)], neg(n), k + u0, k + u1, y0, y1, 1);
    if (!sk.includes('l')) Q([p(u0, y0, d0), p(u0, y0, d1), p(u0, y1, d1), p(u0, y1, d0)], neg(t), d0, d1, y0, y1, 0.9);
    if (!sk.includes('r')) Q([p(u1, y0, d0), p(u1, y0, d1), p(u1, y1, d1), p(u1, y1, d0)], t, d0, d1, y0, y1, 0.9);
    if (!sk.includes('t')) Q([p(u0, y1, d0), p(u1, y1, d0), p(u1, y1, d1), p(u0, y1, d1)], [0, 1, 0], k + u0, k + u1, d0, d1, 1);
    if (!sk.includes('u')) Q([p(u0, y0, d0), p(u1, y0, d0), p(u1, y0, d1), p(u0, y0, d1)], [0, -1, 0], k + u0, k + u1, d0, d1, 0.6);
  }
  // a panel of wall with an arched opening in it: its middle uc, hw half wide, sides up to ys, the arch rises rs more
  const arcPt = (uc, hw, ys, rs, i, n) => { const a = PI * i / n; return [uc - Math.cos(a) * hw, ys + Math.sin(a) * rs]; };
  function archPanel(B, f, mk, u0, u1, y0, y1, uc, hw, ys, rs, c) {
    flat(B, f, mk, u0, y0, uc - hw, y1, 0, c); flat(B, f, mk, uc + hw, y0, u1, y1, 0, c);
    const s = UVM[mk] || 2, k = f.key || 0, n = 8, G0 = B._grp(mk); for (let i = 0; i < n; i++) { const a = arcPt(uc, hw, ys, rs, i, n), b = arcPt(uc, hw, ys, rs, i + 1, n); quad(G0, [f.P(a[0], a[1], 0), f.P(b[0], b[1], 0), f.P(b[0], y1, 0), f.P(a[0], y1, 0)], f.n, [[(k + a[0]) / s, a[1] / s], [(k + b[0]) / s, b[1] / s], [(k + b[0]) / s, y1 / s], [(k + a[0]) / s, y1 / s]], c || ONE); }
  }
  // the ring of stones round an opening, th wide, standing out by d; and what one sees of the wall's thickness through it, dep deep
  function archRing(B, f, uc, hw, ys, rs, th, d, dep, y0, c, mk) {
    c = c || ONE; mk = mk || 'fpStone'; const n = 9, G0 = B._grp(mk);
    for (let i = 0; i < n; i++) {
      const a = arcPt(uc, hw, ys, rs, i, n), b = arcPt(uc, hw, ys, rs, i + 1, n), A = arcPt(uc, hw + th, ys, rs + th, i, n), C = arcPt(uc, hw + th, ys, rs + th, i + 1, n), k = mul(c, 0.86 + 0.24 * hsh(i * 3.1 + f.key, uc, 5)), key = i === 4 ? 0.04 : 0;
      quad(G0, [f.P(a[0], a[1], d + key), f.P(b[0], b[1], d + key), f.P(C[0], C[1], d + key), f.P(A[0], A[1], d + key)], f.n, [[i * 0.17, 0.02], [i * 0.17 + 0.16, 0.02], [i * 0.17 + 0.16, 0.2], [i * 0.17, 0.2]], k);
      const mx = (A[0] + C[0]) / 2 - uc, my = (A[1] + C[1]) / 2 - ys, L = Math.hypot(mx, my) || 1, up = [f.t[0] * mx / L, my / L, f.t[2] * mx / L]; quad(G0, [f.P(A[0], A[1], 0), f.P(C[0], C[1], 0), f.P(C[0], C[1], d + key), f.P(A[0], A[1], d + key)], up, [[0, 0], [0.15, 0], [0.15, 0.05], [0, 0.05]], mul(k, 0.9));
      if (dep) quad(G0, [f.P(a[0], a[1], -dep), f.P(b[0], b[1], -dep), f.P(b[0], b[1], d), f.P(a[0], a[1], d)], [-up[0], -up[1], -up[2]], [[i * 0.17, 0], [i * 0.17 + 0.16, 0], [i * 0.17 + 0.16, (dep + d) / 2.4], [i * 0.17, (dep + d) / 2.4]], mul(k, 0.62));
    }
    for (const s of [-1, 1]) {
      const ua = s < 0 ? uc - hw - th : uc + hw, ub = s < 0 ? uc - hw : uc + hw + th; bx(B, f, mk, ua, y0, 0, ub, ys - 0.16, d, c); bx(B, f, mk, ua - 0.05, ys - 0.16, 0, ub + 0.05, ys, d + 0.05, mul(c, 1.08));
      if (dep) { const u = uc + s * hw, n1 = [-s * f.t[0], 0, -s * f.t[2]]; quad(G0, [f.P(u, y0, -dep), f.P(u, y0, d), f.P(u, ys, d), f.P(u, ys, -dep)], n1, [[0, y0 / 2.4], [(dep + d) / 2.4, y0 / 2.4], [(dep + d) / 2.4, ys / 2.4], [0, ys / 2.4]], mul(c, 0.66)); }
    }
  }
  const tube = (B, mk, a, b, r, c, g) => { const A = V(...a), C = V(...b), L = A.distanceTo(C), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), C.clone().sub(A).normalize()); B.geo(mk, g || rod(), new THREE.Matrix4().compose(A.add(C).multiplyScalar(0.5), q, V(r, L, r)), { tint: c || ONE }); };
  const IR = [0.9, 0.85, 0.8];
  // the bars of a cell in an arched opening
  function bars(B, f, uc, hw, ys, rs, d, y0) {
    const n = Math.max(3, Math.round(hw * 2 / 0.24)); for (let i = 1; i < n; i++) { const q = -1 + 2 * i / n, u = uc + q * hw, y = ys + Math.sqrt(Math.max(0, 1 - q * q)) * rs; tube(B, 'fpIron', f.P(u, y0, d), f.P(u, y, d), 0.024, mul(IR, 0.8 + 0.4 * hsh(i, f.key + uc, 9))); }
    for (const y of [y0 + 0.28, y0 + 1.35, ys]) bx(B, f, 'fpIron', uc - hw, y - 0.035, d - 0.035, uc + hw, y + 0.035, d + 0.035, IR, '');
    bx(B, f, 'fpIron', uc - 0.1, y0 + 0.28, d - 0.045, uc - 0.04, ys, d + 0.045, IR, ''); bx(B, f, 'fpIron', uc - 0.1, y0 + 1.0, d, uc + 0.14, y0 + 1.3, d + 0.09, mul(IR, 0.8), '');
  }
  // a cell behind an arch of a wall: its sides, back and floor, what lies in it, its bars. (What stops you is the wall's face: nobody is in there)
  function cell(w, B, f, uc, hw, ys, rs, dep, o) {
    o = o || {}; const y0 = o.y0 || 0, k = f.key + uc * 1.3, dk = 0.42; archRing(B, f, uc, hw, ys, rs, 0.3, 0.05, 0.3, y0, o.c);
    const W1 = hw + 0.25, top = ys + rs + 0.1, side = (s) => { const u = uc + s * W1, n1 = [-s * f.t[0], 0, -s * f.t[2]]; quad(B._grp('fpBrick'), [f.P(u, y0, -dep), f.P(u, y0, -0.3), f.P(u, top, -0.3), f.P(u, top, -dep)], n1, [[0, 0], [dep / 1.6, 0], [dep / 1.6, top / 1.6], [0, top / 1.6]], [mul(ONE, dk * 0.5), mul(ONE, dk), mul(ONE, dk * 0.8), mul(ONE, dk * 0.4)]); }; side(-1); side(1);
    flat(B, f, 'fpBrick', uc - W1, y0, uc + W1, top, -dep, mul(ONE, dk * 0.62));
    for (const s of [-1, 1]) quad(B._grp('fpDark'), [f.P(uc + s * hw, y0, -0.3), f.P(uc + s * W1, y0, -0.3), f.P(uc + s * W1, top, -0.3), f.P(uc + s * hw, top, -0.3)], [-f.n[0], 0, -f.n[2]], [[0, 0], [1, 0], [1, 1], [0, 1]], ONE);
    quad(B._grp('fpSand'), [f.P(uc - W1, y0 + 0.012, -dep), f.P(uc + W1, y0 + 0.012, -dep), f.P(uc + W1, y0 + 0.012, 0.02), f.P(uc - W1, y0 + 0.012, 0.02)], [0, 1, 0], [[0, 0], [hw / 2, 0], [hw / 2, dep / 4], [0, dep / 4]], [mul(ONE, 0.25), mul(ONE, 0.25), mul(ONE, 0.6), mul(ONE, 0.6)]);
    quad(B._grp('fpDark'), [f.P(uc - W1, top, -dep), f.P(uc + W1, top, -dep), f.P(uc + W1, top, -0.3), f.P(uc - W1, top, -0.3)], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], ONE);
    if (o.bars !== false) bars(B, f, uc, hw, ys, rs, -0.14, y0);
    const q = hsh(k, dep, 31), at = f.P(uc + (q - 0.5) * hw, y0, -dep * 0.62), R = new G.RNG((Math.floor(q * 1e9) ^ 77) >>> 0);
    if (q < 0.55) P().bones(w, at[0], y0 + 0.02, at[2], R); if (q > 0.35) for (const s of q > 0.7 ? [-1, 1] : [1]) { const c = f.P(uc + s * hw * 0.45, 0, -dep + 0.16); chain(w, c[0], y0 + 0.9 + q * 0.5, c[2], top - y0 - 1.0 - q * 0.5); }
  }
  // a hanging of red cloth on a wall: uc its middle, wd wide, its rod at yt, len long
  function drape(B, f, uc, wd, yt, len, d0, o) {
    const n = Math.max(6, Math.round(wd * 7)), m = 5, G0 = B._grp((o && o.mk) || 'fpCloth'), k = f.key + uc, c = (o && o.c) || [1, 1, 1], fold = (i, j) => (0.5 + 0.5 * Math.sin(i * 1.7 + k + Math.sin(i * 0.6 + k * 2) * 1.3)) * 0.075 * (0.35 + 0.65 * j / m), end = (i) => len * (1 - ((o && o.point) || 0) * Math.abs(i / n - 0.5) * 2), pt = (i, j) => f.P(uc - wd / 2 + wd * i / n, yt - end(i) * j / m, (d0 || 0.06) + fold(i, j));
    for (let i = 0; i < n; i++) { const e0 = fold(i, 3), e1 = fold(i + 1, 3), s = (e0 - e1) / (wd / n), L = Math.hypot(1, s), nn = [(f.n[0] + f.t[0] * s) / L, 0, (f.n[2] + f.t[2] * s) / L], sh = 0.62 + 0.38 * Math.min(1, (e0 + e1) / 0.1); for (let j = 0; j < m; j++) { const a = mul(c, sh * (j === 0 ? 0.7 : 1)), b = mul(c, sh); quad(G0, [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)], nn, [[i / n * wd / 2, -j / m * len / 2], [(i + 1) / n * wd / 2, -j / m * len / 2], [(i + 1) / n * wd / 2, -(j + 1) / m * len / 2], [i / n * wd / 2, -(j + 1) / m * len / 2]], [a, a, b, b]); }
      const lift = (p, y, q) => [p[0] + f.n[0] * q, p[1] + y, p[2] + f.n[2] * q], a = pt(i, m), b = pt(i + 1, m); quad(B._grp('fpGold'), [lift(a, -0.05, 0.008), lift(b, -0.05, 0.008), lift(b, 0.1, 0.008), lift(a, 0.1, 0.008)], nn, [[0, 0], [1, 0], [1, 1], [0, 1]], mul(ONE, 0.6 + 0.5 * sh)); }
    tube(B, 'fpIron', f.P(uc - wd / 2 - 0.16, yt + 0.03, (d0 || 0.06) + 0.05), f.P(uc + wd / 2 + 0.16, yt + 0.03, (d0 || 0.06) + 0.05), 0.035, IR, cyl(8)); for (const s of [-1, 1]) { const p = f.P(uc + s * (wd / 2 + 0.16), yt + 0.03, (d0 || 0.06) + 0.05); B.geo('fpGold', bead(), M4(p[0], p[1], p[2], 0.06, 0.06, 0.06), {}); }
  }
  // cloth hung in a bow along a rail from u0 to u1 at y
  function swag(B, f, u0, u1, y, dp, d) {
    const n = 8, m = 4, G0 = B._grp('fpCloth'), L = u1 - u0, pt = (i, j) => { const q = i / n, s = 4 * q * (1 - q); return f.P(u0 + L * q, y - s * dp * 0.35 - (0.16 + s * dp * 0.65) * j / m, d + 0.03 + 0.05 * Math.sin(j * 1.9) + 0.05 * s); };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const k = [0.7, 1, 0.66, 0.95][j]; quad(G0, [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)], [f.n[0], j % 2 ? 0.25 : -0.1, f.n[2]], [[i / n, j / 6], [(i + 1) / n, j / 6], [(i + 1) / n, (j + 1) / 6], [i / n, (j + 1) / 6]], mul(ONE, k)); }
  }
  // a box that stops you and is drawn by the above
  const stop = (w, x0, y0, z0, x1, y1, z1, surf, mk) => { const c = w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'stone' }); c.vis = true; c.noFire = true; c.mk = mk || 'fpBrick'; return c; };
  // what stops you of a thing that is round or askew: the boxes, s wide, whose middles are in it, laid together as large as may be
  function raster(w, x0, z0, x1, z1, s, inside, y0, y1, o) {
    const nx = Math.ceil((x1 - x0) / s), nz = Math.ceil((z1 - z0) / s), open = new Map(), out = []; o = o || {};
    for (let j = 0; j <= nz; j++) {
      const row = new Map(); if (j < nz) for (let i = 0, a = -1; i <= nx; i++) { const q = i < nx && inside(x0 + (i + 0.5) * s, z0 + (j + 0.5) * s); if (q && a < 0) a = i; if (!q && a >= 0) { row.set(a + ':' + i, [a, i]); a = -1; } }
      for (const [k, r] of [...open]) if (!row.has(k)) { const c = stop(w, x0 + r[0] * s, y0, z0 + r[2] * s, x0 + r[1] * s, y1, z0 + j * s, o.surf, o.mk); if (o.tag) c.tag = o.tag; if (o.bars) w.openWork(c, o.bars.map((h) => [c.x0, h[0], c.z0, c.x1, h[1], c.z1])); if (o.nav === false) c.navIgnore = true; out.push(c); open.delete(k); }
      for (const [k, r] of row) if (!open.has(k)) open.set(k, [r[0], r[1], j]);
    }
    return out;
  }
  // (every lamp told to the light laid into the walls and the floor below, bake: where, how strong, how far)
  const told = (w, x, y, z, k, R) => { (w._fpL || Object.defineProperty(w, '_fpL', { value: [], enumerable: false, configurable: true, writable: true }) && w._fpL).push([x, y, z, k, R]); };
  const dirOf = (n) => (Math.abs(n[0]) > 0.9 ? (n[0] > 0 ? 'px' : 'nx') : n[2] > 0 ? 'pz' : 'nz');
  // (props.js chain, a link of it in a quarter of the faces: some five hundred hang in the cells, none nearer than the bars)
  function chain(w, x, y, z, len) { const g = tg('link', () => new THREE.TorusGeometry(1, 0.15, 4, 8)); for (let i = 0, n = Math.max(1, Math.floor(len / 0.18)); i < n; i++) w.batch.geo('iron', g, M4(x, y + i * 0.18 + 0.09, z, 0.07, 0.11, 0.07, i % 2 ? PI / 2 : 0), {}); }
  function torch(w, f, u, y) { const p = f.P(u, y, 0.02), q = f.P(u, y, 1); P().torch(w, p[0], y, p[2], dirOf(f.n)); told(w, q[0], y + 0.7, q[2], 1.5, 11); }
  function fire(w, x, y, z, s, collide) { P().brazier(w, x, y, z, s, collide); told(w, x, y + 1.7 * s, z, 2.2 * s, 13 * s); }
  function bake(w, base) {
    const L = w._fpL; if (!L || !L.length) return; w._fpL = null; const C = 6, bins = new Map(), key = (i, j) => i * 4096 + j, SKIP = new Set(['glow', 'water', 'lava']);
    for (const l of L) for (let j = Math.floor((l[2] - l[4]) / C); j <= Math.floor((l[2] + l[4]) / C); j++) for (let i = Math.floor((l[0] - l[4]) / C); i <= Math.floor((l[0] + l[4]) / C); i++) { const k = key(i + 64, j + 64); let b = bins.get(k); if (!b) bins.set(k, (b = [])); b.push(l); }
    for (const mk in w.batch.g) {
      if (SKIP.has(mk)) continue; const d = w.batch.g[mk], raw = (g) => (Array.isArray(g) ? g : g.a), P0 = raw(d.p), N0 = raw(d.n), C0 = raw(d.c), n = d.p.length;
      for (let q = 0; q < n; q += 3) {
        const x = P0[q], y = P0[q + 1], z = P0[q + 2], b = bins.get(key(Math.floor(x / C) + 64, Math.floor(z / C) + 64)); let e = 0.84;
        if (b) for (let k = 0; k < b.length; k++) { const l = b[k], dy = l[1] - y, R2 = l[4] * l[4]; if (dy * dy >= R2) continue; const dx = l[0] - x, dz = l[2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= R2) continue; const D = Math.sqrt(d2) + 0.01, nl = (dx * N0[q] + dy * N0[q + 1] + dz * N0[q + 2]) / D, g = 1 - d2 / R2; e += l[3] * (nl > 0 ? 0.16 + 0.84 * nl : 0.16) * g * g / (1 + d2 / 9); }
        e = e > 1.5 ? 1.5 + (e - 1.5) * 0.42 : e; if (e > 2.3) e = 2.3; e *= base || 1; const wm = Math.min(1, Math.max(0, e - 1.0)); C0[q] *= e; C0[q + 1] *= e * (1 - 0.06 * wm); C0[q + 2] *= e * (1 - 0.18 * wm);
      }
    }
  }

  // ================================================================ the bowl: podium, seats, arcade, dome
  // the line round the bounds (x0..x1, z0..z1), its corners rounded by r: stretches [point, point, outward there, outward there, side]. cuts: [side, x from, x to] left out (the gatehouses)
  function round(x0, z0, x1, z1, r, st, cuts) {
    const out = [], put = (ax, az, bx, bz, n, side) => {
      const L = Math.hypot(bx - ax, bz - az), hor = az === bz, at = (q) => [ax + (bx - ax) * q / L, az + (bz - az) * q / L]; let free = [[0, L]];
      for (const [s, a, b] of cuts || []) if (s === side && hor) { const p = ax < bx ? a - ax : ax - b, q = ax < bx ? b - ax : ax - a; free = free.flatMap(([u, v]) => [[u, Math.min(v, p)], [Math.max(u, q), v]].filter(([m, k]) => k - m > 0.02)); }
      for (const [u, v] of free) { if (v - u < 0.02) continue; const m = Math.max(1, Math.round((v - u) / st)); for (let i = 0; i < m; i++) out.push([at(u + (v - u) * i / m), at(u + (v - u) * (i + 1) / m), n, n, side]); }
    }, arc = (cx, cz, a0) => { const m = Math.max(3, Math.round(r * PI / 2 / (st * 0.62))); for (let i = 0; i < m; i++) { const a = a0 + PI / 2 * i / m, b = a0 + PI / 2 * (i + 1) / m, p = [Math.cos(a), Math.sin(a)], q = [Math.cos(b), Math.sin(b)]; out.push([[cx + p[0] * r, cz + p[1] * r], [cx + q[0] * r, cz + q[1] * r], p, q, 'c']); } };
    put(x0 + r, z0, x1 - r, z0, [0, -1], 'N'); arc(x1 - r, z0 + r, -PI / 2); put(x1, z0 + r, x1, z1 - r, [1, 0], 'E'); arc(x1 - r, z1 - r, 0); put(x1 - r, z1, x0 + r, z1, [0, 1], 'S'); arc(x0 + r, z1 - r, PI / 2); put(x0, z1 - r, x0, z0 + r, [-1, 0], 'W'); arc(x0 + r, z0 + r, PI);
    return out;
  }
  const off = (p, n, d) => [p[0] + n[0] * d, p[1] + n[1] * d];
  // the podium's face over one stretch: a plinth, brick, a course of stone at breast height, a cornice, a parapet; then what is in it: a cell, a hanging, a plain arch
  function podium(w, f, L, h, o) {
    o = o || {}; const B = w.batch, y0 = o.y0 || 0, c = o.c || ONE;
    bx(B, f, 'fpStone', 0, y0, 0, L, y0 + 0.5, 0.14, mul(c, 0.86)); bx(B, f, 'fpStone', 0, h - 0.62, 0, L, h - 0.4, 0.12, c); bx(B, f, 'fpStone', 0, h - 0.4, 0, L, h, 0.24, mul(c, 1.06));
    const hole = o.what === 'cell' && L > 3.2, uc = L / 2, hw = Math.min(1.15, L / 2 - 0.7), ys = y0 + 1.75, rs = hw * 0.95;
    if (hole) { archPanel(B, f, 'fpBrick', 0, L, y0 + 0.5, h - 0.62, uc, hw, ys, rs, c); cell(w, B, f, uc, hw, ys, rs, 2.5, { y0: y0 + 0.001 }); bx(B, f, 'fpStone', 0, y0, 0, uc - hw - 0.3, y0 + 0.5, 0.15, mul(c, 0.86)); }
    else flat(B, f, 'fpBrick', 0, y0 + 0.5, L, h - 0.62, 0, c);
    if (!hole && L > 1.8 && o.what === 'drape') drape(B, f, uc, Math.min(2.4, L - 0.7), h - 0.75, h - y0 - 2.0 + (hsh(f.key, 1, 3) - 0.5) * 0.5, 0.05, { point: hsh(f.key, 2, 4) > 0.5 ? 0.25 : 0 });
    if (!hole && L > 2.6 && o.what === 'arch') { const H1 = Math.min(1.1, L / 2 - 0.5); archRing(B, f, uc, H1, h - 2.4, H1, 0.26, 0.07, 0, y0 + 0.5, mul(c, 0.95)); flat(B, f, 'fpBrick', uc - H1, y0 + 0.5, uc + H1, h - 2.4, 0.01, mul(c, 0.62)); }
    if (o.swag && L > 1.5) swag(B, f, 0.1, L - 0.1, h - 0.42, 0.75, 0.16);
    // (pilasters at both ends of the stretch, half a one each)
    if (o.pil !== false) for (const [a, b] of [[0, 0.3], [L - 0.3, L]]) bx(B, f, 'fpStone', a, y0 + 0.5, 0, b, h - 0.62, 0.1, mul(c, 0.96));
  }
  // what is in the next stretch: cells and hangings by turns, now and then an arch walled up
  const WHAT = (i) => ['cell', 'drape', 'cell', 'arch'][i % 4];
  const domeY = (q) => HA + (HC - HA) * Math.sin(Math.min(1, Math.max(0, q)) * PI / 2);
  // o: { r corner, hp podium, cuts, tn tiers, towers: [[side, x, half width]] , noS: the podium left out on the south (drawn by another) }
  function bowl(w, RW, RD, o) {
    const B = w.batch, hp = o.hp || HP, r = o.r, cx = RW / 2, cz = o.cz || RD / 2, cuts = (o.towers || []).map(([s, x, hw]) => [s, x - hw, x + hw]), R0 = round(0, 0, RW, RD, r, 5.2, cuts), lowQ = !!(w.envOverride && w.envOverride.moonI), Yt = (i) => hp + 0.5 + i * TH, dTop = 0.9 + TN * TD, ah = Yt(TN);
    // ---- the podium's face; the boxes of its round corners
    let i = 0; for (const [p, q, n, m, side] of R0) { const f = chord(p, q, [cx, RD / 2]); podium(w, f, f.L, hp, { what: WHAT(i + (side === 'E' || side === 'N' ? 1 : 0)), swag: i % 3 === 0 }); if (i % 4 === 1 && f.L > 2) { torch(w, f, 0.02 + 0.13, 2.9); } i++; void n; void m; }
    for (const [x, z, sx, sz] of [[0, 0, 1, 1], [RW, 0, -1, 1], [RW, RD, -1, -1], [0, RD, 1, -1]]) {
      const ax = x + sx * r, az = z + sz * r, x0 = Math.min(x, ax), z0 = Math.min(z, az);
      const L = raster(w, x0, z0, x0 + r, z0 + r, 0.5, (a, b) => Math.hypot(a - ax, b - az) > r - 0.12, -1, hp, { nav: false });
      for (const c of L) w.skyCap(c.x0, hp, c.z0, c.x1, c.z1);
    }
    for (const [x0, z0, x1, z1] of [[-3, 0, 0, RD], [RW, 0, RW + 3, RD]]) { const c = stop(w, x0, -1, z0, x1, hp, z1); c.navIgnore = true; }
    for (const [s, zz] of [['N', -3], ['S', RD]]) { if (s === 'S' && o.noS) continue; let a = 0; for (const [, p, q] of cuts.filter((k) => k[0] === s).sort((k, l) => k[1] - l[1])) { if (p > a) stop(w, a, -1, zz, p, hp, zz + 3).navIgnore = true; a = q; } if (a < RW) stop(w, a, -1, zz, RW, hp, zz + 3).navIgnore = true; }
    // ---- the seats: a walk behind the parapet, then the tiers; a flight of steps through them here and there
    const GS = B._grp('fpStone'), seats = [];
    i = 0; for (const [p, q, n, m, side] of R0) {
      i++; const shade = (k) => 0.92 - 0.05 * k, strip = (d0, d1, y, k) => { const a = off(p, n, d0), b = off(q, m, d0), c = off(q, m, d1), e = off(p, n, d1), L = Math.hypot(b[0] - a[0], b[1] - a[1]); quad(GS, [[a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], [e[0], y, e[1]]], [0, 1, 0], [[i * 1.3, d0 / 2.4], [i * 1.3 + L / 2.4, d0 / 2.4], [i * 1.3 + L / 2.4, d1 / 2.4], [i * 1.3, d1 / 2.4]], mul(ONE, k)); };
      const rise = (d, y0, y1, k) => { const a = off(p, n, d), b = off(q, m, d), L = Math.hypot(b[0] - a[0], b[1] - a[1]); quad(GS, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [[-n[0], 0, -n[1]], [-m[0], 0, -m[1]], [-m[0], 0, -m[1]], [-n[0], 0, -n[1]]], [[i * 1.3, y0 / 2.4], [i * 1.3 + L / 2.4, y0 / 2.4], [i * 1.3 + L / 2.4, y1 / 2.4], [i * 1.3, y1 / 2.4]], mul(ONE, k)); };
      strip(-0.24, 0.3, hp, 1); strip(0.3, 0.9, hp - 0.4, 0.5); rise(0.9, hp - 0.4, Yt(0) + 0.0, 0.7);
      const way = i % 5 === 2 && side !== 'c';
      for (let t = 0; t < TN; t++) {
        const d0 = 0.9 + t * TD, y = Yt(t); strip(d0, d0 + TD * 0.6, y, shade(t)); strip(d0 + TD * 0.6, d0 + TD, y - 0.12, shade(t) * 0.72); rise(d0 + TD * 0.6, y - 0.12, y, 0.5); if (t < TN - 1) rise(d0 + TD, y - 0.12, Yt(t + 1), shade(t) * 0.8);
        if (way) { const g = chord(off(p, n, d0), off(q, m, d0), [cx, RD / 2]), u = g.L / 2; bx(B, g, 'fpStone', u - 0.55, y - 0.02, -0.5, u + 0.55, y + TH * 0.5, 0, mul(ONE, 0.62 - t * 0.02)); }
        if (!lowQ || t % 2 === 0) { const a = off(p, n, d0 + 0.34), b = off(q, m, d0 + 0.34), L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.floor(L / 0.86); for (let j = 0; j < k; j++) { const u = (j + 0.5) / k, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u; if (way && Math.abs(u - 0.5) * L < 0.9) continue; if (hsh(x, z, 7) > (t < 5 ? 0.8 : 0.62)) continue; const nx = n[0] + (m[0] - n[0]) * u, nz = n[1] + (m[1] - n[1]) * u; seats.push([x, y, z, Math.atan2(-nx, -nz), t]); } }
      }
      rise(dTop, Yt(TN - 1) - 0.12, ah, 0.6);
      // the arcade on top of them: an arch in every stretch, dark behind, a drape in some, a lamp in others
      const a = off(p, n, dTop), b = off(q, m, dTop), f = chord(a, b, [cx, RD / 2]), L = f.L, uc = L / 2, hw = L * 0.31, ys = ah + 3.1, rs = hw;
      archPanel(B, f, 'fpBrick', 0, L, ah, HA - 0.5, uc, hw, ys, rs, mul(ONE, 0.9)); archRing(B, f, uc, hw, ys, rs, 0.34, 0.1, 1.0, ah, mul(ONE, 0.92)); flat(B, f, 'fpDark', uc - hw - 0.4, ah, uc + hw + 0.4, ys + rs + 0.4, -1.0); bx(B, f, 'fpStone', 0, HA - 0.5, 0, L, HA, 0.3, mul(ONE, 0.95)); bx(B, f, 'fpStone', -0.24, ah, 0, 0.24, HA - 0.5, 0.18, mul(ONE, 0.9));
      if (i % 3 === 0) drape(B, f, uc, hw * 1.7, ys + rs * 0.72, 3.4, -0.6, { c: [0.8, 0.8, 0.8] }); else if (i % 3 === 1) { const l = f.P(uc, ys - 0.2, -0.5); w.batch.geo('glow', bead(), M4(l[0], l[1], l[2], 0.16, 0.22, 0.16), { tint: [1.6, 0.75, 0.25] }); told(w, ...f.P(uc, ys, 0.8), 1.6, 9); }
    }
    // (behind a gatehouse the arcade goes on: the stretch it cuts out of the seats is closed by its own block, tower)
    for (const [s, x, hw] of o.towers || []) tower(w, s, x, s === 'N' ? 0 : RD, hw, dTop, ah, [cx, RD / 2]);
    for (const [x0, z0, x1, z1, k] of [[0, -1, RW, -1, 'N'], [0, 1, RW, 1, 'S'], [-1, 0, -1, RD, 'W'], [1, 0, 1, RD, 'E']]) {
      // (what stops a shot among the seats: a box for each tier along the straight sides)
      if (o.noShot) continue; void x0; void z0; void x1; void z1;
      for (let t = 0; t < TN; t += 1) { const a = 0.9 + t * TD, b = t === TN - 1 ? a + TD : a + TD, y = Yt(t); const put = (X0, Z0, X1, Z1) => { const c = stop(w, X0, hp - 0.4, Z0, X1, y, Z1); c.navIgnore = true; };
        if (k === 'W') put(-b, r, -a, RD - r); else if (k === 'E') put(RW + a, r, RW + b, RD - r); else { let u = r; const zA = k === 'N' ? -b : RD + a, zB = k === 'N' ? -a : RD + b; for (const [, p, q] of cuts.filter((c) => c[0] === k).sort((c, d) => c[1] - d[1])) { if (p > u) put(u, zA, p, zB); u = q; } if (RW - r > u) put(u, zA, RW - r, zB); } }
    }
    for (const [x0, z0, x1, z1] of [[-14, -14, -dTop, RD + 14], [RW + dTop, -14, RW + 14, RD + 14], [-dTop, -14, RW + dTop, -dTop], [-dTop, RD + dTop, RW + dTop, RD + 14]]) if (!(o.noS && z0 > RD)) stop(w, x0, hp, z0, x1, HC + 4, z1).navIgnore = true;
    // ---- the dome: five rows of coffers from the arcade in to the hole in its crown
    const Rw = round(-dTop, -dTop, RW + dTop, RD + dTop, r + dTop, 5.6), N = 5, GD = B._grp('fpStone'), GB = B._grp('fpBrick'), at = (p, t) => { const a = Math.atan2(p[1] - cz, p[0] - cx), qx = cx + Math.cos(a) * RH, qz = cz + Math.sin(a) * RH; return [p[0] + (qx - p[0]) * t, domeY(t), p[1] + (qz - p[1]) * t]; };
    const mid = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    const PL = [[0.30, 0.43, 0.52], [0.56, 0.53, 0.49]]; for (let pi = 0; pi < Rw.length; pi++) for (let j = 0; j < N; j++) {
      // (toward the crown two stretches make one coffer, at the last ring four: they stay near as wide as they are high)
      const wide = j < 2 ? 1 : j < 4 ? 2 : 4; if (pi % wide) continue; const p = Rw[pi][0], q = Rw[Math.min(Rw.length, pi + wide) - 1][1];
      const t0 = j / N, t1 = (j + 1) / N, A = at(p, t0), C = at(q, t0), D = at(q, t1), E = at(p, t1), nx = cx - (A[0] + D[0]) / 2, nz = cz - (A[2] + D[2]) / 2, nl = Math.hypot(nx, nz) || 1, e = 0.18 + 0.1 * (1 - t0), nn = [nx / nl * e * 3, -1, nz / nl * e * 3].map((v, _, a) => v / Math.hypot(...a)), k = (0.86 + 0.12 * hsh(p[0], j, 21)) * (0.8 + 0.45 * t1 * t1);
      const cen = mid(mid(A, C, 0.5), mid(E, D, 0.5), 0.5), inn = (v, s, up) => { const g = mid(v, cen, s); return [g[0], g[1] + up, g[2]]; }, a1 = inn(A, 0.24, 0), c1 = inn(C, 0.24, 0), d1 = inn(D, 0.24, 0), e1 = inn(E, 0.24, 0), a2 = inn(A, 0.34, 0.55), c2 = inn(C, 0.34, 0.55), d2 = inn(D, 0.34, 0.55), e2 = inn(E, 0.34, 0.55);
      const q4 = (G0, P4, s, N0) => quad(G0, P4, N0 || nn, P4.map((v) => [(v[0] + v[1] * 0.6) / 2.4, (v[2] + v[1] * 0.3) / 2.4]), s.length ? s : mul(ONE, s)), GP = B._grp('fpSand');
      q4(GD, [A, C, c1, a1], k); q4(GD, [C, D, d1, c1], k * 0.95); q4(GD, [D, E, e1, d1], k); q4(GD, [E, A, a1, e1], k * 0.95);
      q4(GD, [a1, c1, c2, a2], k * 0.55); q4(GD, [c1, d1, d2, c2], k * 0.66); q4(GD, [d1, e1, e2, d2], k * 0.8); q4(GD, [e1, a1, a2, e2], k * 0.66); void GB;
      // (the ground of a coffer: painted plaster, a faded blue and a grey by turns: red and pale cloth stands out before it, a gilt boss in its middle)
      q4(GP, [a2, c2, d2, e2], mul(PL[(Math.floor(pi / wide) + j) % 2], k * 0.8)); { const c0 = mid(mid(a2, c2, 0.5), mid(e2, d2, 0.5), 0.5), rr = 0.42 + 0.1 * (wide - 1); B.geo('fpGold', bead(), M4(c0[0], c0[1] - 0.06, c0[2], rr, 0.2, rr), { tint: mul(ONE, 0.9 + 0.5 * t1) }); }
      if (j === N - 1) { const up = (v) => [v[0], v[1] + 2.2, v[2]]; quad(GD, [E, D, up(D), up(E)], [-(E[0] - cx) / RH, 0, -(E[2] - cz) / RH], [[p[0] / 2.4, 0], [q[0] / 2.4, 0], [q[0] / 2.4, 0.9], [p[0] / 2.4, 0.9]], mul(ONE, 1.25)); }
    }
    // (what stops a shot, a hook, a flyer: steps of boxes under it, as the dome rises)
    const dOut = (x, z) => { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) || 0.01; if (d < RH) return 2; const ux = dx / d, uz = dz / d; let t = 400; const hx = RW / 2 + dTop, zlo = -dTop - cz, zhi = RD + dTop - cz; if (Math.abs(ux) > 1e-3) t = Math.min(t, hx / Math.abs(ux)); if (uz > 1e-3) t = Math.min(t, zhi / uz); if (uz < -1e-3) t = Math.min(t, zlo / uz); return (t - d) / (t - RH); };
    for (let b = 0; b < 6; b++) { const q0 = b / 6, q1 = (b + 1) / 6, y = domeY((q0 + q1) / 2) + (b === 0 ? 0.6 : 0); for (const c of raster(w, 0, 0, RW, RD, 2, (x, z) => { const q = dOut(x, z); return b === 5 ? q >= q0 : q >= q0 && q < q1; }, y, HC + 4, { nav: false })) c.vault = true; }
    w.ceilingY = domeY(0.12);
    // (long hangings from the dome over the way to each gate, over all that stands on the floor: wherever you are, two in a line lead to one)
    if (!o.noS) for (const [s, gx] of o.towers || []) if (s === 'N') for (const z of [20, 34, 47]) {
      const x = gx + (cx - gx) * 0.06 * (z / 20), q = dOut(x, z); if (q > 1) continue; const yt = domeY(q) - 1.6, t = face('x', z, 1, x);
      for (const e of [-1, 1]) tube(B, 'fpIron', [x + e * 0.95, yt + 0.03, z + 0.1], [x + e * 0.95, yt + 2.2, z + 0.1], 0.03, IR); drape(B, t, 0, 2.2, yt, 5.6, 0, { point: 0.35, mk: 'fpLinen' }); B.geo('glow', bead(), M4(x, yt - 6.1, z, 0.2, 0.3, 0.2), { tint: [2.4, 1.5, 0.6] }); tube(B, 'fpIron', [x, yt - 5.9, z], [x, yt - 5.3, z], 0.02, IR);
    }
    // ---- the day in the hole, the light that falls through it, the dead in their seats
    const sd = w.mats.biome.sunDir, sl = Math.hypot(...sd); w.fpSun = { x: cx, z: cz };
    w.deferred.push((grp) => {
      const sky = new THREE.Mesh(new THREE.CircleGeometry(RH + 4, 28), new THREE.MeshBasicMaterial({ color: 0xdfeaff, fog: false })), day = (w.fpDay = [sky]); sky.rotation.x = PI / 2; sky.position.set(cx + 1, HC + 5, cz + 1); sky.castShadow = false; grp.add(sky);
      const H1 = HC + 2, dx = -sd[0] / sl, dz = -sd[2] / sl; for (const [k, op] of [[1, 0.085], [0.72, 0.085], [0.4, 0.08]]) { const g = new THREE.CylinderGeometry(RH * k, RH * k, H1, 28, 1, true), a = g.attributes.position; for (let q = 0; q < a.count; q++) { const dn = (H1 / 2 - a.getY(q)); a.setX(q, a.getX(q) + dx * dn); a.setZ(q, a.getZ(q) + dz * dn); } const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: G.Tex.spr.lightshaft, color: 0xffe6bc, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.position.set(cx, H1 / 2, cz); m.renderOrder = 8; m.castShadow = false; m.userData.nomerge = true; grp.add(m); day.push(m); }
      sky.userData.nomerge = true;
    });
    told(w, cx, 9, cz, 1.0, 30);
    crowd(w, seats);
    return { seats: seats.length };
  }
  // a gatehouse: the block over and behind a gate (the gate's own frame and the wall it is in are the area's: perimeter)
  const archFill = (B, f, uc, hw, y0, ys, rs) => { const n = 8; flat(B, f, 'fpDark', uc - hw, y0, uc + hw, ys, 0.02); for (let i = 0; i < n; i++) { const a = arcPt(uc, hw, ys, rs, i, n), b = arcPt(uc, hw, ys, rs, i + 1, n); quad(B._grp('fpDark'), [f.P(a[0], ys, 0.02), f.P(b[0], ys, 0.02), f.P(b[0], b[1], 0.02), f.P(a[0], a[1], 0.02)], f.n, [[0, 0], [1, 0], [1, 1], [0, 1]], ONE); } };
  function tower(w, s, x, z, hw, dep, ah, mid) {
    const B = w.batch, n = s === 'N' ? 1 : -1, f = face('x', z, n, x - hw), L = hw * 2, c = ONE; void mid; void ah;
    for (const u of [0, L]) { const sgn = u ? 1 : -1, g = { P: (d, y, k) => f.P(u + sgn * k, y, -d), n: [sgn, 0, 0], t: [0, 0, -n], key: x + u }; flat(B, g, 'fpBrick', 0, 3, dep, GH - 0.5, 0, mul(c, 0.8)); bx(B, g, 'fpStone', 0, GH - 0.5, 0, dep, GH, 0.2, c); }
    flat(B, f, 'fpStone', 0, 5.2, L, GH, 0.005, mul(c, 0.9)); bx(B, f, 'fpStone', -0.2, GH - 0.5, 0, L + 0.2, GH, 0.3, mul(c, 1.05)); bx(B, f, 'fpStone', -0.2, GH, -dep, L + 0.2, GH + 0.02, 0.3, mul(c, 0.7), 'bu');
    // (over its top, back in the line of the arcade: the wall between that and the dome, one blind arch in it)
    flat(B, f, 'fpBrick', -0.6, GH - 1, L + 0.6, HA - 0.5, -dep, mul(c, 0.9)); bx(B, f, 'fpStone', -0.6, HA - 0.5, -dep, L + 0.6, HA, -dep + 0.3, mul(c, 0.95)); for (const u of [-0.6, L + 0.3]) bx(B, f, 'fpStone', u, GH - 1, -dep, u + 0.3, HA - 0.5, -dep + 0.18, mul(c, 0.9));
    { const g = { P: (u, y, d) => f.P(u, y, d - dep), n: f.n, t: f.t, key: f.key }; archRing(B, g, L / 2, 1.5, GH + 0.9, 1.5, 0.3, 0.1, 0, GH, mul(c, 0.92)); archFill(B, g, L / 2, 1.5, GH, GH + 0.9, 1.5); }
    const k = stop(w, x - hw, GH - 5, s === 'N' ? z - dep : z, x + hw, GH, s === 'N' ? z : z + dep); k.navIgnore = true; k.gateFrame = true;
    for (let u = 0.35; u < L; u += 1.35) { bx(B, f, 'fpStone', u, GH, -0.5, u + 0.8, GH + 0.8, 0.12, mul(c, 1.0), ''); }
    // (over the battlements, higher than all that stands on the floor: three great lamps on a gilt bar between two posts. Pale cloth and these are at the gates alone)
    for (const e of [-1, 1]) { const p = f.P(hw + e * 2.3, GH, -0.9); B.geo('fpGold', cyl(8), M4(p[0], GH + 1.5, p[2], 0.1, 3.0, 0.1), {}); B.geo('fpGold', ball(), M4(p[0], GH + 3.1, p[2], 0.19, 0.24, 0.19), {}); } bx(B, f, 'fpGold', hw - 2.5, GH + 2.55, -0.97, hw + 2.5, GH + 2.71, -0.83, ONE, '');
    for (const e of [-1, 0, 1]) { const q = f.P(hw + e * 1.45, 0, -0.9), y = GH + 1.85 + (e ? 0 : 0.12); tube(B, 'fpIron', [q[0], y + 0.4, q[2]], [q[0], GH + 2.55, q[2]], 0.03, IR); B.geo('fpGold', cyl(8), M4(q[0], y + 0.4, q[2], 0.2, 0.12, 0.2), {}); B.geo('fpGold', cyl(8), M4(q[0], y - 0.42, q[2], 0.24, 0.1, 0.24), {}); B.geo('glow', ball(), M4(q[0], y, q[2], 0.3, 0.38, 0.3), { tint: [2.6, 1.75, 0.8] }); } { const q = f.P(hw, 0, 2.2); w.addLight(q[0], 8.5, q[2], { flame: 0, emit: false, intensity: 14, range: 16, prio: 0.9, steady: true }); told(w, q[0], 9, q[2], 1.7, 13); }
    // (two long hangings on it, a fire at each end of its top)
    for (const e of [-1, 1]) { drape(B, f, hw + e * (hw - 0.7), 1.25, GH - 0.7, 5.4, 0.06, { point: 0.45, mk: 'fpLinen' }); const p = f.P(hw + e * (hw - 0.7), GH + 0.05, -1.3); fire(w, p[0], GH + 0.05, p[2], 1.1, false); }
  }
  // ---- the dead in the seats: two sittings and one under a cloth. lod 0: the front row, with ribs and eyes; 1: those behind it; 2: the upper
  // tiers, never nearer than 15 m, of a few facets (there are two thousand of them: what each is made of counts). They never move
  const sitter = (lod, k) => tg('sit' + lod + k, () => {
    const B = new G.Batch(), G0 = B._grp('m'), bone = [0.60, 0.54, 0.43], N0 = lod ? 3 : 5, lean = [0.16, 0.34, 0.06][k], T = (p, q, r, r2, c, n1) => { const n = n1 || N0; const a = V(...p), b = V(...q), d = b.clone().sub(a).normalize(), s = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), u = s.clone().cross(d).normalize(), v = d.clone().cross(u), t0 = lod ? PI / 2 : 0; for (let i = 0; i < n; i++) { const A = t0 + i / n * PI * 2, C = t0 + (i + 1) / n * PI * 2, pt = (o, R, t) => [o.x + (u.x * Math.cos(t) + v.x * Math.sin(t)) * R, o.y + (u.y * Math.cos(t) + v.y * Math.sin(t)) * R, o.z + (u.z * Math.cos(t) + v.z * Math.sin(t)) * R], nm = (t) => [u.x * Math.cos(t) + v.x * Math.sin(t), u.y * Math.cos(t) + v.y * Math.sin(t), u.z * Math.cos(t) + v.z * Math.sin(t)], nA = nm(A), nC = nm(C); quad(G0, [pt(a, r, A), pt(a, r, C), pt(b, r2, C), pt(b, r2, A)], [nA, nC, nC, nA], [[0, 0], [1, 0], [1, 1], [0, 1]], c || bone); } };
    const sh = [0, 0.56, lean], hd = [0.02, 0.76, lean + 0.07 + (k === 1 ? 0.05 : 0)], g1 = lod ? 1.18 : 1;
    if (k === 2) { const red = [0.25, 0.05, 0.045]; T([0, 0, 0], [0, 0.34, 0.04], 0.3, 0.24, red); T([0, 0.34, 0.04], [0, 0.58, lean], 0.24, 0.17, mul(red, 1.15)); T([0, 0.58, lean], [0, 0.92, lean + 0.06], 0.15, 0.05, mul(red, 1.3)); if (lod < 2) T([0, 0.05, 0.1], [0, -0.02, 0.5], 0.26, 0.2, mul(red, 0.9)); T([0, lod < 2 ? 0 : 0.14, 0.48], [0, -0.5, 0.52], 0.2, 0.22, mul(red, 0.7)); if (lod < 2) T([0, 0.7, lean + 0.08], [0, 0.78, lean + 0.17], 0.07, 0.05); }
    else {
      const el = (s) => (k === 1 ? [s * 0.2, 0.2, 0.36] : [s * 0.24, 0.3, 0.1]), hn = (s) => (k === 1 ? [s * 0.06, 0.52, lean + 0.16] : [s * 0.13, 0.1, 0.4]);
      T([0, 0.3, lean * 0.5], [0, 0.56, lean], 0.11 * g1, 0.16 * g1, mul(bone, 0.9)); { const nh = lod === 2 ? 4 : lod ? 5 : 7, sk = mul(bone, 1.1); T([hd[0], hd[1] - 0.04, hd[2] - 0.01], [hd[0], hd[1] + 0.05, hd[2]], 0.068, 0.092, sk, nh); T([hd[0], hd[1] + 0.05, hd[2]], [hd[0], hd[1] + 0.125, hd[2] - 0.015], 0.092, lod === 2 ? 0.03 : 0.056, sk, nh); if (lod < 2) { T([hd[0], hd[1] + 0.125, hd[2] - 0.015], [hd[0], hd[1] + 0.145, hd[2] - 0.02], 0.056, 0.004, sk, nh); T([hd[0], hd[1] - 0.1, hd[2] + 0.03], [hd[0], hd[1] - 0.02, hd[2] + 0.03], 0.04, 0.056, mul(bone, 0.95), 4); } if (lod === 1) for (const s of [-1, 1]) T([hd[0] + s * 0.034, hd[1] + 0.03, hd[2] + 0.06], [hd[0] + s * 0.034, hd[1] + 0.032, hd[2] + 0.1], 0.028, 0.022, [0.03, 0.02, 0.015]); }
      for (const s of [-1, 1]) { T([s * 0.09, 0.05, 0.02], [s * 0.13, 0.04, 0.47], 0.05 * g1, 0.04 * g1); T([s * 0.13, 0.04, 0.47], [s * 0.12, -0.44, 0.5], 0.036 * g1, 0.028 * g1); }
      if (lod < 2) { T([0, 0.0, -0.02], [0, 0.34, lean * 0.5], 0.075, 0.05, mul(bone, 0.85)); for (const s of [-1, 1]) { T([s * 0.17, 0.54, lean], el(s), 0.034 * g1, 0.028 * g1); T(el(s), hn(s), 0.028 * g1, 0.03 * g1); } }
      else for (const s of [-1, 1]) T([s * 0.17, 0.54, lean], hn(s), 0.045, 0.035);
      if (!lod) { for (let i = 0; i < 2; i++) { const y = 0.35 + i * 0.1; T([-0.17, y, lean * y * 1.7 + 0.05], [0.17, y, lean * y * 1.7 + 0.05], 0.024, 0.024, mul(bone, 1.1)); } T([0, 0.56, lean], hd, 0.035, 0.05); T([hd[0], hd[1] - 0.09, hd[2] + 0.06], [hd[0], hd[1] + 0.02, hd[2] + 0.07], 0.045, 0.06, mul(bone, 0.95)); for (const s of [-1, 1]) T([hd[0] + s * 0.032, hd[1] + 0.02, hd[2] + 0.1], [hd[0] + s * 0.032, hd[1] + 0.022, hd[2] + 0.135], 0.022, 0.018, [0.03, 0.02, 0.015]); }
      if (k === 0 && lod < 2) T([0, 0.4, lean - 0.02], [0, 0.57, lean - 0.01], 0.17 * g1, 0.19 * g1, [0.22, 0.055, 0.045]);
    }
    const g = new THREE.BufferGeometry(), d = B.g.m, arr = (a) => new Float32Array(Array.isArray(a) ? a : a.a.subarray(0, a.length)); g.setAttribute('position', new THREE.BufferAttribute(arr(d.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(arr(d.n), 3)); g.setAttribute('color', new THREE.BufferAttribute(arr(d.c), 3)); g.setIndex(Array.from(d.i.a ? d.i.a.subarray(0, d.i.length) : d.i)); g.userData.shared = true; return g;
  });
  let crowdMat = null;
  function crowd(w, seats) {
    if (!seats.length) return; const M = crowdMat || (crowdMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 })); M.name = 'fpCrowd';
    w.fpSeats = seats.length; const bins = new Map(); for (const s of seats) { const h = hsh(s[0], s[2], 11), k = h < 0.42 ? 0 : h < 0.76 ? 1 : 2, key = (s[4] < 1 ? 0 : s[4] < 4 ? 1 : 2) + '|' + k + '|' + (s[0] < w.W / 2 ? 0 : 1) + '|' + (s[2] < w.D / 2 ? 0 : 1); let b = bins.get(key); if (!b) bins.set(key, (b = [])); b.push(s); }
    w.deferred.push((grp) => { const col = new THREE.Color(); for (const [key, L] of bins) { const q = key.split('|'), im = new THREE.InstancedMesh(sitter(+q[0], +q[1]), M, L.length); L.forEach((s, i) => { const a = hsh(s[0], s[2], 12), z = 0.94 + 0.14 * hsh(s[0], s[2], 13), b = 0.36 + 0.24 * a; im.setMatrixAt(i, M4(s[0], s[1] + 0.01, s[2], z, z, z, s[3] + (a - 0.5) * 0.7, (hsh(s[0], s[2], 14) - 0.5) * 0.12, (hsh(s[0], s[2], 15) - 0.5) * 0.24)); im.setColorAt(i, col.setRGB(b, b, b * 0.96)); }); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = false; im.receiveShadow = false; im.matrixAutoUpdate = false; grp.add(im); } });
  }

  // ================================================================ the floor: slabs, and sand on them
  // sand: [{ x, z, hx, hz, r }] rounded rectangles of it (a round pit: hx = hz = r)
  const inRound = (q, x, z) => { const ax = Math.abs(x - q.x), az = Math.abs(z - q.z); if (ax > q.hx || az > q.hz) return false; const u = ax - (q.hx - q.r), v = az - (q.hz - q.r); return u <= 0 || v <= 0 || u * u + v * v <= q.r * q.r; };
  function ground(w, x0, z0, x1, z1, sand) {
    sand = sand || []; const B = w.batch, GP = B._grp('fpPave'), isS = (x, z) => sand.some((q) => inRound(q, x, z));
    for (let z = z0; z < z1 - 1e-6; z += 2) for (let x = x0; x < x1 - 1e-6; x += 2) { const a = Math.min(x1, x + 2), b = Math.min(z1, z + 2); if (isS(x, z) && isS(a, z) && isS(x, b) && isS(a, b)) continue; quad(GP, [[x, 0, b], [a, 0, b], [a, 0, z], [x, 0, z]], [0, 1, 0], [[x / 4, -b / 4], [a / 4, -b / 4], [a / 4, -z / 4], [x / 4, -z / 4]], ONE); }
    const s = 2; raster(w, x0, z0, x1, z1, s, (x, z) => isS(x, z), -0.6, 0, { surf: 'dirt', mk: 'fpSand' }); raster(w, x0, z0, x1, z1, s, (x, z) => x < x1 + 1 && z < z1 + 1 && !isS(x, z), -0.6, 0, { surf: 'stone', mk: 'fpPave' });
    const c2 = w.addCollider(x0, -14, z0, x1, -0.6, z1, { surf: 'stone' }); c2.vis = true;
    for (const q of sand) sandShape(w, q);
    if (w._fmask) for (let z = Math.max(0, Math.floor(z0)); z < Math.min(w.D, z1); z++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(w.W, x1); x++) w._fmask[z * w.W + x] = 1;
  }
  const lineOf = (q, st, g) => round(q.x - q.hx - (g || 0), q.z - q.hz - (g || 0), q.x + q.hx + (g || 0), q.z + q.hz + (g || 0), q.r + (g || 0), st);
  function sandShape(w, q) {
    const G0 = w.batch._grp('fpSand'), m = Math.max(2, Math.round(Math.min(q.hx, q.hz) / 2.2)), y = 0.006, P0 = (p, k) => [q.x + (p[0] - q.x) * k, y, q.z + (p[1] - q.z) * k], uv = (v) => [v[0] / 4, -v[2] / 4], R = lineOf(q, 2.4);
    for (const [a, b] of R) for (let i = 0; i < m; i++) { const k0 = 1 - i / m, k1 = Math.max(0.0001, 1 - (i + 1) / m), V4 = [P0(a, k0), P0(b, k0), P0(b, k1), P0(a, k1)]; quad(G0, V4, [0, 1, 0], V4.map(uv), ONE); }
    // (a kerb of worn stone round it, no higher than a finger)
    if (q.kerb !== false) for (const [a, b, n, o] of R) { const A = off(a, n, 0.5), C = off(b, o, 0.5), L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = 0.9 + 0.25 * hsh(a[0], a[1], 51), G1 = w.batch._grp('fpStone'); quad(G1, [[a[0], 0.022, a[1]], [b[0], 0.022, b[1]], [C[0], 0.022, C[1]], [A[0], 0.022, A[1]]], [0, 1, 0], [[0, 0.02], [L / 2.4, 0.02], [L / 2.4, 0.22], [0, 0.22]], mul(ONE, k)); quad(G1, [[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 0.022, b[1]], [a[0], 0.022, a[1]]], [-n[0], 0, -n[1]], [[0, 0], [1, 0], [1, 0.02], [0, 0.02]], mul(ONE, k * 0.6)); }
  }
  // ---- rails, decks, piers
  // a rail of stone from p to q at y: a plinth, squat balusters, a coping; 'boxes' (a straight one) or left to the caller
  function rail(w, p, q, y, o) {
    const B = w.batch, f = chord(p, q, off(p, [-(q[1] - p[1]), q[0] - p[0]], 1)), L = f.L; if (L < 0.12) return; o = o || {}; const wood = o.wood, mk = wood ? 'fpPlank' : 'fpStone';
    if (wood) { bx(B, f, mk, 0, y + 0.88, -0.06, L, y + 1.0, 0.06, mul(ONE, 1.1), ''); bx(B, f, mk, 0, y + 0.42, -0.03, L, y + 0.54, 0.03, ONE, ''); const n = Math.max(1, Math.round(L / 1.9)); for (let i = 0; i <= n; i++) { const u = Math.min(L - 0.07, Math.max(0.07, L * i / n)); bx(B, f, mk, u - 0.07, y - 0.25, -0.07, u + 0.07, y + 1.06, 0.07, mul(ONE, 0.9), ''); } }
    else { bx(B, f, mk, 0, y, -0.14, L, y + 0.16, 0.14, mul(ONE, 0.9), ''); bx(B, f, mk, 0, y + 0.84, -0.17, L, y + 1.0, 0.17, mul(ONE, 1.08), ''); const n = Math.max(1, Math.round(L / 0.46)), g = tg('balu', () => new THREE.LatheGeometry([[0.09, 0], [0.055, 0.1], [0.105, 0.33], [0.055, 0.54], [0.09, 0.68]].map(([r, h]) => new THREE.Vector2(r, h)), 6)); for (let i = 0; i < n; i++) { const c = f.P((i + 0.5) * L / n, y + 0.16, 0); B.geo(mk, g, M4(c[0], c[1], c[2], 1, 1, 1), { tint: mul(ONE, 0.95) }); } }
    if (o.box !== false) { const a = wood ? 0.07 : 0.16, ex = Math.abs(p[0] - q[0]) < 1e-6 ? a : 0, ez = ex ? 0 : a, c = w.addCollider(Math.min(p[0], q[0]) - ex, y, Math.min(p[1], q[1]) - ez, Math.max(p[0], q[0]) + ex, y + 1.0, Math.max(p[1], q[1]) + ez, { surf: wood ? 'wood' : 'stone', tag: 'grate' }); c.vis = true; c.noFire = true; w.openWork(c, (wood ? [[0.42, 0.54], [0.88, 1.0]] : [[0, 0.16], [0.84, 1.0]]).map((h) => [c.x0, y + h[0], c.z0, c.x1, y + h[1], c.z1])); }
  }
  // a straight floor up at y; under it beams of timber (a stage) or a flat vault of stone
  function deck(w, x0, z0, x1, z1, y, wood, tag) {
    const B = w.batch, mk = wood ? 'fpPlank' : 'fpPave', s = UVM[mk], c = w.addCollider(x0, y - SLAB, z0, x1, y, z1, { surf: wood ? 'wood' : 'stone', tag }); c.vis = true; c.noFire = true; c.mk = mk;
    const nx = Math.max(1, Math.ceil((x1 - x0) / 2.5)), nz = Math.max(1, Math.ceil((z1 - z0) / 2.5)), X = (i) => x0 + (x1 - x0) * i / nx, Z = (j) => z0 + (z1 - z0) * j / nz;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) for (const [yy, n, k] of [[y, 1, 1], [y - SLAB, -1, 0.6]]) { const V4 = [[X(i), yy, Z(j)], [X(i + 1), yy, Z(j)], [X(i + 1), yy, Z(j + 1)], [X(i), yy, Z(j + 1)]]; quad(B._grp(n > 0 ? mk : wood ? 'fpPlank' : 'fpBrick'), V4, [0, n, 0], V4.map((v) => [v[0] / s, -v[2] / s]), mul(ONE, k)); }
    const E = wood ? 'fpPlank' : 'fpStone'; for (const f of [[face('x', z0, -1, x0), x1 - x0], [face('x', z1, 1, x0), x1 - x0], [face('z', x0, -1, z0), z1 - z0], [face('z', x1, 1, z0), z1 - z0]]) { flat(B, f[0], E, 0, y - SLAB, f[1], y, 0, mul(ONE, 0.85)); bx(B, f[0], E, 0, y - 0.14, 0, f[1], y, 0.07, mul(ONE, 1.05)); }
    if (wood) for (let x = x0 + 1.3; x < x1; x += 2.6) bx(B, face('z', x, 1, z0), 'fpPlank', 0, y - SLAB - 0.26, -0.11, z1 - z0, y - SLAB, 0.11, mul(ONE, 0.62), '');
  }
  function pier(w, x, z, y, r) {
    const B = w.batch; r = r || 0.45; for (const f of [face('x', z + r, 1, x - r), face('x', z - r, -1, x - r), face('z', x + r, 1, z - r), face('z', x - r, -1, z - r)]) { flat(B, f, 'fpStone', 0, 0, r * 2, y, 0, mul(ONE, 0.94)); bx(B, f, 'fpStone', -0.1, 0, 0, r * 2 + 0.1, 0.4, 0.1, mul(ONE, 0.85)); bx(B, f, 'fpStone', -0.1, y - 0.3, 0, r * 2 + 0.1, y - 0.06, 0.1, mul(ONE, 1.04)); }
    stop(w, x - r, 0, z - r, x + r, y, z + r);
  }
  const post = (w, x, z, y0, y1, r) => { r = r || 0.16; const B = w.batch; for (const f of [face('x', z + r, 1, x - r), face('x', z - r, -1, x - r), face('z', x + r, 1, z - r), face('z', x - r, -1, z - r)]) flat(B, f, 'fpPlank', 0, y0, r * 2, y1, 0, mul(ONE, 0.8)); const c = stop(w, x - r, y0, z - r, x + r, y1, z + r, 'wood', 'fpPlank'); return c; };
  // a cheek of stone beside a flight of steps, as the steps go (x or z along): a box a step
  function cheeks(w, side, e, c, wd, h, wood) {
    const n = Math.round(h / 0.25), al = side === 'N' || side === 'S', sg = side === 'S' || side === 'E' ? 1 : -1;
    for (const k of [-1, 1]) for (let i = 0; i < n; i += 2) {
      const u0 = e + sg * i * 0.5, u1 = e + sg * Math.min(n, i + 2) * 0.5, y = h - i * 0.25, v = c + k * (wd / 2 + 0.13), a = Math.min(u0, u1), b = Math.max(u0, u1); const q = al ? [v - 0.13, a, v + 0.13, b] : [a, v - 0.13, b, v + 0.13];
      w.batch.flat(wood ? 'fpPlank' : 'fpStone', q[0], 0, q[1], q[2], y + 0.42, q[3], { uv: 2.4, grad: false }); w.batch.flat(wood ? 'fpPlank' : 'fpStone', q[0] - 0.04, y + 0.42, q[1], q[2] + 0.04, y + 0.5, q[3], { uv: 2.4, grad: false, tint: [1.1, 1.1, 1.1] }); stop(w, q[0], 0, q[1], q[2], y + 0.5, q[3], wood ? 'wood' : 'stone').tag = undefined;
    }
  }
  // steps down from a floor at h, and what goes with them; occ: kept clear
  function steps(w, occ, side, e, c, wd, h, wood) {
    H.stairs(w, side, e, c, wd, 0, h, wood ? 'wood' : 'trim'); cheeks(w, side, e, c, wd, h, wood); const L = LG.stairsLen(h), sg = side === 'S' || side === 'E' ? 1 : -1, a = Math.min(e, e + sg * (L + 1.6)), b = Math.max(e, e + sg * (L + 1.6)), hw = wd / 2 + 0.6; if (occ) { if (side === 'N' || side === 'S') occ.mark(c - hw, a, c + hw, b, 2); else occ.mark(a, c - hw, b, c + hw, 2); }
  }

  // ---- what stands about in a fighting school: posts hacked by wooden swords, blocks of a fallen column, racks, cages, heaps of shields
  function palus(w, x, z) { const B = w.batch; B.geo('fpPlank', cyl(9), M4(x, 1.05, z, 0.17, 2.1, 0.17), { tint: [0.9, 0.85, 0.8] }); for (const y of [0.5, 1.35]) B.geo('fpCloth', cyl(9), M4(x, y, z, 0.19, 0.16, 0.19), { tint: [0.7, 0.6, 0.5] }); B.geo('fpPlank', ubox(), M4(x, 1.55, z, 0.9, 0.09, 0.09, hsh(x, z, 61) * 6), { tint: [0.8, 0.75, 0.7] }); B.geo('fpSand', ball(), M4(x, 0, z, 0.45, 0.16, 0.45), { tint: [0.95, 0.95, 0.95] }); stop(w, x - 0.17, 0, z - 0.17, x + 0.17, 2.1, z + 0.17, 'wood', 'fpPlank'); }
  // a drum of a column lying on the sand, along x or z; over waist height: cover
  function drum(w, x, z, al, L, r) {
    const B = w.batch, g = tg('flute', () => { const q = new THREE.CylinderGeometry(1, 1, 1, 40, 1), a = q.attributes.position; for (let i = 0; i < a.count; i++) { const t = Math.atan2(a.getZ(i), a.getX(i)), d = Math.hypot(a.getX(i), a.getZ(i)); if (d > 0.5) { const k = 1 - 0.05 * (0.5 - 0.5 * Math.cos(t * 20)); a.setX(i, a.getX(i) * k); a.setZ(i, a.getZ(i) * k); } } q.computeVertexNormals(); return q; });
    const k = hsh(x, z, 62); B.geo('fpStone', g, al ? M4(x, r * 0.94, z, r, L, r, 0, 0, PI / 2) : M4(x, r * 0.94, z, r, L, r, 0, PI / 2, 0), { tint: mul(ONE, 0.9 + 0.2 * k) }); B.geo('fpSand', ball(), al ? M4(x, 0, z, L * 0.56, 0.2, r * 1.25) : M4(x, 0, z, r * 1.25, 0.2, L * 0.56), { tint: [0.97, 0.97, 0.97] });
    const hx = al ? L / 2 : r, hz = al ? r : L / 2, e = r * 0.28; stop(w, x - hx + (al ? 0 : e), 0, z - hz + (al ? e : 0), x + hx - (al ? 0 : e), r * 1.9, z + hz - (al ? e : 0)); stop(w, x - hx, r * 0.35, z - hz, x + hx, r * 1.55, z + hz);
  }
  function stump(w, x, z, h) { const B = w.batch; B.geo('fpStone', ubox(), M4(x, 0.2, z, 1.5, 0.4, 1.5), {}); B.geo('fpStone', cyl(16), M4(x, 0.5, z, 0.68, 0.2, 0.68), { tint: [1.05, 1.05, 1.05] }); drumUp(B, x, 0.6, z, 0.56, h - 0.6); stop(w, x - 0.75, 0, z - 0.75, x + 0.75, 0.4, z + 0.75); w.roundCollider(x, z, 0.56, 0.4, h, { surf: 'stone' }).forEach((c) => { c.vis = true; c.noFire = true; }); }
  const drumUp = (B, x, y, z, r, h) => { const n = 20, G0 = B._grp('fpStone'); for (let i = 0; i < n; i++) { const a = i / n * PI * 2, b = (i + 1) / n * PI * 2, m = (a + b) / 2, r1 = r * 0.93, pt = (t, q, yy) => [x + Math.cos(t) * q, yy, z + Math.sin(t) * q], top = (t) => y + h * (0.86 + 0.14 * Math.sin(t * 2 + x)); for (const [p, q, rp, rq] of [[a, m, r, r1], [m, b, r1, r]]) { const N = (p + q) / 2 + (rp > rq ? 0.35 : -0.35); quad(G0, [pt(p, rp, y), pt(q, rq, y), pt(q, rq, top(q)), pt(p, rp, top(p))], [Math.cos(N), 0, Math.sin(N)], [[p * r / 2.4, y / 2.4], [q * r / 2.4, y / 2.4], [q * r / 2.4, (y + h) / 2.4], [p * r / 2.4, (y + h) / 2.4]], ONE); quad(G0, [pt(p, rp, top(p)), pt(q, rq, top(q)), [x, y + h * 0.88, z], [x, y + h * 0.88, z]], [0, 1, 0], [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], mul(ONE, 1.05)); } } };
  // shields and helmets thrown in a heap
  function arms(w, x, z) { const B = w.batch; B.geo('fpSand', ball(), M4(x, 0, z, 1.0, 0.3, 0.9), { tint: [0.9, 0.88, 0.85] }); const sh = tg('shield', () => new THREE.SphereGeometry(1, 18, 5, 0, PI * 2, 0, 0.62)); for (let i = 0; i < 7; i++) { const a = hsh(x, z + i, 63) * 6.28, d = 0.25 + 0.55 * hsh(x + i, z, 64), r = 0.42 + 0.14 * hsh(x, i, 65); B.geo(i % 3 ? 'fpGold' : 'fpIron', sh, M4(x + Math.cos(a) * d, 0.02 + 0.06 * i - 0.05, z + Math.sin(a) * d, r / 0.58, r * 0.5, r / 0.58, a, (hsh(i, x, 66) - 0.5) * 0.9, (hsh(i, z, 67) - 0.5) * 0.9), { tint: mul(ONE, 0.5 + 0.4 * hsh(i, x, 68)) }); } for (let i = 0; i < 3; i++) { const a = hsh(x, i, 69) * 6.28; tube(B, 'fpPlank', [x + Math.cos(a) * 0.9, 0.08, z + Math.sin(a) * 0.9], [x - Math.cos(a) * 0.7, 0.55, z - Math.sin(a) * 0.7], 0.025, [0.9, 0.8, 0.7], cyl(6)); }
    raster(w, x - 1.25, z - 1.25, x + 1.25, z + 1.25, 0.25, (a, b) => Math.hypot(a - x, b - z) < 1.1, 0, 0.3, { surf: 'metal', mk: 'fpIron' }); raster(w, x - 1, z - 1, x + 1, z + 1, 0.25, (a, b) => Math.hypot(a - x, b - z) < 0.85, 0.3, 0.5, { surf: 'metal', mk: 'fpIron' }); }

  // ================================================================ the walk of the cells under a round gallery (the first place)
  // from angle a0 to a1 about (X, Z), from r0 (toward the sand) to r1: piers and arches toward the sand, a deck over, cells along the back with ways through between them
  function crescent(w, occ, X, Z, r0, r1, a0, a1, key, landings) {
    const B = w.batch, n = Math.round((a1 - a0) * r1 / 6.2), da = (a1 - a0) / n, at = (r, a) => [X + Math.cos(a) * r, Z + Math.sin(a) * r], o0 = [X, Z], rb = r1 - 3.1, ws = 0.75, way = (i) => (i + key) % 3 === 1, ang = (x, z) => { let a = Math.atan2(z - Z, x - X); while (a < a0 - 1) a += PI * 2; while (a > a0 + PI * 2 - 1) a -= PI * 2; return a; }, rad = (x, z) => Math.hypot(x - X, z - Z), IN = (x, z, p, q) => { const a = ang(x, z), r = rad(x, z); return a >= a0 && a <= a1 && r >= p && r <= q; };
    const s = 0.5, bd = [X - r1 - 1, Z - r1 - 1, X + r1 + 1, Z + r1 + 1].map((v) => Math.floor(v)), R = (fn, y0, y1, oo) => raster(w, bd[0], bd[1], bd[2], bd[3], s, fn, y0, y1, oo);
    // (what stops you: the deck; the piers toward the sand and the bars between some; the cells' block)
    R((x, z) => IN(x, z, r0 - 0.24, r1 + 0.1), UP - SLAB, UP, { mk: 'fpPave' });
    const bay = (a) => Math.min(n - 1, Math.floor((a - a0) / da)), inBay = (x, z) => { const a = ang(x, z), i = bay(a); return [i, (a - a0 - (i + 0.5) * da) * r0]; }, hw = Math.min(1.75, da * r0 / 2 - 0.45);
    const shut = (i) => (i + key) % 4 === 3;
    R((x, z) => { if (!IN(x, z, r0, r0 + ws)) return false; const [, u] = inBay(x, z); return Math.abs(u) > hw - 0.1; }, 0, UP - SLAB);
    R((x, z) => { if (!IN(x, z, r0 + 0.05, r0 + 0.6)) return false; const [i, u] = inBay(x, z); return shut(i) && Math.abs(u) <= hw; }, 0, 3.4, { tag: 'grate', surf: 'metal', bars: [] });
    R((x, z) => { if (!IN(x, z, rb, r1)) return false; return !way(bay(ang(x, z))); }, 0, UP - SLAB);
    R((x, z) => IN(x, z, r0 - 0.24, r0 + 0.5), UP, UP + 1.0, { tag: 'grate', nav: false, bars: [[UP, UP + 0.16], [UP + 0.84, UP + 1.0]] });
    R((x, z) => IN(x, z, r1 - 0.5, r1) && !(landings || []).some((l) => x > l[0] && x < l[2] && z > l[1] && z < l[3]), UP, UP + 1.0, { tag: 'grate', nav: false, bars: [[UP, UP + 0.16], [UP + 0.84, UP + 1.0]] });
    // ---- drawn
    const Q = (mk, V4, nn, k, su) => quad(B._grp(mk), V4, nn, V4.map((v) => [v[0] / su, -v[2] / su]), mul(ONE, k));
    for (let i = 0; i < n; i++) {
      const A = a0 + i * da, C = A + da, mA = A + da / 2, m = 3;
      for (let j = 0; j < m; j++) { const u = A + da * j / m, v = A + da * (j + 1) / m; for (let q = 0; q < 3; q++) { const ra = r0 + (r1 - r0) * q / 3, rc = r0 + (r1 - r0) * (q + 1) / 3, P4 = [at(ra, u), at(ra, v), at(rc, v), at(rc, u)]; Q('fpPave', P4.map((p) => [p[0], UP, p[1]]), [0, 1, 0], 1, 4); Q('fpBrick', P4.map((p) => [p[0], UP - SLAB, p[1]]), [0, -1, 0], 0.55, 1.6); } }
      // (toward the sand: the arch, its barred ones, a hanging over some piers; the cornice and the balustrade)
      const f = chord(at(r0, A), at(r0, C), o0), L = f.L, uc = L / 2, ys = 2.15, rs = Math.min(hw, UP - SLAB - ys - 0.25); archPanel(B, f, 'fpBrick', 0, L, 0, UP - SLAB, uc, hw, ys, rs); archRing(B, f, uc, hw, ys, rs, 0.3, 0.06, ws, 0); bx(B, f, 'fpStone', 0, UP - SLAB, -0.2, L, UP, 0.14, mul(ONE, 1.05)); bx(B, f, 'fpStone', 0, 0, 0, uc - hw - 0.3, 0.45, 0.1, mul(ONE, 0.86)); bx(B, f, 'fpStone', uc + hw + 0.3, 0, 0, L, 0.45, 0.1, mul(ONE, 0.86));
      if (shut(i)) bars(B, f, uc, hw, ys, rs, -0.3, 0.001); { const g = chord(at(r0 + ws, A), at(r0 + ws, C), at(r1, mA)); archPanel(B, g, 'fpBrick', 0, g.L, 0, UP - SLAB, g.L / 2, hw, ys, rs, mul(ONE, 0.75)); }
      if (i % 2 === 0) drape(B, f, 0.02, 1.0, UP - 0.1, 3.0, 0.16, { point: 0.4 }); else torch(w, f, 0.02, 2.7);
      for (const r of [r0 + 0.2, r1 - 0.2]) { const p = at(r, A), q = at(r, C); if (r > r0 + 1) { const mid0 = at(r, mA); if ((landings || []).some((l) => [p, q, mid0].some((v) => v[0] > l[0] - 0.3 && v[0] < l[2] + 0.3 && v[1] > l[1] - 0.3 && v[1] < l[3] + 0.3))) { // (short pieces up to where the steps come up)
            const k = 12; for (let j = 0; j < k; j++) { const a = at(r, A + da * j / k), b = at(r, A + da * (j + 1) / k); if (![a, b].some((v) => (landings || []).some((l) => v[0] > l[0] && v[0] < l[2] && v[1] > l[1] && v[1] < l[3]))) rail(w, a, b, UP, { box: false }); } continue; } } rail(w, p, q, UP, { box: false }); }
      // (the back: a block with cells to both sides, or a way through)
      const inner = chord(at(rb, A), at(rb, C), o0), outer = chord(at(r1, A), at(r1, C), at(r1 + 5, mA)); bx(B, outer, 'fpStone', 0, UP - SLAB, -0.2, outer.L, UP, 0.14, mul(ONE, 1.05));
      if (!way(i)) {
        for (const [g, h2] of [[inner, UP - SLAB], [outer, UP - SLAB]]) { const H2 = Math.min(1.2, g.L / 2 - 0.8); archPanel(B, g, 'fpBrick', 0, g.L, 0, h2, g.L / 2, H2, 1.7, 0.95, mul(ONE, g === inner ? 0.9 : 1)); cell(w, B, g, g.L / 2, H2, 1.7, 0.95, 1.4, { y0: 0.001 }); for (const [p, q] of [[0, g.L / 2 - H2 - 0.3], [g.L / 2 + H2 + 0.3, g.L]]) bx(B, g, 'fpStone', p, 0, 0, q, 0.4, 0.1, mul(ONE, 0.86)); }
        for (const [a, sg] of [[A, -1], [C, 1]]) { const j = i + (sg < 0 ? -1 : 1); if (j >= 0 && j < n && !way(j)) continue; const p = at(rb, a), q = at(r1, a), g = chord(p, q, at((rb + r1) / 2, a + sg * 0.2)); flat(B, g, 'fpBrick', 0, 0, g.L, UP - SLAB, 0, mul(ONE, 0.85)); }
        const t = at(r1 + 0.02, A + 0.001); void t; if (i % 2) torch(w, outer, 0.2, 2.7);
      }
      if (i % 2 === 0) { const l = at((r0 + rb) / 2 + 0.3, mA); w.addLight(l[0], UP - 0.9, l[1], { flame: 0, emit: false, intensity: 5, range: 9, prio: 0.7, steady: true }); told(w, l[0], UP - 1.2, l[1], 0.8, 7); lamp(w, l[0], UP - SLAB, l[1]); }
    }
    // (both ends: the thickness of it, drawn as an arch over the walk)
    for (const [a, sg] of [[a0, -1], [a1, 1]]) { const p = at(r0, a), q = at(r1, a), f = chord(p, q, at((r0 + r1) / 2, a + sg * 0.2)), uc = (ws + rb - r0) / 2, h2 = (rb - r0 - ws) / 2 - 0.25; archPanel(B, f, 'fpBrick', 0, f.L, 0, UP - SLAB, uc, h2, 2.3, 1.1); archRing(B, f, uc, h2, 2.3, 1.1, 0.3, 0.05, 0.5, 0); bx(B, f, 'fpStone', 0, UP - SLAB, -0.2, f.L, UP, 0.14, mul(ONE, 1.05)); const e = a + (sg < 0 ? 0.2 : -0.2) / r0; rail(w, at(r0 + 0.2, e), at(r1 - 0.2, e), UP, { box: false }); drape(B, f, f.L - 1.5, 1.6, UP - 0.1, 3.1, 0.16, { point: 0.3 }); }
    const ends = 0.5; R((x, z) => { if (!IN(x, z, r0, r1)) return false; const a = ang(x, z), r = rad(x, z); return Math.min(a - a0, a1 - a) * r < ends; }, UP, UP + 1.0, { tag: 'grate', nav: false, bars: [[UP, UP + 0.16], [UP + 0.84, UP + 1.0]] });
    for (const a of [a0, a1]) { const sg = a === a0 ? 1 : -1; R((x, z) => { if (!IN(x, z, r0, r1)) return false; const r = rad(x, z), u = r - r0 - (ws + rb - r0) / 2; return (ang(x, z) - a) * sg * r < 0.5 && Math.abs(u) > (rb - r0 - ws) / 2 - 0.3; }, 0, UP - SLAB); }
    for (let z = Math.floor(Z - r1); z < Z + r1 + 1; z++) for (let x = Math.floor(X - r1); x < X + r1 + 1; x++) if (IN(x + 0.5, z + 0.5, r0 - 0.9, r1 + 0.9)) occ.mark(x, z, x + 1, z + 1, 2);
    for (let i = 0; i < n; i += 3) { const p = at((r0 + r1) / 2, a0 + (i + 0.5) * da); if ((landings || []).some((l) => Math.hypot(p[0] - (l[0] + l[2]) / 2, p[1] - (l[1] + l[3]) / 2) < 5)) continue; w.platTops.push({ x0: p[0] - 1.5, z0: p[1] - 1.5, x1: p[0] + 1.5, z1: p[1] + 1.5, y: UP, cx: p[0], cz: p[1] }); }
  }
  // an oil lamp on a short chain
  function lamp(w, x, y, z) { const B = w.batch; tube(B, 'fpIron', [x, y - 0.55, z], [x, y, z], 0.012, IR); B.geo('fpGold', tg('dish', () => new THREE.SphereGeometry(1, 12, 5, 0, PI * 2, PI / 2, PI / 2)), M4(x, y - 0.55, z, 0.17, 0.11, 0.17), {}); B.geo('glow', bead(), M4(x, y - 0.5, z, 0.05, 0.09, 0.05), { tint: [1.8, 0.95, 0.35] }); }

  // ---- a block of cells, its roof walked on: (x0, z0)-(x1, z1), a passage down its length, a way in at both ends and through its middle
  function cellBlock(w, occ, x0, z0, x1, z1, key) {
    const B = w.batch, zc = (z0 + z1) / 2, pw = 1.6, hT = UP - SLAB, xm = (x0 + x1) / 2, mw = 1.7, rows = [[z0, zc - pw], [zc + pw, z1]]; deck(w, x0, z0, x1, z1, UP, false);
    for (const [za, zb] of rows) for (const [xa, xb] of [[x0, xm - mw], [xm + mw, x1]]) {
      stop(w, xa, 0, za, xb, hT, zb); for (const [f, L] of [[face('x', za, -1, xa), xb - xa], [face('x', zb, 1, xa), xb - xa]]) { const n = Math.max(1, Math.round(L / 3.9)), st = L / n; for (let i = 0; i < n; i++) { const u = i * st, uc = u + st / 2, hw = Math.min(1.15, st / 2 - 0.55), ff = f; archPanel(B, ff, 'fpBrick', u, u + st, 0, hT, uc, hw, 1.7, 0.95, mul(ONE, 0.95)); cell(w, B, { P: f.P, n: f.n, t: f.t, key: f.key + i * 2.3 }, uc, hw, 1.7, 0.95, 1.15, { y0: 0.001 }); for (const [p, q] of [[u, uc - hw - 0.3], [uc + hw + 0.3, u + st]]) bx(B, f, 'fpStone', p, 0, 0, q, 0.4, 0.1, mul(ONE, 0.86)); if (i % 2 === (key & 1) && i) torch(w, f, u, 2.7); } }
      for (const [x, n] of [[xa, -1], [xb, 1]]) { const f = face('z', x, n, za); flat(B, f, 'fpBrick', 0, 0, zb - za, hT, 0, mul(ONE, 0.9)); bx(B, f, 'fpStone', 0, 0, 0, zb - za, 0.4, 0.1, mul(ONE, 0.86)); if (x === x0 || x === x1) drape(B, f, (zb - za) / 2, 1.2, hT - 0.1, 2.7, 0.06, { point: 0.4 }); }
    }
    for (const x of [(x0 + xm) / 2, (x1 + xm) / 2]) { lamp(w, x, hT, zc); w.addLight(x, hT - 0.8, zc, { flame: 0, emit: false, intensity: 6, range: 10, prio: 0.7, steady: true }); told(w, x, hT - 0.9, zc, 1.1, 8); }
    occ.mark(x0 - 1, z0 - 1, x1 + 1, z1 + 1, 2); w.platTops.push({ x0: x0 + 0.5, z0: z0 + 0.5, x1: xm - 1, z1: z1 - 0.5, y: UP, cx: (x0 + xm) / 2, cz: zc }, { x0: xm + 1, z0: z0 + 0.5, x1: x1 - 0.5, z1: z1 - 0.5, y: UP, cx: (x1 + xm) / 2, cz: zc });
  }
  // the rails round a straight deck, gaps left: gaps [side, from, to]
  function rails(w, x0, z0, x1, z1, y, gaps, wood) {
    const e = wood ? 0.08 : 0.18; for (const [s, a, b, fn] of [['N', x0, x1, (p, q) => [[p, z0 + e], [q, z0 + e]]], ['S', x0, x1, (p, q) => [[p, z1 - e], [q, z1 - e]]], ['W', z0, z1, (p, q) => [[x0 + e, p], [x0 + e, q]]], ['E', z0, z1, (p, q) => [[x1 - e, p], [x1 - e, q]]]]) { let u = a; for (const [, p, q] of (gaps || []).filter((g) => g[0] === s).sort((g, h) => g[1] - h[1])) { if (p > u) rail(w, ...fn(u, p), y, { wood }); u = q; } if (b > u) rail(w, ...fn(u, b), y, { wood }); }
  }

  // ================================================================ the area
  const box = (w, occ, x, z, f) => { f(w, x, z); occ.mark(x - 1.6, z - 1.6, x + 1.6, z + 1.6, 2); };
  function genPit(area, seed, extraChests, gateN, kind) {
    const rng = new G.RNG(seed), D = 100 + rng.int(0, 2) * 2, layout = F.pickLayout(rng, 'fightpit', FP.LAYOUTS), cx = W / 2, cz = D / 2 + 1, w = new G.World(W, D, 'fightpit'); mats(w);
    w._fmask = new Uint8Array(W * D); w._floorDone = {}; w.platTops = []; w.movers = []; w.navLayers = 2; w._dressed = true; w.layout = layout;
    const occ = H.Occ(W, D), gxs = LG.gateXs(W, gateN || 1), flip = rng.chance(0.5); FB.reserve(occ, W, D, gateN);
    const T = [...gxs.map((x) => ['N', x, 4.4]), ['S', cx, 6.5]];
    const sand = layout === 'pit' ? [{ x: cx, z: cz, hx: 22, hz: 22, r: 22 }] : layout === 'twin' ? [{ x: 23, z: cz, hx: 15, hz: 15, r: 15 }, { x: W - 23, z: cz, hx: 15, hz: 15, r: 15 }] : [{ x: cx, z: cz, hx: 30, hz: 29, r: 10 }];
    ground(w, 0, 0, W, D, sand);
    H.perimeter(w, rng, W, D, { gates: gateN, h: GH, top: GH + 2, walls: false, beams: 0, stub: 1.9 });
    bowl(w, W, D, { r: CR, cz, towers: T }); for (const e of w.exits || []) grille(w, e);
    w.fp = { layout, paths: [] };
    const R22 = 22, R30 = 30.5;
    if (layout === 'pit') {
      // ---- the round pit in its ring: two crescents of cells with the gallery over them, open to the north and the south
      const g = Math.asin(7 / R22), yS = 4.5 / 0.25 * 0.5, st = []; void yS;
      const pick = flip ? [[1, -1], [-1, 1]] : [[1, 1], [-1, -1]];
      for (const s of [-1, 1]) { const x = cx + s * (R30 - 0.4); st.push([s > 0 ? 'E' : 'W', x, cz, 3]); }
      for (const [sx, sz] of pick) { const x = cx + sx * 16, z = cz + sz * (Math.sqrt(R30 * R30 - 17.5 * 17.5) - 0.3); st.push([sz > 0 ? 'S' : 'N', z, x, 3]); }
      const land = st.map(([s, e, c, wd]) => (s === 'E' || s === 'W' ? [Math.min(e - 1.6, e + 0.8), c - wd / 2, Math.max(e - 0.2, e + 1.6), c + wd / 2] : [c - wd / 2, e - 2.2, c + wd / 2, e + 2.2]));
      crescent(w, occ, cx, cz, R22, R30, -PI / 2 + g, PI / 2 - g, 0, land.filter((l) => l[0] > cx)); crescent(w, occ, cx, cz, R22, R30, PI / 2 + g, PI * 1.5 - g, 1, land.filter((l) => l[2] < cx));
      for (const [s, e, c, wd] of st) steps(w, occ, s, e, c, wd, UP);
      groove(w, occ, { x: cx, z: cz, hx: 13.5, hz: 13.5, r: 13.5 }, flip ? 1 : -1);
      for (const [x, z, al] of [[cx - 5.5, cz - 3, 1], [cx + 5.2, cz + 3.4, 0], [cx - 1.5, cz + 7, 1]]) { drum(w, x, z, !!al, 3.2, 0.62); occ.mark(x - 2.3, z - 2.3, x + 2.3, z + 2.3, 2); }
      box(w, occ, cx + 2, cz - 6.5, (w, x, z) => stump(w, x, z, 3.2)); for (const a of [0.62, 2.45, 3.9, 5.6]) box(w, occ, cx + Math.cos(a) * 18, cz + Math.sin(a) * 18, palus);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = cx + sx * 36.5, z = cz + sz * 27; drum(w, x, z, sx === sz, 3.4, 0.64); occ.mark(x - 2.4, z - 2.4, x + 2.4, z + 2.4, 2); box(w, occ, cx + sx * 37, cz + sz * 15, (w, x, z) => stump(w, x, z, 2.4 + hsh(x, z, 70) * 2)); }
    } else if (layout === 'twin') {
      // ---- two small pits, the box of honour between them, a block of cells at two corners
      for (const [x, d] of [[23, 1], [W - 23, -1]]) {
        groove(w, occ, { x, z: cz, hx: 9.5, hz: 9.5, r: 9.5 }, flip ? d : -d); curb(w, occ, x, cz, 15.6); drum(w, x - 1.5, cz - 1.5, flip, 3.0, 0.62); occ.mark(x - 4, cz - 4, x + 1, cz + 1, 2); box(w, occ, x + 3, cz + 3.2, (w, a, b) => stump(w, a, b, 2.8)); box(w, occ, x - 3.6, cz + 3.6, palus);
      }
      const x0 = cx - 5, x1 = cx + 5, z0 = cz - 12, z1 = cz + 12; deck(w, x0, z0, x1, z1, UP, false); steps(w, occ, 'N', z0, cx, 3.4, UP); steps(w, occ, 'S', z1, cx, 3.4, UP); rails(w, x0, z0, x1, z1, UP, [['N', cx - 1.7, cx + 1.7], ['S', cx - 1.7, cx + 1.7]]);
      for (const x of [x0 + 0.5, x1 - 0.5]) { for (let i = 0; i <= 4; i++) pier(w, x, z0 + 0.5 + (z1 - z0 - 1) * i / 4, UP - SLAB, 0.5); const f = face('z', x < cx ? x0 : x1, x < cx ? -1 : 1, z0); for (let i = 0; i < 4; i++) swag(w.batch, f, 0.5 + i * 5.75, 0.5 + (i + 1) * 5.75, UP - 0.16, 0.8, 0.08); }
      for (const z of [cz - 6, cz + 6]) { lamp(w, cx, UP - SLAB, z); w.addLight(cx, UP - 1.1, z, { flame: 0, emit: false, intensity: 6, range: 10, prio: 0.7, steady: true }); told(w, cx, UP - 1.2, z, 1.1, 8); }
      canopy(w, cx - 3.6, cz - 4.2, cx + 3.6, cz + 4.2, UP); throne(w, cx, UP, cz, flip ? 1 : -1); occ.mark(x0 - 1, z0, x1 + 1, z1, 2); w.platTops.push({ x0: x0 + 0.6, z0: z0 + 1.6, x1: x1 - 0.6, z1: z0 + 5, y: UP, cx: cx + 3, cz: z0 + 3 }, { x0: x0 + 0.6, z0: z1 - 5, x1: x1 - 0.6, z1: z1 - 1.6, y: UP, cx: cx - 3, cz: z1 - 3 });
      for (const [s, t] of flip ? [[1, 1], [0, 0]] : [[0, 1], [1, 0]]) { const a = s ? W - 37 : 9, b = s ? W - 9 : 37, za = t ? D - 19 : 20.5, zb = za + 8.4; cellBlock(w, occ, a, za, b, zb, s + t); const in0 = s ? a : b, out0 = s ? b : a; void out0; steps(w, occ, s ? 'W' : 'E', in0, (za + zb) / 2 + (t ? 2.6 : -2.6), 2.6, UP); rails(w, a, za, b, zb, UP, [[s ? 'W' : 'E', (za + zb) / 2 + (t ? 1.3 : -3.9), (za + zb) / 2 + (t ? 3.9 : -1.3)]]); }
      for (const [s, t] of flip ? [[0, 1], [1, 0]] : [[1, 1], [0, 0]]) { const x = s ? W - 23 : 23, z = t ? D - 14 : 24.5; drum(w, x - 6, z, true, 3.4, 0.64); drum(w, x + 6, z + 1, false, 3.0, 0.62); occ.mark(x - 8.4, z - 2, x + 8, z + 3, 2); box(w, occ, x, z - 1, (w, a, b) => stump(w, a, b, 3.6)); }
    } else {
      // ---- the stage: a great floor of timber on posts in the sand, steps let into it on all four sides, its works under it
      const x0 = cx - 17, x1 = cx + 17, z0 = cz - 15, z1 = cz + 15, nd = 7, nw = 1.9, hz = nd; const nx = cx + (flip ? 8 : -8), sx = cx - (flip ? 8 : -8);
      // (the floor, the steps' wells left open in it: three strips across)
      deck(w, x0 + hz, z0 + nd, x1 - hz, z1 - nd, UP, true); deck(w, x0 + hz, z0, nx - nw, z0 + nd, UP, true); deck(w, nx + nw, z0, x1 - hz, z0 + nd, UP, true); deck(w, x0 + hz, z1 - nd, sx - nw, z1, UP, true); deck(w, sx + nw, z1 - nd, x1 - hz, z1, UP, true);
      for (const [a, b] of [[x0, x0 + hz], [x1 - hz, x1]]) { deck(w, a, z0, b, cz - nw, UP, true); deck(w, a, cz + nw, b, z1, UP, true); }
      steps(w, occ, 'N', z0 + nd, nx, nw * 2 - 0.5, UP, true); steps(w, occ, 'S', z1 - nd, sx, nw * 2 - 0.5, UP, true); steps(w, occ, 'W', x0 + hz, cz, nw * 2 - 0.5, UP, true); steps(w, occ, 'E', x1 - hz, cz, nw * 2 - 0.5, UP, true);
      rails(w, x0, z0, x1, z1, UP, [['N', nx - nw, nx + nw], ['S', sx - nw, sx + nw], ['W', cz - nw, cz + nw], ['E', cz - nw, cz + nw]], true);
      for (const s of [-1, 1]) { rail(w, [nx + s * (nw + 0.08), z0], [nx + s * (nw + 0.08), z0 + nd], UP, { wood: true }); rail(w, [sx + s * (nw + 0.08), z1 - nd], [sx + s * (nw + 0.08), z1], UP, { wood: true }); for (const [a, b] of [[x0, x0 + hz], [x1 - hz, x1]]) rail(w, [a, cz + s * (nw + 0.08)], [b, cz + s * (nw + 0.08)], UP, { wood: true }); }
      for (let x = x0 + 0.4; x <= x1; x += (x1 - x0 - 0.8) / 6 - 1e-9) for (let z = z0 + 0.4; z <= z1; z += (z1 - z0 - 0.8) / 5 - 1e-9) { if ((Math.abs(x - nx) < 2.6 && z < z0 + nd + 0.3) || (Math.abs(x - sx) < 2.6 && z > z1 - nd - 0.3) || (Math.abs(z - cz) < 2.6 && (x < x0 + hz + 0.3 || x > x1 - hz - 0.3)) || Math.hypot(x - cx, z - cz) < 3.6) continue; post(w, x, z, 0, UP - SLAB, 0.2); }
      // (under it: the winch that raised the beasts, their cages, lamps)
      winch(w, cx, cz); for (const [x, z] of [[cx - 7.4, cz - 4.6], [cx + 7.4, cz + 4.6], [cx - 7.2, cz + 7.2], [cx + 7.2, cz - 7.2]]) den(w, x, z, hsh(x, z, 71) > 0.5);
      for (const [x, z] of [[cx - 4.4, cz - 9], [cx + 4.4, cz + 9], [cx - 12.5, cz - 8], [cx + 12.5, cz + 8], [cx - 4.5, cz], [cx + 4.5, cz]]) { lamp(w, x, UP - SLAB - 0.26, z); w.addLight(x, UP - 1.3, z, { flame: 0, emit: false, intensity: 6, range: 10, prio: 0.7, steady: true }); told(w, x, UP - 1.5, z, 1.2, 8.5); }
      occ.mark(x0 - 1, z0 - 1, x1 + 1, z1 + 1, 2); for (const [a, b] of [[x0 + 1, x0 + 6], [x1 - 6, x1 - 1]]) for (const [p, q] of [[z0 + 1, cz - 4], [cz + 4, z1 - 1]]) w.platTops.push({ x0: a, z0: p, x1: b, z1: q, y: UP, cx: (a + b) / 2, cz: (p + q) / 2 });
      for (const [x, z] of [[cx - 3.2, cz - 3.2], [cx + 3.2, cz + 3.2]]) { const B = w.batch; B.geo('fpPlank', ubox(), M4(x, UP + 0.6, z, 2.2, 1.2, 0.5), {}); for (const q of [0.15, 1.05]) B.geo('fpIron', ubox(), M4(x, UP + q, z, 2.26, 0.07, 0.56), {}); stop(w, x - 1.1, UP, z - 0.25, x + 1.1, UP + 1.2, z + 0.25, 'wood', 'fpPlank'); }
      for (const [x, z] of [[x0 + 0.5, z0 + 0.5], [x1 - 0.5, z0 + 0.5], [x0 + 0.5, z1 - 0.5], [x1 - 0.5, z1 - 0.5]]) { post(w, x, z, UP, UP + 3.4, 0.14); flag(w, x, UP + 3.3, z, x < cx ? -1 : 1); }
      groove(w, occ, { x: cx, z: cz, hx: 23.5, hz: 22.5, r: 7 }, flip ? 1 : -1);
      for (const sx2 of [-1, 1]) for (const sz of [-1, 1]) { const x = cx + sx2 * 37.5, z = cz + sz * 21; drum(w, x, z, false, 3.4, 0.64); occ.mark(x - 2, z - 2.4, x + 2, z + 2.4, 2); box(w, occ, cx + sx2 * 36.5, cz + sz * 10, (w, a, b) => stump(w, a, b, 2.2 + hsh(a, b, 70) * 2)); box(w, occ, cx + sx2 * 27.4, cz + sz * 7, palus); }
    }
    // ---- by the walls: racks of arms, heaps of shields, fires; what may be broken
    for (const [x, z, al] of [[2.6, cz - 7, 0], [W - 2.6, cz + 7, 0]]) if (occ.free(x - 0.5, z - 1, x + 0.5, z + 1) || true) { P().weaponRack(w, x, z, 0, !!al); occ.mark(x - 1.4, z - 1.6, x + 1.4, z + 1.6, 2); }
    for (let i = 0; i < 5; i++) { const r = occ.place(rng, 2, 2, 0.4, 30); if (r) arms(w, r.x0 + 1, r.z0 + 1); }
    for (let i = 0; i < 6; i++) { const r = occ.place(rng, 2, 2, 0.8, 30); if (r) standard(w, r.x0 + 1, r.z0 + 1); }
    for (const [x, z] of [[CR * 0.5 + 1.2, CR * 0.5 + 1.2], [W - CR * 0.5 - 1.2, CR * 0.5 + 1.2], [CR * 0.5 + 1.2, D - CR * 0.5 - 1.2], [W - CR * 0.5 - 1.2, D - CR * 0.5 - 1.2]]) { fire(w, x, 0, z, 1.2, true); occ.mark(x - 1.5, z - 1.5, x + 1.5, z + 1.5, 2); }
    const nb = 11 + Math.floor(W * D / 600); for (let i = 0; i < nb; i++) { const k = rng.next(), r = occ.place(rng, 2, 2, 0.6, 24); if (!r) continue; const x = r.x0 + 1, z = r.z0 + 1; if (k < 0.45) { P().crate(w, x - 0.4, z, 0, rng); if (rng.chance(0.4)) P().crate(w, x + 0.6, z + 0.3, 0, rng, 0.8); } else if (k < 0.78) P().urn(w, x, z, 0, rng); else P().barrel(w, x, z, 0, rng, rng.chance(0.4)); }
    if (G.Graves) G.Graves.scatter(w, rng, occ, W, D, 2);
    H.placeChests(w, rng, occ, LG.chestCount(rng, area, kind, extraChests), area);
    w.fireRects = w.fireRects || []; w.miniSlots = [-6, -2, 2].map((dx) => ({ x: cx + dx, y: 1.15, z: 12, face: 1 })); w.miniHeal = V(cx + 6, 0, 12); w.spawn = { x: cx, y: 0, z: D - 4.5, yaw: 0 };
    bladesIn(w); bake(w); return w;
  }
  F.gen.fightpit = (...a) => { hooks(); return genPit(...a); };
  // a standard planted in a block of stone: a pole, a cross-bar, a long red cloth on both its faces, a gilt ball
  function standard(w, x, z) {
    const B = w.batch, h = 5.2; B.geo('fpStone', ubox(), M4(x, 0.3, z, 1.1, 0.6, 1.1), {}); B.geo('fpStone', ubox(), M4(x, 0.66, z, 0.8, 0.14, 0.8), {}); B.geo('fpGold', cyl(8), M4(x, h / 2 + 0.3, z, 0.06, h - 0.6, 0.06), { tint: [0.6, 0.5, 0.42] }); B.geo('fpGold', ball(), M4(x, h + 0.14, z, 0.16, 0.2, 0.16), {});
    for (const n of [-1, 1]) drape(B, face('x', z, n, x), 0, 1.15, h - 0.35, 2.7, 0.03, { point: 0.4 }); stop(w, x - 0.55, 0, z - 0.55, x + 0.55, 0.72, z + 0.55, 'stone', 'fpStone'); stop(w, x - 0.08, 0.72, z - 0.08, x + 0.08, h, z + 0.08, 'metal', 'fpGold');
  }
  // a low wall round a small pit, four ways in
  function curb(w, occ, X, Z, r) {
    const g = 2.2 / r, B = w.batch; for (let q = 0; q < 4; q++) { const a0 = q * PI / 2 + PI / 4 * 0 + g, a1 = (q + 1) * PI / 2 - g, n = 7; for (let i = 0; i < n; i++) { const A = a0 + (a1 - a0) * i / n, C = a0 + (a1 - a0) * (i + 1) / n, at = (R, a) => [X + Math.cos(a) * R, Z + Math.sin(a) * R]; for (const [R, o] of [[r - 0.25, [X, Z]], [r + 0.25, at(r + 5, (A + C) / 2)]]) { const f = chord(at(R, A), at(R, C), o); flat(B, f, 'fpBrick', 0, 0, f.L, 0.95, 0); bx(B, f, 'fpStone', 0, 0.95, -0.25, f.L, 1.1, 0.08, mul(ONE, 1.05)); bx(B, f, 'fpStone', 0, 0, 0, f.L, 0.22, 0.06, mul(ONE, 0.85)); } }
      for (const a of [a0, a1]) { const p = [X + Math.cos(a) * r, Z + Math.sin(a) * r]; B.geo('fpStone', ubox(), M4(p[0], 0.7, p[1], 0.7, 1.4, 0.7, -a), {}); B.geo('fpStone', ball(), M4(p[0], 1.62, p[1], 0.3, 0.3, 0.3), {}); } }
    const inn = (x, z) => { const d = Math.hypot(x - X, z - Z); if (Math.abs(d - r) > 0.36) return false; let a = Math.atan2(z - Z, x - X); a = ((a % (PI / 2)) + PI / 2) % (PI / 2); return a > g - 0.02 && a < PI / 2 - g + 0.02; }; raster(w, Math.floor(X - r - 1), Math.floor(Z - r - 1), X + r + 2, Z + r + 2, 0.5, inn, 0, 1.1);
    for (let i = 0; i < 120; i++) { const a = i / 120 * PI * 2; occ.mark(X + Math.cos(a) * r - 0.8, Z + Math.sin(a) * r - 0.8, X + Math.cos(a) * r + 0.8, Z + Math.sin(a) * r + 0.8, 2); }
  }
  // red cloth over the box of honour, on four gilt poles
  function canopy(w, x0, z0, x1, z1, y) {
    const B = w.batch, h = y + 3.3, t = y + 4.5, xm = (x0 + x1) / 2, n = 10; for (const x of [x0, x1]) for (const z of [z0, z1]) { B.geo('fpGold', cyl(10), M4(x, (y + h) / 2, z, 0.07, h - y, 0.07), {}); B.geo('fpGold', ball(), M4(x, h + 0.1, z, 0.13, 0.16, 0.13), {}); stop(w, x - 0.09, y, z - 0.09, x + 0.09, h, z + 0.09, 'metal', 'fpGold'); }
    const Y = (z, k) => h + (t - h) * k - Math.sin((z - z0) / (z1 - z0) * PI * 2) ** 2 * 0.16 * (1 - k), G0 = B._grp('fpCloth'); for (const s of [-1, 1]) { const xe = s < 0 ? x0 : x1; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const za = z0 + (z1 - z0) * i / n, zb = z0 + (z1 - z0) * (i + 1) / n, ka = j / 3, kb = (j + 1) / 3, X = (k) => xe + (xm - xe) * k; quad(G0, [[X(ka), Y(za, ka), za], [X(ka), Y(zb, ka), zb], [X(kb), Y(zb, kb), zb], [X(kb), Y(za, kb), za]], [s * 0.35, 0.94, 0], [[za / 2, ka * 2], [zb / 2, ka * 2], [zb / 2, kb * 2], [za / 2, kb * 2]], mul(ONE, i % 2 ? 1 : 0.72)); } swag(B, face('z', xe, s, z0), 0, (z1 - z0) / 2, h + 0.05, 0.6, 0); swag(B, face('z', xe, s, z0), (z1 - z0) / 2, z1 - z0, h + 0.05, 0.6, 0); }
  }
  function throne(w, x, y, z, s) { const B = w.batch, b = (dx, dy, dz, a, h, d, mk, t) => B.geo(mk || 'fpStone', ubox(), M4(x + dx * s, y + dy, z + dz, a, h, d), { tint: t || ONE }); b(0, 0.12, 0, 2.2, 0.24, 2.4); b(0, 0.5, 0, 1.0, 0.52, 1.0); b(-0.5, 1.15, 0, 0.18, 1.8, 1.1); b(-0.5, 2.1, 0, 0.22, 0.16, 1.26, 'fpGold'); for (const q of [-0.5, 0.5]) { b(0.05, 0.9, q, 0.95, 0.28, 0.16); B.geo('fpGold', ball(), M4(x + 0.52 * s, y + 1.05, z + q, 0.13, 0.13, 0.13), {}); } b(0.05, 0.79, 0, 0.9, 0.08, 0.82, 'fpCloth'); stop(w, x - 1.1, y, z - 1.2, x + 1.1, y + 0.24, z + 1.2); stop(w, x - 0.6, y + 0.24, z - 0.58, x + 0.6, y + 1.05, z + 0.58); stop(w, x - 0.5 * s - 0.1, y + 1.05, z - 0.58, x - 0.5 * s + 0.1, y + 2.15, z + 0.58); }
  function winch(w, x, z) {
    const B = w.batch; B.geo('fpPlank', cyl(14), M4(x, 1.5, z, 0.42, 3.0, 0.42), {}); for (const y of [0.3, 1.0, 2.1, 2.8]) B.geo('fpIron', cyl(14), M4(x, y, z, 0.47, 0.1, 0.47), {}); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.3; tube(B, 'fpPlank', [x, 1.15, z], [x + Math.cos(a) * 1.9, 1.15, z + Math.sin(a) * 1.9], 0.06, ONE, cyl(7)); } for (let i = 0; i < 9; i++) B.geo('fpPlank', tg('coil', () => new THREE.TorusGeometry(1, 0.1, 5, 18)), M4(x, 1.5 + i * 0.062, z, 0.45, 0.45, 0.4, 0, PI / 2), { tint: [1.5, 1.3, 1] });
    B.geo('fpStone', cyl(18), M4(x, 0.08, z, 1.1, 0.16, 1.1), {}); const c = w.roundCollider(x, z, 0.5, 0, 3.1, { surf: 'wood' }); c.forEach((q) => { q.vis = true; q.noFire = true; }); tube(B, 'fpPlank', [x, 2.05, z], [x + 2.9, UP - 0.7, z], 0.03, [1.5, 1.3, 1], cyl(6)); stop(w, x - 0.9, 0, z - 0.9, x + 0.9, 0.16, z + 0.9);
  }
  // a beast's cage of iron, its door down; nobody in it
  function den(w, x, z, al) {
    const B = w.batch, hx = al ? 1.5 : 1.0, hz = al ? 1.0 : 1.5, h = 2.0; B.geo('fpPlank', ubox(), M4(x, 0.09, z, hx * 2, 0.18, hz * 2), { tint: [0.8, 0.8, 0.8] }); B.geo('fpIron', ubox(), M4(x, h, z, hx * 2 + 0.06, 0.08, hz * 2 + 0.06), {}); for (const [n, f, L] of [[0, face('x', z - hz, -1, x - hx), hx * 2], [1, face('x', z + hz, 1, x - hx), hx * 2], [2, face('z', x - hx, -1, z - hz), hz * 2], [3, face('z', x + hx, 1, z - hz), hz * 2]]) { void n; const k = Math.round(L / 0.22); for (let i = 0; i <= k; i++) tube(B, 'fpIron', f.P(L * i / k, 0.18, 0), f.P(L * i / k, h, 0), i % k ? 0.018 : 0.04, IR); bx(B, f, 'fpIron', 0, 1.05, -0.02, L, 1.12, 0.02, IR, ''); }
    P().bones(w, x, 0.19, z, new G.RNG((Math.floor(hsh(x, z, 72) * 1e9)) >>> 0)); const c = w.addCollider(x - hx, 0, z - hz, x + hx, h + 0.04, z + hz, { surf: 'metal', tag: 'grate' }); c.vis = true; c.noFire = true; w.openWork(c, [[x - hx, 0, z - hz, x + hx, 0.18, z + hz], [x - hx, h - 0.04, z - hz, x + hx, h + 0.04, z + hz]]);
  }
  function flag(w, x, y, z, s) { drape(w.batch, face('x', z, 1, x), s * 0.6, 1.0, y, 1.9, 0.0, { point: 0.5 }); }
  // ---- the gate's own grille: squared bars as thick as an arm, riveted, spiked below; lifted as any gate is (levelgen.js perimeter: exit.portcullis)
  function grille(w, ex) {
    w.deferred.push((grp) => {
      const g = ex.portcullis; if (!g) return; void grp; for (const c of g.children.slice()) g.remove(c); const B = new G.Batch(), hw = (ex.gx1 - ex.gx0) / 2, h = 6, n = 8; for (let i = 0; i < n; i++) { const x = -hw + 0.2 + (hw * 2 - 0.4) * i / (n - 1); B.geo('fpIron', ubox(), M4(x, h / 2 + 0.15, 0, 0.13, h - 0.3, 0.13, 0), { tint: [1.25, 1.1, 0.95] }); B.geo('fpIron', tg('spike', () => new THREE.ConeGeometry(0.1, 0.34, 4)), M4(x, 0.16, 0, 1, 1, 1, PI / 4, PI), { tint: [1.5, 1.35, 1.2] }); }
      for (let j = 0; j < 6; j++) { const y = 0.62 + j * 1.0; B.geo('fpIron', ubox(), M4(0, y, 0.06, hw * 2 - 0.06, 0.15, 0.1), { tint: [1.1, 0.98, 0.85] }); for (let i = 0; i < n; i++) B.geo('fpGold', bead(), M4(-hw + 0.2 + (hw * 2 - 0.4) * i / (n - 1), y, 0.12, 0.05, 0.05, 0.035), { tint: [0.8, 0.75, 0.7] }); } B.build(w.mats, g, true, null);
    });
  }

  // ================================================================ the blades
  // a groove along the line of q (a rounded rectangle about (x, z)); dir: which way they run it. What is drawn of it lies flat: nothing of it stops you
  function groove(w, occ, q, dir) {
    const R = lineOf(q, 1.1), pts = R.map((s) => s[0]), cum = [0]; pts.push(R[R.length - 1][1]); for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const L = cum[cum.length - 1], p = { q, dir, pts, cum, L, n: Math.max(2, Math.round(L / BL.GAP)) }; w.fp.paths.push(p); const B = w.batch, UP1 = [0, 1, 0];
    for (const [a, b, n, m] of R) {
      const st = (mk, d0, d1, y, k) => { const A = off(a, n, d0), C = off(b, m, d0), D = off(b, m, d1), E = off(a, n, d1), V4 = [[A[0], y, A[1]], [C[0], y, C[1]], [D[0], y, D[1]], [E[0], y, E[1]]]; quad(B._grp(mk), V4, UP1, V4.map((v) => [v[0] / 4, -v[2] / 4]), k); };
      st('fpStain', -0.62, -0.42, 0.008, [0.92, 0.72, 0.62]); st('fpStain', -0.42, 0.42, 0.008, [0.72, 0.36, 0.28]); st('fpStain', 0.42, 0.62, 0.008, [0.92, 0.72, 0.62]); st('fpDark', -0.11, 0.11, 0.014, ONE);
      for (const s of [-1, 1]) { st('fpIron', s * 0.11, s * 0.24, 0.035, [1.5, 1.35, 1.2]); const A = off(a, n, s * 0.24), C = off(b, m, s * 0.24); quad(B._grp('fpIron'), [[A[0], 0, A[1]], [C[0], 0, C[1]], [C[0], 0.035, C[1]], [A[0], 0.035, A[1]]], [n[0] * s, 0, n[1] * s], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.9, 0.8, 0.7]); }
    }
    for (let u = 0; u < L; u += 0.8) { const a = along(p, u); occ.mark(a[0] - 1.5, a[1] - 1.5, a[0] + 1.5, a[1] + 1.5, 2); }
    return p;
  }
  // the place u metres along a groove, and its heading there (the way it is laid, not the way they run)
  const along = (p, u) => { u = ((u % p.L) + p.L) % p.L; let a = 0, b = p.cum.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (p.cum[m] <= u) a = m; else b = m; } const k = (u - p.cum[a]) / (p.cum[b] - p.cum[a] || 1), A = p.pts[a], C = p.pts[b], d = Math.hypot(C[0] - A[0], C[1] - A[1]) || 1; return [A[0] + (C[0] - A[0]) * k, A[1] + (C[1] - A[1]) * k, (C[0] - A[0]) / d, (C[1] - A[1]) / d]; };
  // where blade i of a groove is at time t: [x, z, heading x, heading z, metres run]
  FP.at = (p, i, t) => { const s = t * BL.V + i * p.L / p.n, a = along(p, p.dir * s); return [a[0], a[1], a[2] * p.dir, a[3] * p.dir, s]; };
  const SH0 = 0.32;   // (how high its middle is over the sand: what shows is a little more than its upper half)
  const discGeo = () => tg('disc', () => {
    const R = BL.R, n = 22, s = new THREE.Shape(); for (let i = 0; i < n; i++) { const a = i / n * PI * 2, b = (i + 0.62) / n * PI * 2; const p = [Math.cos(a) * R, Math.sin(a) * R], q = [Math.cos(b) * R * 0.86, Math.sin(b) * R * 0.86]; if (i) s.lineTo(p[0], p[1]); else s.moveTo(p[0], p[1]); s.lineTo(q[0], q[1]); } s.closePath();
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.5, h = new THREE.Path(); h.absarc(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5, 0.15, 0, PI * 2, true); s.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.03, bevelSegments: 1, curveSegments: 8 }); g.translate(0, 0, -0.0225); const uv = g.attributes.uv, po = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, po.getX(i) / (R * 2) + 0.5, po.getY(i) / (R * 2) + 0.5); return g;
  });
  function bladesIn(w) {
    const S = w.fp, P0 = S.paths[0]; if (!P0) return; const m = { t: hsh(w.seed || 1, W, 5) * P0.L / BL.V, period: P0.L / BL.V, col: { x0: -900, x1: -899, y0: -900, y1: -899, z0: -900, z1: -899 }, hit: new WeakMap() }; w.movers.push(m); S.m = m;
    // (the lowest setting sees 110 m: the hall is longer from corner to corner, its far seats went missing. Put back when the area is gone)
    const d0 = w.dispose; if (d0) w.dispose = function () { const K = G.camera; if (S.far0 && K && K.far === 150) { K.far = S.far0; K.updateProjectionMatrix(); } return d0.apply(this, arguments); };
    S.discs = []; S.lamps = [];
    for (const p of S.paths) for (let u = 0.6, k = 0; u < p.L - 1; u += 2.35, k++) { const a = along(p, u), s = k % 2 ? 1 : -1; S.lamps.push({ p, u, x: a[0] - a[3] * s * 0.95, z: a[1] + a[2] * s * 0.95, on: -1 }); }
    shots(w);
    w.deferred.push((grp) => {
      for (const p of S.paths) for (let i = 0; i < p.n; i++) { const g = new THREE.Group(), d = new THREE.Group(), a = new THREE.Mesh(discGeo(), w.mats.fpSteel); a.castShadow = true; a.userData.noAudit = true; d.add(a); for (const z of [-0.06, 0.06]) { const h = new THREE.Mesh(tg('hub', () => { const q = new THREE.CylinderGeometry(0.2, 0.24, 0.07, 10); q.rotateX(PI / 2); return q; }), w.mats.fpIron); h.userData.noAudit = true; h.position.z = z; d.add(h); } d.position.y = SH0; g.add(d); g.name = 'fpBlade'; grp.add(g); S.discs.push({ p, i, g, d }); }
      const g = new THREE.SphereGeometry(0.13, 8, 5), im = new THREE.InstancedMesh(g, lampMat || (lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff })), S.lamps.length), col = new THREE.Color(0.2, 0.015, 0.01); S.lamps.forEach((l, i) => { im.setMatrixAt(i, M4(l.x, 0.03, l.z, 1, 0.75, 1)); im.setColorAt(i, col); }); im.castShadow = false; im.matrixAutoUpdate = false; im.computeBoundingSphere(); S.im = im; grp.add(im);
      // (and the two rails themselves, a length about each stud)
      const rg = new THREE.PlaneGeometry(1, 1); rg.rotateX(-PI / 2); const N = S.lamps.length, rm = new THREE.InstancedMesh(rg, lampMat, N * 4), rc = new THREE.Color(0.12, 0.05, 0.035); S.lamps.forEach((l, i) => { for (let j = 0; j < 2; j++) { const a = along(l.p, l.u - 0.59 + j * 1.175); for (const s of [-1, 1]) { const k = i * 4 + j * 2 + (s > 0 ? 1 : 0); rm.setMatrixAt(k, M4(a[0] - a[3] * s * 0.175, 0.039, a[1] + a[2] * s * 0.175, 1.14, 1, 0.05, -Math.atan2(a[3], a[2]))); rm.setColorAt(k, rc); } } }); rm.castShadow = false; rm.matrixAutoUpdate = false; rm.computeBoundingSphere(); S.rm = rm; grp.add(rm);
      place(w);
    });
  }
  // A blade stops what is shot at it (and the eye, and a blast), just where it is drawn: no box goes round with it, every line asked of the
  // area (world.js raycast) is asked of the discs too, each a round of steel standing on end. No hook holds in one. What clings to where it
  // struck - the mark of a shot, a charge, a mine - would hang in the air once the blade has gone on: no mark is left, the rest falls (loose)
  function shots(w) {
    const S = w.fp, r0 = w.raycast, c = { x0: -900, x1: -899, y0: -900, y1: -899, z0: -900, z1: -899, alive: true, surf: 'metal', noGrapple: true, shotOnly: true, navIgnore: true, noFire: true, vis: true, mk: 'fpSteel', blade: true, st: 0 }; S.struck = [];
    w.raycast = function (o, d, maxT, opts) {
      const h = r0.call(this, o, d, maxT, opts); let best = h ? h.t : maxT, q = null, sg = 0;
      if (!(opts && opts.filter && !opts.filter(c))) for (const b of S.discs) {
        if (b.x === undefined) continue; const vn = -d.x * b.tz + d.z * b.tx; if (vn < 1e-5 && vn > -1e-5) continue; const t = ((b.x - o.x) * -b.tz + (b.z - o.z) * b.tx) / vn; if (!(t > 0 && t < best)) continue;
        const y = o.y + d.y * t - SH0, a = (o.x + d.x * t - b.x) * b.tx + (o.z + d.z * t - b.z) * b.tz; if (o.y + d.y * t < 0 || a * a + y * y > BL.R * BL.R * 0.94) continue; best = t; q = b; sg = vn > 0 ? -1 : 1;
      }
      if (!q) return h; const p = V(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best), L = S.struck; L.push([p.x, p.y, p.z, S.now || 0]); if (L.length > 48) L.shift(); return { t: best, point: p, normal: V(-q.tz * sg, 0, q.tx * sg), c };
    };
  }
  const struckAt = (S, p, r) => S && S.struck && S.struck.some((q) => Math.abs(q[0] - p.x) < r && Math.abs(q[1] - p.y) < r && Math.abs(q[2] - p.z) < r);
  function loose(S, now) {
    const C = G.combat; while (S.struck.length && now - S.struck[0][3] > 0.6) S.struck.shift(); if (!C || !S.struck.length) return;
    for (const p of C.projectiles || []) if (p.stuck && !p.stuckTo && struckAt(S, p.pos, 0.12)) { p.stuck = false; p.vel.set(0, -1, 0); p.pos.addScaledVector(p.vel, 0.02); p.grav = Math.max(p.grav || 0, 9); }
    for (const m of C.mines || []) if (m.pos.y > 0.15 && struckAt(S, m.pos, 0.16)) { m.pos.y = 0.05; if (m.mesh) m.mesh.position.copy(m.pos); }
  }
  let lampMat = null; const _c = new THREE.Color();
  function place(w) {
    const S = w.fp, t = S.m.t; for (const q of S.discs) { const a = FP.at(q.p, q.i, t); q.x = a[0]; q.z = a[1]; q.tx = a[2]; q.tz = a[3]; q.g.position.set(a[0], 0, a[1]); q.g.rotation.y = -Math.atan2(a[3], a[2]); q.d.rotation.z = -a[4] / BL.R * 1.6; }
    if (S.im) { let ch = false; S.lamps.forEach((l, i) => { const p = l.p, run = t * BL.V, gap = p.L / p.n, d = (((p.dir * l.u - run) % gap) + gap) % gap, k = d < BL.V * BL.LEAD ? (d < BL.V * 0.7 ? 2 : 1) : d > gap - 1.3 ? 2 : 0; if (k !== l.on) { l.on = k; ch = true; S.im.setColorAt(i, k === 2 ? _c.setRGB(3.2, 0.42, 0.12) : k === 1 ? _c.setRGB(1.5, 0.12, 0.05) : _c.setRGB(0.2, 0.015, 0.01)); if (S.rm) for (let j = 0; j < 4; j++) S.rm.setColorAt(i * 4 + j, k === 2 ? _c.setRGB(2.6, 0.4, 0.12) : k === 1 ? _c.setRGB(1.1, 0.1, 0.04) : _c.setRGB(0.12, 0.05, 0.035)); } }); if (ch) { S.im.instanceColor.needsUpdate = true; if (S.rm) S.rm.instanceColor.needsUpdate = true; } }
  }
  // is a body at p (r about, h tall) in the blade q: what is drawn of it, and no more
  FP.in = (q, p, r, h) => { const y = Math.max(0, p.y), top = SH0 + BL.R; if (p.y > top - 0.06 || p.y + h < 0) return false; const dx = p.x - q.x, dz = p.z - q.z, a = dx * q.tx + dz * q.tz, s = -dx * q.tz + dz * q.tx, e = Math.max(0, y - SH0), hl = Math.sqrt(Math.max(0, BL.R * BL.R - e * e)); return Math.abs(a) < hl + r * 0.8 && Math.abs(s) < 0.07 + r; };
  FP.grind = (pos) => G.sfx.make(pos, 0.5, 0.7, (k) => { k.nz({ f: [['bandpass', 2600, 3]], g: 0.5, a: 0.004, d: 0.32 }); k.nz({ f: [['lowpass', 420, 1]], g: 0.6, a: 0.002, d: 0.16 }); for (const [f, g, d] of [[1870, 0.14, 0.4], [2790, 0.1, 0.3], [4130, 0.06, 0.2]]) k.tn({ f0: f, g, a: 0.002, d }); });
  const _p = V(0, 0, 0);
  function tick(w, dt) {
    const S = w.fp, m = S.m; if (!m) return; const K = G.camera; if (K && K.far < 150) { S.far0 = K.far; K.far = 150; K.updateProjectionMatrix(); } m.t = (m.t + dt) % m.period; if (!S.discs.length) return; place(w); const Gm = G.Gim, P = G.player, X = G.sfx || {}; if (!Gm || dt <= 0) return;
    const now = (S.now = (S.now || 0) + dt); loose(S, now); const again = (o) => { const t = m.hit.get(o); if (t !== undefined && now - t < BL.AGAIN) return true; m.hit.set(o, now); return false; };
    const side = (q, p) => { const s = -(p.x - q.x) * q.tz + (p.z - q.z) * q.tx, k = s >= 0 ? 1 : -1; return V(-q.tz * k + q.tx * 0.35, 0, q.tx * k + q.tz * 0.35); };
    const foes = Gm.foes(); let near = null, nd = 24;
    for (const q of S.discs) {
      for (const e of foes) { if (Math.abs(e.pos.x - q.x) > 4 || Math.abs(e.pos.z - q.z) > 4 || e.burrowed || !FP.in(q, e.pos, (e.radius || 0.45) * 0.75, e.height || 1.8) || again(e)) continue; const d = side(q, e.pos); if (e.knockback) e.knockback(V(d.x, 0.2, d.z), 8); Gm.hurtFoe(e, BL.FOE); _p.set(q.x, 0.9, q.z); G.fx.sparks(_p, null, 10, 0xffc890, 7); if (X.named) X.named('fightpit:cut', _p.clone(), [], FP.grind); }
      if (P && !P.dead) { const d = Math.hypot(P.pos.x - q.x, P.pos.z - q.z); if (d < nd) { nd = d; near = q; } if (d < 4 && FP.in(q, P.pos, P.hw || 0.3, P.height || 1.8) && !again(P)) { const s = side(q, P.pos); _p.set(q.x, 0.7, q.z); Gm.hurtMe(BL.ME, { pos: _p.clone(), cause: '回る刃' }); P.vel.x += s.x * 8; P.vel.z += s.z * 8; P.vel.y = Math.max(P.vel.y, 3.2); P.grounded = false; if (P.addShake) P.addShake(0.45); if (X.named) X.named('fightpit:cut', _p.clone(), [], FP.grind); } }
    }
    const ally = G.Rooms2 && G.Rooms2.mercAlly, al = ally && !ally.dead && ally.ent; if (al && al.pos) for (const q of S.discs) if (FP.in(q, al.pos, 0.4, 1.8) && !again(al)) { const s = side(q, al.pos); if (al.knockback) al.knockback(V(s.x, 0.2, s.z), 8); }
    if (near) { _p.set(near.x, 0.6, near.z); if (X.loopFrom) X.loopFrom('fpBlade', 'spin', _p, 1.9); if ((S.du = (S.du || 0) - dt) <= 0 && nd < 20) { S.du = 0.09; _p.set(near.x - near.tx * 0.9, 0.08, near.z - near.tz * 0.9); G.fx.dust(_p, V(0, 1, 0), 0xcdb083, 2); } }
  }
  FP.tick = tick;
  { const t0 = F.tickMovers; F.tickMovers = function (w, dt) { if (w.fp && w.fp.m) return tick(w, dt); return t0 ? t0.apply(this, arguments) : undefined; }; }
  // (what else has to know of the grooves: no shrine and no gun of the engineer's is set down on one; in the dark the day is gone from the dome)
  let hooked = false;
  function hooks() {
    if (hooked) return; hooked = true;
    const SN = G.Shrine; if (SN && SN.findSpot) { const f0 = SN.findSpot; SN.findSpot = function (w) { if (!w || !w.fp || !w.fp.paths.length) return f0.apply(this, arguments); const was = w.fireSpots, L = (was || []).slice(); for (const e of w.exits || []) for (const z of [3, 7, 11]) L.push({ x: e.x, z, r: 2.6 }); for (const p of w.fp.paths) for (let u = 0; u < p.L; u += 1.2) { const a = along(p, u); L.push({ x: a[0], z: a[1], r: 0.6 }); } w.fireSpots = L; try { return f0.apply(this, arguments); } finally { w.fireSpots = was; } }; }
    const EN = G.Engineer; if (EN && EN.spot) { const s0 = EN.spot; EN.spot = function () { const o = s0.apply(this, arguments), w = G.world; if (o && o.at && w && w.fp && o.at.y < 1.2) for (const p of w.fp.paths) for (let u = 0; u < p.L; u += 0.5) { const a = along(p, u); if (Math.hypot(a[0] - o.at.x, a[1] - o.at.z) < 0.85) { o.ok = false; return o; } } return o; }; }
    const AR = G.Areas; if (AR && AR.openGates) { const o0 = AR.openGates; AR.openGates = function () { const v = o0.apply(this, arguments), w = G.world; if (w && (w.fp || (w.bossGate && w.biome === 'fightpit'))) for (const e of w.exits || []) if (e.open) e.lowSign = true; return v; }; }   // (a gallery may hide a gate: each has its mark on the screen, areas.js exitMarks)
    const FX = G.fx; if (FX && FX.decal) { const c0 = FX.decal; FX.decal = function (p) { const w = G.world; if (w && w.fp && p && p.y > 0.06 && struckAt(w.fp, p, 0.02)) return; return c0.apply(this, arguments); }; }
    const GM = G.game; if (GM && GM.setDarkness) { const d0 = GM.setDarkness; GM.setDarkness = function (on) { const r = d0.apply(this, arguments), w = G.world; if (w && w.fpDay) for (const q of w.fpDay) q.visible = !on; return r; }; }
  }

  // ================================================================ the other places of a run through this field
  // a straight wall of a hall: the podium's brick below (cells, hangings), blind arches over it
  function hallWall(w, RW, RD, side, a, b, o) {
    if (b - a < 0.05) return; const h = o.h, T = 3, ax = side === 'N' || side === 'S' ? 'x' : 'z', at = o.at !== undefined ? o.at : side === 'N' || side === 'W' ? 0 : side === 'S' ? RD : RW, n = side === 'N' || side === 'W' ? 1 : -1, f = face(ax, at, n, a), L = b - a, B = w.batch, c0 = f.P(0, 0, -T), c1 = f.P(L, 0, 0);
    stop(w, Math.min(c0[0], c1[0]), -1, Math.min(c0[2], c1[2]), Math.max(c0[0], c1[0]), h + 1, Math.max(c0[2], c1[2]));
    const nb = Math.max(1, Math.round(L / 4.6)), st = L / nb, lo = Math.min(HP, h); for (let i = 0; i < nb; i++) {
      const u0 = i * st, g = { P: (u, y, d) => f.P(u0 + u, y, d), n: f.n, t: f.t, key: f.key + u0 * 1.3 }; podium(w, g, st, lo, { what: o.plain ? 'arch' : WHAT(i + (o.k || 0)) });
      if (h > lo + 0.1) { flat(B, g, 'fpBrick', 0, lo, st, h, 0, mul(ONE, 0.9)); if (h - lo > 3 && st > 2.4) { const hw = Math.min(1.2, st / 2 - 0.6), ys = Math.min(h - 1.9, lo + 2.8); archRing(B, g, st / 2, hw, ys, hw, 0.28, 0.08, 0, lo + 0.5, mul(ONE, 0.95)); archFill(B, g, st / 2, hw, lo + 0.5, ys, hw); } bx(B, g, 'fpStone', 0, lo, 0, 0.3, h, 0.1, mul(ONE, 0.94)); bx(B, g, 'fpStone', st - 0.3, lo, 0, st, h, 0.1, mul(ONE, 0.94)); bx(B, g, 'fpStone', 0, h - 0.5, 0, st, h, 0.22, mul(ONE, 0.9)); }
      if ((i + 1) % 2 === 0 && i < nb - 0.5) torch(w, g, 0.02, 2.9);
    }
  }
  // the ceiling of a hall: brick between ribs of stone
  function ceiling(w, x0, z0, x1, z1, y, main, st) {
    const c = stop(w, x0 - 3, y, z0 - 3, x1 + 3, y + 1.2, z1 + 3); c.vault = true; const c2 = stop(w, x0 - 3, y + 2.04, z0 - 3, x1 + 3, y + 3.2, z1 + 3); c2.vault = true; if (main) w.ceilingY = y; st = st || 5;
    const B = w.batch, n = Math.max(1, Math.round((z1 - z0) / st)), m = Math.max(2, Math.round((x1 - x0) / 4)), rise = 0.9; for (let i = 0; i < n; i++) { const a = z0 + (z1 - z0) * i / n, b = z0 + (z1 - z0) * (i + 1) / n; for (let j = 0; j < m; j++) for (let q = 0; q < 4; q++) { const X0 = x0 + (x1 - x0) * j / m, X1 = x0 + (x1 - x0) * (j + 1) / m, za = a + (b - a) * q / 4, zb = a + (b - a) * (q + 1) / 4, Y = (k) => y + rise * Math.sin(k * PI) + 0.01; quad(B._grp('fpBrick'), [[X0, Y(q / 4), za], [X1, Y(q / 4), za], [X1, Y((q + 1) / 4), zb], [X0, Y((q + 1) / 4), zb]], [0, -0.9, (q - 1.5) * 0.28], [[X0 / 1.6, za / 1.6], [X1 / 1.6, za / 1.6], [X1 / 1.6, zb / 1.6], [X0 / 1.6, zb / 1.6]], mul(ONE, 0.66)); } }
    for (const [x, nx] of [[x0, 1], [x1, -1]]) for (let i = 0; i < n * 4; i++) { const k0 = (i % 4) / 4, za = z0 + (z1 - z0) * i / (n * 4), zb = z0 + (z1 - z0) * (i + 1) / (n * 4), Y = (k) => y + rise * Math.sin(k * PI) + 0.02; quad(B._grp('fpBrick'), [[x + nx * 0.01, y - 0.02, za], [x + nx * 0.01, y - 0.02, zb], [x + nx * 0.01, Y(k0 + 0.25), zb], [x + nx * 0.01, Y(k0), za]], [nx, 0, 0], [[za / 1.6, 0], [zb / 1.6, 0], [zb / 1.6, rise / 1.6], [za / 1.6, rise / 1.6]], mul(ONE, 0.7)); }
    for (let i = 0; i <= n; i++) { const z = Math.min(z1 - 0.28, Math.max(z0 + 0.28, z0 + (z1 - z0) * i / n)); B.flat('fpStone', x0, y - 0.45, z - 0.28, x1, y + 0.1, z + 0.28, { uv: 2.4, grad: false, tint: [0.8, 0.8, 0.8] }); }
  }
  function gateSides(w, x, z, n) { const f = face('x', z, n, x - 4.4); for (const u of [0.55, 8.25]) drape(w.batch, f, u, 0.9, 11.2, 5.6, 0.06, { point: 0.4, mk: 'fpLinen' }); }
  (LG.roomShell = LG.roomShell || {}).fightpit = function (w, rng, RW, RD, o) {
    const h = 12, gxs = LG.gateXs(RW, o.gates || 1); mats(w); w._dressed = true; ground(w, 0, 0, RW, RD, [{ x: RW / 2, z: RD / 2, hx: RW / 2 - 6, hz: RD / 2 - 7, r: 5 }]);
    H.perimeter(w, rng, RW, RD, { gates: o.gates, h, top: h + 2, walls: false, beams: 0, stub: 1.9 }); const WO = { h, k: 0 };
    let a = 0; for (const g of gxs) { hallWall(w, RW, RD, 'N', a, g - 4.4, WO); a = g + 4.4; gateSides(w, g, 0, 1); } hallWall(w, RW, RD, 'N', a, RW, WO); hallWall(w, RW, RD, 'S', 0, RW / 2 - 6.5, WO); hallWall(w, RW, RD, 'S', RW / 2 + 6.5, RW, WO); hallWall(w, RW, RD, 'W', 0, RD, WO); hallWall(w, RW, RD, 'E', 0, RD, Object.assign({}, WO, { k: 1 }));
    ceiling(w, 0, 0, RW, w.arrCove ? RD - 0.1 : RD, h, true); for (const e of w.exits || []) grille(w, e);
    for (const s of [-1, 1]) for (const z of [RD * 0.3, RD * 0.7]) { lampBig(w, RW / 2 + s * 9, h - 0.4, z, 5.2); }
  };
  // a ring of oil lamps hung on three chains from y1 down to y
  function lampBig(w, x, y1, z, y) { const B = w.batch, r = 0.8; B.geo('fpIron', tg('hoop', () => { const g = new THREE.TorusGeometry(1, 0.05, 6, 24); g.rotateX(PI / 2); return g; }), M4(x, y, z, r, r, r), { tint: [1.2, 1.1, 1] }); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, p = [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; B.geo('fpGold', cyl(8), M4(p[0], y + 0.06, p[2], 0.1, 0.08, 0.1), {}); B.geo('glow', bead(), M4(p[0], y + 0.18, p[2], 0.05, 0.1, 0.05), { tint: [1.8, 0.95, 0.35] }); if (i % 2 === 0) tube(B, 'fpIron', p, [x, y + 1.5, z], 0.014, IR); } tube(B, 'fpIron', [x, y + 1.5, z], [x, y1, z], 0.022, IR); w.addLight(x, y + 0.1, z, { flame: 0, emit: false, intensity: 11, range: 15, prio: 0.8, steady: true }); told(w, x, y, z, 1.8, 13); }

  // ---- the way to the guardian: a long walk between the cells, the merchant's bay half way down; a door of timber slides aside at its end;
  // then the great ring: a round of sand 30 m from its middle to its edge, the seats and the dome round it, four pillars with fires on them, nothing else
  const GATE = 3.2, RHW = 6.2, HR = 8.6, DH = 5.2; FP.HALL = { W: 76, D: 76, cx: 38, cz: 36, R: 30, pillars: [[-21, -19], [21, -19], [-21, 19], [21, 19]], PR: 0.8, PH: 7.5 };
  F.SHELL.fightpit = Object.assign({}, F.SHELL.hall, {
    outdoor: false, shafts: false, perim: () => ({ walls: false, stub: 1.9, h: GH, top: GH + 2, beams: 0 }),
    ring(w, rng, RW, AD) { bowl(w, RW, AD, { r: 10, cz: FP.HALL.cz, towers: [...w.exits.map((e) => ['N', e.x, 4.4]), ['S', RW / 2, 7.6]], noS: true }); for (const e of w.exits) grille(w, e); },
    road(w, rng, RW, AD, RD) {
      const cx = RW / 2, gz0 = AD, gz1 = AD + 3, HC = HR + 1, nz = gz1 + (RD - gz1) * 0.5, B = w.batch, WO = { h: HR };
      ground(w, cx - 14, gz0, cx + 8, RD, [{ x: cx, z: (gz1 + RD) / 2, hx: 3, hz: (RD - gz1) / 2 - 2, r: 1.5 }]);
      hallWall(w, RW, RD, 'W', gz1, nz - 5, Object.assign({ at: cx - RHW }, WO)); hallWall(w, RW, RD, 'W', nz + 5, RD, Object.assign({ at: cx - RHW }, WO)); hallWall(w, RW, RD, 'E', gz1, RD, Object.assign({ at: cx + RHW, k: 1 }, WO)); hallWall(w, RW, RD, 'W', nz - 5, nz + 5, Object.assign({ at: cx - RHW - 6, plain: true }, WO));
      stop(w, 0, 0, gz1 + 8, cx - RHW, HC, nz - 5); stop(w, 0, 0, nz + 5, cx - RHW, HC, RD); stop(w, 0, 0, nz - 5, cx - RHW - 6, HC, nz + 5); stop(w, cx + RHW, 0, gz1 + 8, RW, HC, RD);
      for (const [x0, x1] of [[0, cx - RHW], [cx + RHW, RW]]) stop(w, x0, 0, gz1, x1, HP, gz1 + 8);
      for (const [z, n] of [[nz - 5, 1], [nz + 5, -1]]) { const f = face('x', z, n, cx - RHW - 6); podium(w, f, 6, HP, { what: 'drape' }); flat(B, f, 'fpBrick', 0, HP, 6, HR, 0, mul(ONE, 0.9)); }
      ceiling(w, cx - RHW - 6, gz1, cx + RHW, w.arrCove ? RD - 0.1 : RD, HR, false, 4.6); w.ceilingRoad = HR;
      { const c = stop(w, 0, 0, RD, RW, HC, RD + 3); c.navIgnore = true; if (w.arrCove) c.alive = false; }
      for (let z = gz1 + 10; z < RD - 8; z += 14) if (Math.abs(z - nz) > 1) lampBig(w, cx, HR - 0.4, z, 5.4);
      // (the wall between the walk and the ring, its doorway, the door)
      const seat = HP; stop(w, 0, -1, gz0, cx - 7.6, seat, gz1); stop(w, cx + 7.6, -1, gz0, RW, seat, gz1); stop(w, cx - 7.6, 0, gz0, cx - GATE, GH, gz1); stop(w, cx + GATE, 0, gz0, cx + 7.6, GH, gz1); stop(w, cx - GATE, DH, gz0, cx + GATE, GH, gz1).navIgnore = true;
      for (const [f, hw, hh] of [[face('x', gz1, 1, cx - RHW), RHW, HR], [face('x', gz0, -1, cx - 7.6), 7.6, 5.3]]) { flat(B, f, 'fpBrick', 0, 0, hw - GATE, hh, 0); flat(B, f, 'fpBrick', hw + GATE, 0, hw * 2, hh, 0); flat(B, f, 'fpBrick', hw - GATE, DH, hw + GATE, hh, 0); for (const [p, q] of [[hw - GATE - 0.5, hw - GATE], [hw + GATE, hw + GATE + 0.5]]) bx(B, f, 'fpStone', p, 0, 0, q, DH, 0.14, mul(ONE, 1.03)); if (hh > DH + 0.5) bx(B, f, 'fpStone', hw - GATE - 0.7, DH, 0, hw + GATE + 0.7, DH + 0.5, 0.18, mul(ONE, 1.05)); for (const e of [-1, 1]) torch(w, f, hw + e * (GATE + 1.25), 3.1); }
      for (const [x0, n] of [[cx - GATE, 1], [cx + GATE, -1]]) flat(B, face('z', x0, n, gz0), 'fpStone', 0, 0, 3, DH, 0, mul(ONE, 0.8)); quad(B._grp('fpStone'), [[cx - GATE, DH, gz0], [cx + GATE, DH, gz0], [cx + GATE, DH, gz1], [cx - GATE, DH, gz1]], [0, -1, 0], [[0, 0], [2.7, 0], [2.7, 1.2], [0, 1.2]], mul(ONE, 0.6));
      const col = w.addCollider(cx - GATE, 0, gz0 + 1.2, cx + GATE, DH, gz1 - 0.6, { surf: 'wood' }); col.vis = true; col.noFire = true; const door = { x: cx, gate: GATE, dh: DH, z: (gz0 + gz1) / 2 + 0.3, col, k: 0, mesh: null, state: 'closed' }; col.follow = () => door.mesh;
      w.deferred.push((grp) => { const g = new THREE.Group(), b = new G.Batch(); doors(b, GATE, DH); b.build(w.mats, g, true, null); g.position.set(cx, 0, door.z); grp.add(g); door.mesh = g; }); w.slideDoor = door; w.bossGate = { x: cx, z0: gz0, z1: gz1, w: GATE * 2, pc: null, slide: door };
      const bX = cx - RHW - 6 + 0.95; return { nz, side: -1, stands: [-3.2, -1.2, 0.8].map((dz) => [bX, nz + dz]), heal: [bX, nz + 3.6] };
    },
    dress() {},
    text: { sub: '— 闘技場の中央へ —', icon: '⚔️', obj: '闘技場の中央へ進め' },
  });
  // the door to the ring: planks as thick as a hand, straps of iron, studs; both faces
  function doors(B, hw, h) { for (const n of [-1, 1]) { const f = face('x', n * 0.45, n, -hw); for (let i = 0; i < 10; i++) bx(B, f, 'fpPlank', i * hw / 5 + 0.012, 0, -0.45, (i + 1) * hw / 5 - 0.012, h, (i % 2) * 0.02, mul(ONE, 0.85 + 0.3 * hsh(i, n, 75)), 'b'); for (const y of [0.5, 1.9, 3.3, h - 0.5]) { bx(B, f, 'fpIron', 0, y - 0.11, 0, hw * 2, y + 0.11, 0.055, [1.2, 1.1, 1]); for (let i = 0; i < 10; i++) { const p = f.P((i + 0.5) * hw / 5, y, 0.06); B.geo('fpGold', bead(), M4(p[0], p[1], p[2], 0.06, 0.06, 0.05), { tint: [0.8, 0.75, 0.7] }); } } } }
  // (all of it flat, nothing one can catch a foot on: a round of stone let into the middle, its points, two rings of worn slabs with gaps in
  // them, the sand raked in circles between, dark places where men fell, the scores of chains dragged over it)
  function ringFloor(w, cx, cz) {
    const B = w.batch, UP1 = [0, 1, 0], at = (r, a) => [cx + Math.cos(a) * r, cz + Math.sin(a) * r], tile = (mk, r0, r1, a0, a1, y, k) => { const P4 = [at(r0, a0), at(r0, a1), at(r1, a1), at(r1, a0)]; quad(B._grp(mk), P4.map((p) => [p[0], y, p[1]]), UP1, P4.map((p) => [p[0] / 2.4, -p[1] / 2.4]), k); };
    const DK = [0.56, 0.53, 0.51], RD = [0.72, 0.34, 0.27], LT = [0.95, 0.93, 0.88], N = 48; for (let i = 0; i < N; i++) { const a = i / N * PI * 2, b = (i + 1) / N * PI * 2, j = (q) => 0.88 + 0.2 * hsh(i, q, 91); tile('fpInlay', 4.3, 5.0, a, b, 0.012, mul(DK, j(1))); tile('fpInlay', 2.0, 4.3, a, b, 0.012, mul(LT, j(2))); tile('fpInlay', 1.5, 2.0, a, b, 0.012, mul(RD, j(3))); tile('fpInlay', 0.001, 1.5, a, b, 0.012, mul(DK, j(4))); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2, big = i % 2 === 0, m = big ? 4.2 : 3.4, p = at(m, a), l = at(2.05, a - 0.17), r = at(2.05, a + 0.17); for (const [s, q] of [[l, 1], [r, 0.72]]) { const c = at(2.05, a), V4 = [s, p, c, c]; quad(B._grp('fpInlay'), V4.map((v) => [v[0], 0.016, v[1]]), UP1, V4.map((v) => [v[0] / 2.4, -v[1] / 2.4]), mul(big ? RD : DK, q)); } }
    for (const [r, wd, n, g] of [[14.2, 0.85, 56, 0.3], [22.6, 1.1, 84, 0.38]]) for (let i = 0; i < n; i++) { if (hsh(i, r, 92) < g) continue; const a = i / n * PI * 2, b = (i + 0.965) / n * PI * 2; tile('fpInlay', r, r + wd * (0.9 + 0.1 * hsh(i, r, 93)), a, b, 0.011, mul(i % 4 ? [0.82, 0.79, 0.74] : DK, 0.8 + 0.35 * hsh(i, r, 94))); }
    for (let q = 0; q < 26; q++) { const r = [5.7, 6.5, 7.3, 9.4, 10.3, 11.2, 12.2, 16.4, 17.5, 18.6, 19.8, 21.2, 25.2, 26.6][q % 14] + 0.3 * hsh(q, 1, 95), a0 = hsh(q, 2, 95) * 6.28, L = 0.7 + 1.5 * hsh(q, 3, 95), n = Math.max(4, Math.round(L * r / 1.3)); for (let i = 0; i < n; i++) tile('fpStain', r, r + 0.16 * Math.sin((i + 0.5) / n * PI), a0 + L * i / n, a0 + L * (i + 1) / n, 0.0085, [0.74, 0.70, 0.64]); }
    for (let q = 0; q < 15; q++) { const r = 6.5 + 21 * hsh(q, 4, 96), a = q * 2.4 + hsh(q, 5, 96), c = at(r, a), R = 0.7 + 1.3 * hsh(q, 6, 96), n = 11, pt = (i, k) => { const t = (i % n) / n * PI * 2, e = R * k * (0.7 + 0.5 * hsh(q, i % n, 97)); return [c[0] + Math.cos(t) * e * 1.3, c[1] + Math.sin(t) * e]; }; for (let i = 0; i < n; i++) { const A = pt(i, 1), C = pt(i + 1, 1), D = pt(i + 1, 0.55), E = pt(i, 0.55), edge = [0.95, 0.88, 0.84], core = [0.62, 0.36, 0.31]; quad(B._grp('fpStain'), [A, C, D, E].map((v) => [v[0], 0.0095, v[1]]), UP1, [A, C, D, E].map((v) => [v[0] / 4, -v[1] / 4]), [edge, edge, core, core]); quad(B._grp('fpStain'), [E, D, c, c].map((v) => [v[0], 0.0095, v[1]]), UP1, [E, D, c, c].map((v) => [v[0] / 4, -v[1] / 4]), core); } }
  }
  H.ARENA.fightpit = function (w, rng, RW, AD, cx) {
    ringFloor(w, FP.HALL.cx, FP.HALL.cz);
    const Q = FP.HALL; for (const [dx, dz] of Q.pillars) { const x = cx + dx, z = Q.cz + dz, B = w.batch; w.bossPillars.push(V(x, 0, z)); for (const [y, r, h] of [[0.2, 1.15, 0.4], [0.52, 0.98, 0.24], [Q.PH - 0.35, 0.95, 0.2], [Q.PH - 0.12, 1.15, 0.24]]) B.geo('fpStone', cyl(20), M4(x, y, z, r, h, r), { tint: [1.02, 1.02, 1.02] }); drumUp(B, x, 0.64, z, Q.PR, (Q.PH - 1.1)); B.geo('fpStone', cyl(20), M4(x, Q.PH - 0.8, z, Q.PR * 0.9, 1.0, Q.PR * 0.9), {}); for (const y of [2.6, 2.9]) B.geo('fpIron', cyl(20), M4(x, y, z, Q.PR * 1.02, 0.12, Q.PR * 1.02), {}); w.roundCollider(x, z, Q.PR, 0, Q.PH, { surf: 'stone' }).forEach((c) => { c.vis = true; c.noFire = true; }); fire(w, x, Q.PH, z, 1.1, false); w.skyCap(x - 1.1, Q.PH, z - 1.1, x + 1.1, z + 1.1); }
  };
  // (LG.boss in this field: the ring in place of the hall its guardian's name draws, and nothing of the shared dressing)
  for (const k of ['shop', 'room', 'boss']) {
    const f0 = LG[k]; if (!f0) continue;
    LG[k] = function (area, ...r) {
      if (!(G.Tex.biomeFor && G.Tex.biomeFor(area) === 'fightpit')) return f0.call(this, area, ...r); hooks();
      if (k !== 'boss' || (Array.isArray(r[1]) ? r[1][0] : r[1]) === 'sovereign') { const w = f0.call(this, area, ...r); if (w && w.batch) bake(w); return w; }
      const ad = H.arenaDressing, st = LG.bossStyle, fl = H.floors; H.arenaDressing = () => {}; H.floors = (w, a, b) => { mats(w); w._dressed = true; ground(w, 0, 0, a, b, [{ x: FP.HALL.cx, z: FP.HALL.cz, hx: FP.HALL.R, hz: FP.HALL.R, r: FP.HALL.R }]); }; LG.bossStyle = function () { return Object.assign({}, st.apply(this, arguments), { arena: 'fightpit' }); };
      try { const w = f0.call(this, area, ...r); if (w && w.batch) bake(w); return w; } finally { H.arenaDressing = ad; LG.bossStyle = st; H.floors = fl; }
    };
  }
  Object.assign(FP, { mats, bake, ground, face, chord, quad, bx, flat, hallWall, drum, stump, palus, arms, den, drape, rail, post, podium, UVM, SURF: Object.keys(SURF), along });
})();
