'use strict';
// The armour worn, on the figure (avatar.js): your own body seen from outside, the bodies of team-mates, the class screen's figure.
// Every slot (head, chest, legs, hands, feet) in every material (cloth, leather, scale, chain, plate) has a shape of its own, made
// once and shared by every figure wearing it: a hood, a padded coat, wrapped leggings; a leather cap, a jerkin, leg guards, gloves,
// boots; a helm and shirt of scales; a mail coif and hauberk; a bascinet, a breastplate, greaves, gauntlets, sabatons. Each is built
// on the figure's own body (its masses as gfx.js melts them) a little off it, bone by bone, so it moves with the joint it lies on.
// The material is the look (its texture, its colours, its shape); the rarity only coats it with a little of its colour (G.RARITY) -
// more in its dyed bindings - and no glow. A broken piece stays on, dull, scorched and torn, its rarity's colour gone.
// Where a slot is armoured, the class's own clothes on those bones are cut away (by the triangle, the shapes swapped for cut ones and
// put back as the figure is dressed again); the slots left bare keep the class's clothes. A helm comes with a head of its own, its
// face open: the eyes are never covered.
//   AL.code(equip) -> five letters (one per slot); AL.sync(J, equip or code): put it on (nothing done if nothing changed);
//   AL.strip(J) / AL.redress(J): off before the class dresses the figure again, on after (avatar.js AV.dress)
(function () {
  const AL = (G.ArmorLook = { stats: { tris: {}, ms: {} } });
  const SLOTS = ['head', 'chest', 'legs', 'hands', 'feet'], MATS = ['cloth', 'leather', 'scale', 'chain', 'plate'];
  const RARS = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
  const ABC = '-abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  AL.SLOTS = SLOTS; AL.MATS = MATS; AL.RARS = RARS;

  // ---- what is worn: a letter per slot ('-' bare), from the items in P.equip (or a code another player sent) ----
  const pieceOf = (it) => {
    if (!it || !it.id) return null;
    const d = G.ARMOR_BY_ID && G.ARMOR_BY_ID[it.id], m = d ? null : /^ar_[a-z]+_([a-z]+)_([a-z]+)/.exec(it.id);
    const mat = d ? d.mat : m && m[1], rar = d ? d.rarity : m && m[2];
    if (MATS.indexOf(mat) < 0) return null;
    return { mat, rar: RARS.indexOf(rar) >= 0 ? rar : 'common', broken: !!it.broken };
  };
  AL.code = (equip) => {
    let s = '';
    for (const sl of SLOTS) { const p = pieceOf(equip && equip[sl]); s += p ? ABC[1 + MATS.indexOf(p.mat) * 12 + RARS.indexOf(p.rar) * 2 + (p.broken ? 1 : 0)] : '-'; }
    return s;
  };
  AL.decode = (s) => SLOTS.map((sl, i) => {
    const k = ABC.indexOf(String(s || '')[i] || '-') - 1;
    return k < 0 || k >= 60 ? null : { slot: sl, mat: MATS[Math.floor(k / 12)], rar: RARS[Math.floor((k % 12) / 2)], broken: k % 2 === 1 };
  });
  // a code from a list of [slot, mat, rarity, broken] (the class screen's kit, the tests)
  AL.make = (list) => { const e = {}; for (const q of list || []) if (q) e[q[0]] = { id: 'ar_' + q[0] + '_' + q[1] + '_' + (q[2] || 'common'), broken: !!q[3] }; return AL.code(e); };
  // the armour a class starts its run with (meta.js kitOf), as a code
  AL.kitCode = (cls) => {
    try { const k = G.Meta && G.Meta.kitOf ? G.Meta.kitOf(cls) : null, e = {}; if (k) for (const id of k.armor || []) { const d = G.ARMOR_BY_ID[id]; if (d) e[d.slot] = { id }; } return AL.code(e); } catch (e) { return '-----'; }
  };

  // ---- the surfaces of the armour (baked like gfx.js's own: pale, the colour in the shapes' corners) ----
  if (G.GFX && G.GFX.EXSRC) {
    // riveted mail: rings four through one, each row leaning over the one below, the holes dark between them, rust in patches
    G.GFX.EXSRC.al_mail = [512, 1.25, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 P = vec2(18., 32.), p = uv * P; float k = P.x / P.y, hb = 0., wire = 0., idv = 0.;
  for (int dy = -2; dy <= 2; dy++) for (int dx = -1; dx <= 1; dx++) {
    float r = floor(p.y) + float(dy), off = mod(r, 2.) * .5, c = floor(p.x - off) + float(dx);
    vec2 q = vec2(p.x - (c + off + .5), (p.y - (r + .5)) * k);
    float d = abs(length(q) - .47), w = .125;
    if (d < w) {
      float prof = sqrt(1. - d * d / (w * w)), lean = .6 + .4 * clamp((mod(r, 2.) < .5 ? q.x : -q.x) / .47, -1., 1.);
      float id = hash12(vec2(mod(c, P.x), mod(r, P.y)) + 3.7), hh = prof * lean * (.88 + .12 * id) + .02 * prof;
      if (hh > hb) { hb = hh; wire = prof; idv = id; }
    }
  }
  float n1 = fbm(uv, 4., 2.), n2 = vnoise(uv * 140., 140., 4.), on = step(.0001, hb), rust = smoothstep(.56, .82, fbm(uv, 6., 7.)) * (1. - wire * .5);
  h = .12 + hb * .75;
  vec3 st = vec3(.66 + (idv - .5) * .14 + (n1 - .5) * .12) * (.5 + .5 * wire);
  st = mix(st, vec3(.34, .21, .13), rust * .55);
  col = S(mix(vec3(.03, .027, .025), st, on));
  rough = mix(1., .32 + (n2 - .5) * .18 + (n1 - .5) * .16 + (1. - wire) * .22 + rust * .35, on);
  metal = on * (1. - rust * .6);
}`];
    // scales: rows of rounded iron-bronze scales, each row lying over the one below, a ridge down each, a rivet at its head, the
    // feet worn bright, tarnish in patches
    G.GFX.EXSRC.al_scale = [512, 1.1, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 P = vec2(8., 10.), p = uv * P; float best = -1e9, idv = 0., ed = 0., qy = 0., qx = 0.;
  for (int dy = -1; dy <= 0; dy++) for (int dx = -1; dx <= 1; dx++) {
    float r = floor(p.y) + float(dy), off = mod(r, 2.) * .5, c = floor(p.x - off) + float(dx);
    vec2 q = vec2(p.x - (c + off + .5), p.y - r);
    if (q.y < 0. || q.y > 1.42) continue;
    float hw = .53 * (q.y < .92 ? 1. : sqrt(max(0., 1. - (q.y - .92) * (q.y - .92) / .25)));
    float e = hw - abs(q.x); if (e <= 0.) continue;
    float pri = -r * 4. + (mod(c, 2.) < .5 ? .5 : 0.);
    if (pri > best) { best = pri; idv = hash12(vec2(mod(c, P.x), mod(r, P.y)) + 1.3); ed = e; qy = q.y; qx = q.x; }
  }
  float t = clamp(qy / 1.42, 0., 1.), ridge = 1. - smoothstep(0., .5, abs(qx)), bev = smoothstep(0., .07, ed);
  float rv = 1. - smoothstep(.045, .075, length(vec2(qx, qy - .62)));
  h = .16 + .5 * t + .07 * ridge * t + .1 * bev + rv * .12;
  float n1 = fbm(uv, 5., 3.), n2 = vnoise(uv * 160., 160., 8.), pat = smoothstep(.5, .85, fbm(uv, 4., 5.));
  vec3 c = vec3(.62, .61, .54) * (.8 + (idv - .5) * .32 + (n1 - .5) * .14);
  c = mix(c, vec3(.3, .28, .22), pat * .45);
  c *= .62 + .38 * bev; c += (1. - bev) * .14 * t;
  c = mix(c, vec3(.5, .5, .4), rv * .6);
  col = S(c); rough = .4 + (n2 - .5) * .16 + pat * .25 + (1. - t) * .12; metal = 1.;
}`];
    // a padded coat's quilting: channels stitched down it, puffed between the seams, a close weave, dirt in patches
    G.GFX.EXSRC.al_quilt = [512, 0.9, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float x = uv.x * 6., f = fract(x), puff = sin(f * 3.14159), seam = smoothstep(.06, .0, min(f, 1. - f));
  float st = step(.5, fract(uv.y * 72.)) * seam;
  float n = 96.; vec2 p = uv * n; float wa = sin(p.x * 6.2831853) * .5 + .5, we = sin(p.y * 6.2831853) * .5 + .5, over = step(.5, fract((floor(p.x) + floor(p.y)) * .5)), w = mix(wa, we, over);
  float n1 = fbm(uv, 4., 2.), n2 = vnoise(uv * 200., 200., 5.), dirt = smoothstep(.5, .85, fbm(uv, 3., 9.)), wr = fbm(uv, 12., 6.);
  h = .3 + pow(puff, .6) * .45 + w * .06 + (wr - .5) * .1 - st * .05;
  col = S(vec3(.72 + (n1 - .5) * .14 + (w - .5) * .08 + (n2 - .5) * .04) * (1. - seam * .3 + st * .2) * (1. - dirt * .16));
  rough = 1.; metal = 0.;
}`];
  }

  // ---- small helpers ----
  const TAU = Math.PI * 2, V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const ksm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ktab = (T, x) => {
    const n = T.length; if (x <= T[0][0]) return T[0][1]; if (x >= T[n - 1][0]) return T[n - 1][1];
    let i = 1; while (x > T[i][0]) i++;
    const a = T[i - 1], b = T[i], t = (x - a[0]) / (b[0] - a[0]), s = t * t * (3 - 2 * t);
    return a[1] + (b[1] - a[1]) * s;
  };
  const hsh = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
  const nz = (x, y, z) => Math.sin(x * 37.1 + Math.sin(y * 23.3) * 1.7) * Math.sin(y * 41.7 + Math.sin(z * 29.1) * 1.3) * Math.sin(z * 33.3 + Math.sin(x * 27.9) * 1.5);
  const nz2 = (x, y, z) => 0.6 * nz(x, y, z) + 0.4 * nz(x * 2.3 + 1.1, y * 2.1 + 0.7, z * 2.6 + 0.3);
  // a rolled edge: the bead a plate's edge is turned into (d: metres from the edge)
  const bead = (d, h, w) => (h || 0.0042) * Math.exp(-Math.pow((d - (w || 0.0055)) / 0.0032, 2)) - 0.0012 * Math.exp(-Math.pow((d - (w || 0.0055) - 0.0085) / 0.004, 2));
  const kc = () => G.avatar.KC;
  // a function of one number kept by its value (a rim's elevation, asked again and again while a sheet is made)
  const memo1 = (fn) => { const M = new Map(); return (a) => { const k = Math.round(a * 1e5); let v = M.get(k); if (v === undefined) { v = fn(a); M.set(k, v); } return v; }; };

  // ---- colours (linear), each as worn in the field: dyed unevenly, faded, dirty toward a hem; leather darker at its edges; metal with
  // grime in its hollows and rust in patches ----
  const CC = (h) => new THREE.Color(h), arr = (c, k) => [c.r * (k === undefined ? 1 : k), c.g * (k === undefined ? 1 : k), c.b * (k === undefined ? 1 : k)];
  const COL = {
    linen: CC(0x8e8068), wool: CC(0x5e4e3c), woolD: CC(0x3a3028), quilt: CC(0x7c705c), wrap: CC(0x6e6250), mud: CC(0x3a3026), fade: CC(0x8a8478),
    lea: CC(0x56402c), leaD: CC(0x30231a), leaL: CC(0x725436), hide: CC(0x4a3826),
    steel: CC(0x5c6065), steelD: CC(0x43474c), iron: CC(0x3c3d40), mail: CC(0x8c9096), scale: CC(0x80807a), brass: CC(0x86693c), rust: CC(0x553624), grime: CC(0x221e1b),
    trim: CC(0xaaa292), cord: CC(0x7a6c52),
  };
  const _c = new THREE.Color();
  const clc = (p, n, base, hem, k) => {
    const n1 = nz2(p.x * 5 + 0.7, p.y * 4 + 2.1, p.z * 5 + 1.3), n2 = nz(p.x * 23, p.y * 19 + 1, p.z * 21 + 3);
    _c.copy(base).multiplyScalar(0.9 + 0.16 * n1 + 0.05 * n2).lerp(COL.fade, Math.max(0, n.y) * 0.12);
    if (hem) _c.lerp(COL.mud, Math.min(0.7, hem * (0.7 + 0.35 * n1)));
    return arr(_c, k);
  };
  const lec = (p, de, base, k) => {
    const n1 = nz2(p.x * 7 + 0.3, p.y * 7 + 1.1, p.z * 7 + 2.3), n2 = nz(p.x * 31, p.y * 29 + 1, p.z * 27 + 3);
    _c.copy(base || COL.lea).multiplyScalar(0.88 + 0.2 * n1 + 0.06 * n2);
    if (de !== undefined) _c.lerp(COL.leaD, (1 - ksm(0, 0.012, de)) * 0.55);
    return arr(_c, k);
  };
  const stc = (p, de, base, k) => {
    const n1 = nz2(p.x * 6 + 3.1, p.y * 6 + 1.7, p.z * 6 + 0.3), n2 = nz(p.x * 37 + 1, p.y * 31 + 0.5, p.z * 29 + 2);
    const r = Math.min(0.35, Math.max(0, n1 - 0.5) * 1.1 + (de < 0.01 ? (1 - de / 0.01) * 0.22 : 0) * (0.4 + 0.6 * n2));
    const g = Math.min(0.45, 0.05 + 0.06 * n2 + (de > 0.006 && de < 0.02 ? 0.12 : 0));
    _c.copy(base || COL.steel).lerp(COL.rust, r).lerp(COL.grime, g); return arr(_c, k);
  };

  // ---- the body the pieces are shaped on: the figure's masses (avatar.js buildFigure) as gfx.js melts them, a little rounder ----
  let BODYFN = null, HEADFN = null;
  // the trunk and the hips, in the body's (pelvis's) frame
  const bodyFn = () => BODYFN || (BODYFN = (() => {
    const S = G.GFX.S, k = 0.06;
    return (x, y, z) => {
      let d = S.ell(x, y, z, 0, -0.02, 0, 0.178, 0.15, 0.128);
      const yc = y - 0.12;
      d = S.smin(d, S.ell(x, yc, z, 0, 0.25, 0, 0.15, 0.28, 0.1), k);
      d = S.smin(d, S.ell(x, yc, z, 0, 0.33, 0.005, 0.2, 0.2, 0.125), k);
      d = S.smin(d, S.ell(x, yc, z, 0, 0.12, 0.01, 0.16, 0.16, 0.11), k);
      d = S.smin(d, S.ell(x, yc, z, 0, 0.5, -0.01, 0.16, 0.07, 0.09), k);
      for (const s of [-1, 1]) d = S.smin(d, S.ell(x, yc, z, s * 0.215, 0.47, 0, 0.085, 0.075, 0.09), k);
      d = S.smin(d, S.cap(x, yc, z, 0, 0.5, 0.005, 0, 0.66, 0.005, 0.05), k);
      return d;
    };
  })());
  // the head every piece of the head is shaped on (the faces worn under a helm all have its breadth: AL faces below)
  const FACE0 = { cw: 0.084, ck: 0.96, jaw: 0.98, jw: 0.018, chin: 1.0, br: 1.1, nl: 1.0, nw: 0.9, lp: 0.84, hol: 0.8, op: 0.0005, ol: 0.0034, cell: 0.0044 };
  const headFn = () => HEADFN || (HEADFN = (() => {
    const S = G.GFX.S, f = G.avatar.B.faceFnB(FACE0);
    // (the ears and the nose under a smoother skin: cloth and mail lie over them, not into them)
    return (x, y, z) => S.smin(f(x, y, z), S.ell(x, y, z, 0, 0.135, -0.014, 0.098, 0.112, 0.118), 0.03);
  })());

  // where a ray from c leaves fn, on a table of azimuth a (0: ahead, +pi/2: +x) by elevation e; read back smoothly (Catmull-Rom).
  // The surface itself is found once (each ray starting a little inside where the one beside it left); one off metres out of it is
  // found from there by a short walk outwards
  // found from there by a few secant steps (the slope there known), walked to only where those do not settle
  const BASES = new Map();
  function wrapT(fn, c, off, e0, e1, na, ne) {
    const NA = na + 1, T = new Float32Array(NA * (ne + 1)), d = V3(), bk = [c.x, c.y, c.z, e0, e1, na, ne].join(',');
    let BF = BASES.get(fn); if (!BF) BASES.set(fn, (BF = {}));
    const B0 = BF[bk], base = !B0, S0 = base ? new Float32Array(NA * (ne + 1)) : null;
    for (let j = 0; j <= ne; j++) {
      let prev = -1;
      for (let i = 0; i <= na; i++) {
        const a = -Math.PI + TAU * i / na, e = e0 + (e1 - e0) * j / ne, q = j * NA + i; d.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
        const o = base ? 0 : off, F = (t) => fn(c.x + d.x * t, c.y + d.y * t, c.z + d.z * t) - o;
        if (!base) {
          // (from the surface, -off there, along its slope; then the secant between the last two)
          let t0 = B0.r[q], f0 = -off, t1 = t0 + off / Math.max(0.2, B0.s[q]), f1 = F(t1), ok = false;
          for (let k = 0; k < 4; k++) { if (Math.abs(f1) < 2e-5) { ok = true; break; } const t2 = t1 - f1 * (t1 - t0) / (f1 - f0 || 1e-9); t0 = t1; f0 = f1; t1 = t2; f1 = F(t1); }
          if (ok || Math.abs(f1) < 2e-5) { T[q] = t1; continue; }
        }
        const st = base ? 0.004 : 0.0025;
        let t = base ? (prev > 0 ? Math.max(0.005, prev - 0.03) : 0.005) : B0.r[q];
        if (base && t > 0.005 && F(t) >= 0) t = 0.005;
        while (t < 0.7 && F(t) < 0) t += st;
        let lo = Math.max(0, t - st), hi = t; for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; if (F(m) < 0) lo = m; else hi = m; }
        T[q] = prev = hi;
        if (base) S0[q] = (F(hi + 0.002) - F(hi - 0.002)) / 0.004;
      }
    }
    if (base) { BF[bk] = { r: T, s: S0 }; if (off) return wrapT(fn, c, off, e0, e1, na, ne); }
    const cr = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
    const at = (i, j) => T[clamp(j, 0, ne) * NA + (((i % na) + na) % na)];
    const r = (a, e) => {
      const x = (((a + Math.PI) / TAU) % 1 + 1) % 1 * na, y = clamp((e - e0) / (e1 - e0), 0, 1) * ne, i = Math.floor(x), j = Math.min(ne - 1, Math.floor(y)), tx = x - i, ty = y - j;
      const row = (jj) => cr(at(i - 1, jj), at(i, jj), at(i + 1, jj), at(i + 2, jj), tx);
      return cr(row(j - 1), row(j), row(j + 1), row(j + 2), ty);
    };
    const dir = (a, e) => V3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
    const pt = (a, e, add) => dir(a, e).multiplyScalar(r(a, e) + (add || 0)).add(c);
    // the elevation at azimuth a where g(point) crosses 0 (g rising with e), between lo and hi
    const solve = (a, g, lo, hi) => { for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (g(pt(a, m)) < 0) lo = m; else hi = m; } return (lo + hi) / 2; };
    return { r, pt, dir, solve, c };
  }
  const WR = {};
  // the trunk's surface, off metres out, in the chest's frame (the pelvis below it as it stands)
  let TRUNKFN = null;
  const trunkFn = () => TRUNKFN || (TRUNKFN = ((f) => (x, y, z) => f(x, y + 0.12, z))(bodyFn()));
  const trunkW = (off) => WR['t' + off] || (WR['t' + off] = wrapT(trunkFn(), V3(0, 0.3, 0), off, -1.5, 1.5, 72, 72));
  // the hips' surface, in the pelvis's frame
  const hipsW = (off) => WR['h' + off] || (WR['h' + off] = wrapT(bodyFn(), V3(0, 0.12, 0), off, -1.45, 0.6, 72, 48));
  const headW = (off) => WR['H' + off] || (WR['H' + off] = wrapT(headFn(), V3(0, 0.125, -0.012), off, -1.5, 1.57, 64, 64));

  // a garment round the trunk (chest frame): from a hem at height yHem (a table by azimuth, or one height) up to a neck ring rNeck
  // across; f(u, v) and the azimuth / elevation tables used
  function trunkSheet(W, yHem, rNeck, disp) {
    const N = 96, eb = [], et = [];
    for (let i = 0; i <= N; i++) {
      const a = -Math.PI + TAU * i / N, yh = typeof yHem === 'function' ? yHem(a) : yHem;
      eb.push(W.solve(a, (p) => p.y - yh, -1.5, 0.6));
      et.push(W.solve(a, (p) => 1 - Math.hypot(p.x, p.z - 0.005) / rNeck, 0.3, 1.5));
    }
    const lerpT = (T, a) => { const x = (a + Math.PI) / TAU * N, i = clamp(Math.floor(x), 0, N - 1), t = x - i; return T[i] + (T[i + 1] - T[i]) * t; };
    return (u, v) => {
      const a = (u - 0.5) * TAU, e0 = lerpT(eb, a), e1 = lerpT(et, a), e = e0 + (e1 - e0) * v, p = W.pt(a, e, disp ? disp(a, e, u, v) : 0);
      return [p.x, p.y, p.z];
    };
  }

  // ---- the builder: the parts of one piece, by bone and by role (what material they are) ----
  // bones: H head, C chest, B pelvis, S upper arm, E forearm, N hand, T thigh, K shin (the limbs built for the +x side, drawn mirrored
  // on the other). Roles: cloth, quilt, lea, mail, scale, steel, fit (small metal fittings), trim (dyed bindings), pad (the class's
  // colour under it all)
  function builder() {
    const parts = [];
    const add = (bone, role, geo, m4) => { if (geo && geo.attributes.position.count) parts.push({ bone, role, geo, m4: m4 || null }); return geo; };
    // a sheet facing away from c (its u turned over if it faced in)
    const sheet = (bone, role, f, o) => {
      const KC = kc();
      if (o.c) {
        const A = KC.at(f, 0.5, o.cv === undefined ? 0.5 : o.cv);
        if (A.n.dot(A.p.clone().sub(o.c)) < 0) {
          const g = f, col = o.col, hole = o.hole; f = (u, v) => g(1 - u, v);
          o = Object.assign({}, o, { us: o.us ? o.us.map((u) => 1 - u).reverse() : undefined, col: col && ((u, v, p, n) => col(1 - u, v, p, n)), hole: hole && ((u, v) => hole(1 - u, v)), edges: o.edges && Object.assign({}, o.edges, { u0: o.edges.u1, u1: o.edges.u0 }) });
        }
      }
      return add(bone, role, KC.sheet(f, o));
    };
    // (the path asked once at four points a segment and read between them: a band asks it some fifteen times a vertex)
    const memoPath = (path, m) => {
      const S = []; for (let i = 0; i <= m; i++) S.push(path(i / m));
      return (t) => { const x = clamp(t, 0, 1) * m, i = Math.min(m - 1, Math.floor(x)), f = x - i, a = S[i], c = S[i + 1]; return { p: a.p.clone().lerp(c.p, f), n: a.n.clone().lerp(c.n, f).normalize() }; };
    };
    const band = (bone, role, path, w, th, n, o) => add(bone, role, kc().band(memoPath(path, Math.max(16, n * 4)), w, th, n, o || {}));
    const _q = new THREE.Quaternion(), UP = V3(0, 1, 0);
    const putM = (p, n, sx, sy, sz) => { _q.setFromUnitVectors(UP, n.clone().normalize()); return new THREE.Matrix4().compose(p, _q, V3(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz)); };
    const placeM = (p, n, d, sx, sy, sz) => { const Y = n.clone().normalize(), X = d.clone().addScaledVector(Y, -d.dot(Y)).normalize(), Z = V3().crossVectors(X, Y); return new THREE.Matrix4().makeBasis(X, Y, Z).scale(V3(sx, sy, sz)).setPosition(p); };
    const GEO = {};
    const tinted = (k, mk, col) => { const kk = k + col.join(','); return GEO[kk] || (GEO[kk] = kc().tint(mk(), col)); };
    // a rivet's dome on a surface point A ({ p, n }), r across and h high, lifted lift off it
    const stud = (bone, role, A, r, h, col, lift) => add(bone, role, tinted('rv', () => kc().rivet(), col || arr(COL.brass)), putM(A.p.clone().addScaledVector(A.n, lift || 0), A.n, r, h, r));
    // a small rounded block laid on a surface: its y along n, its x along d
    const block = (bone, role, p, n, d, sx, sy, sz, col) => add(bone, role, tinted('bx', () => (G.Props.PG.rbox || G.Props.PG.box).clone(), col), placeM(p, n, d, sx, sy, sz));
    // a lathe (pts [[r, y]], its axis y) placed by m4
    const lathe = (bone, role, pts, seg, col, m4) => add(bone, role, kc().tint(new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(q[0], q[1])), seg || 12), col), m4);
    return { parts, add, sheet, band, stud, block, lathe, putM, placeM };
  }

  // ---- shared shapes of the limbs (in their bones' frames, the +x side) ----
  // a tube round a limb: y0..y1 (v 0..1), radii rx(v), rz(v) (front +z, back -z: rzb), its middle cz
  const tubeF = (y0, y1, rx, rzf, rzb, cz, disp) => (u, v) => {
    const a = (u - 0.5) * TAU, y = y0 + (y1 - y0) * v, s = Math.sin(a), c = Math.cos(a), d = disp ? disp(a, v, y) : 0;
    return [(rx(v) + d) * s, y, (cz || 0) + ((c >= 0 ? rzf(v) : rzb ? rzb(v) : rzf(v)) + d) * c];
  };
  const K0 = (k) => () => k;
  // a cap: points about the axis ax from C0, R [across, along], the cap's edge tm (radians) from the axis
  const capF = (C0, ax, R, tm, dp) => {
    const A0 = ax.clone().normalize(), B0 = V3(0, 1, 0).cross(A0); if (B0.lengthSq() < 0.01) B0.set(1, 0, 0); B0.normalize(); const C1 = V3().crossVectors(A0, B0);
    return (u, v) => {
      const ps = -u * TAU, th = 0.015 + v * (tm - 0.015), b = (dp ? dp(v, ps) : 0) + bead((1 - v) * tm * R[1], 0.0034, 0.0045), ca = Math.cos(th) * (R[0] + b), sa = Math.sin(th) * (R[1] + b), cp = Math.cos(ps), sp = Math.sin(ps);
      return [C0.x + A0.x * ca + (B0.x * cp + C1.x * sp) * sa, C0.y + A0.y * ca + (B0.y * cp + C1.y * sp) * sa, C0.z + A0.z * ca + (B0.z * cp + C1.z * sp) * sa];
    };
  };
  // the sleeve of a coat or a shirt over the upper arm (sh frame): one sheet from a round shoulder down to y1, R at the shoulder
  const sleeveF = (R, rEnd, y1, cx, disp) => (u, v) => {
    const a = (u - 0.5) * TAU, yTop = -0.035 + R, y = yTop + (y1 - yTop) * Math.pow(v, 0.85);
    const dy = y + 0.035, rs = dy > 0 ? Math.sqrt(Math.max(0, R * R - dy * dy)) : 0, rt = ktab([[-0.05, R * 0.98], [-0.12, (R + rEnd) * 0.52], [y1, rEnd]], y);
    const r = (dy > 0 ? rs : rt) + (disp ? disp(a, v, y) : 0);
    return [cx + r * Math.sin(a) * (1 + 0.04 * Math.sin(a)), y, r * Math.cos(a) * 1.04];
  };
  // the open end of a sleeve or a bracer closed round the arm in it: its dark lining, turned in from the edge (rx, rz) to the arm (r1)
  const lining = (b, bone, role, y, rx, rz, cx, cz, r1, col) => b.sheet(bone, role, (u, v) => { const a = (u - 0.5) * TAU, k = 1 - v; return [cx + (r1 * v + rx * k) * Math.sin(a), y + 0.004 + 0.014 * v, cz + (r1 * v + rz * k) * Math.cos(a)]; }, { nu: 24, nv: 2, closedU: true, th: 0.002, tile: [0.12, 0.12], c: V3(cx, y + 0.3, cz), col: (u, v) => arr(col, 0.5 - 0.35 * v) });
  // the same under the lames on the outside of an arm: as far round as they go
  const under = (b, a, r0, r1, y, cx) => b.sheet('S', 'lea', (u, v) => { const ph = (u - 0.5) * 2 * a, r = r0 + (r1 - r0) * v; return [cx + r * Math.cos(ph), y + 0.012 * v, r * 1.04 * Math.sin(ph)]; }, { nu: 18, nv: 2, th: 0.002, tile: [0.12, 0.12], c: V3(cx, y + 0.3, 0), col: (u, v) => arr(COL.grime, 0.6 - 0.35 * v) });
  // a curtain round a thigh (hip frame): from a0 to a1 (0 ahead, pi/2 out), y0 down to y1, r0 to r1
  const skirtF = (a0, a1, y0, y1, r0, r1, disp) => (u, v) => {
    const a = a0 + (a1 - a0) * u, y = y0 + (y1 - y0) * v, r = r0 + (r1 - r0) * Math.pow(v, 0.8) + (disp ? disp(a, v) : 0);
    return [r * Math.sin(a) - 0.012, y, 0.004 + r * Math.cos(a)];
  };

  // =====================================================================================================================
  // ---- the pieces. Each P[slot][mat](b) lays its parts into the builder ----
  const P = { head: {}, chest: {}, legs: {}, hands: {}, feet: {} };
  const HC = V3(0, 0.125, -0.012), TC = V3(0, 0.3, 0);
  // the face's opening in a hood or a coif: an oval from just above the brows to under the chin, cheek to cheek
  const faceHole = (p, sx, top, bot) => p.z > 0.015 && Math.pow(p.x / sx, 2) + Math.pow((p.y - (top + bot) / 2) / ((top - bot) / 2), 2) < 1;
  // a point of a wrapped head surface W lying at (x, y) in front of the face
  const headAt = (W, x, y, add) => { let z = 0.09; let p = null; for (let k = 0; k < 6; k++) { const d = V3(x, y, z).sub(W.c), a = Math.atan2(d.x, d.z), e = Math.atan2(d.y, Math.hypot(d.x, d.z)); p = W.pt(a, e, add || 0); z = p.z; } return p; };
  const headN = (W, p) => p.clone().sub(W.c).normalize();
  // the band round a face's opening (sx, top, bot), on the surface W
  const faceRim = (b, role, W, sx, top, bot, w, th, col, lift) => b.band('H', role, (t) => {
    const th2 = (t - 0.25) * TAU, x = sx * Math.cos(th2) * 1.0, y = (top + bot) / 2 + (top - bot) / 2 * Math.sin(th2), p = headAt(W, x * 1.02, y, lift || 0.003);
    return { p, n: headN(W, p) };
  }, w, th, 72, { us: [0, 0.2, 0.5, 0.8, 1], crown: 0.0015, col });

  // ======== HEAD ========
  // cloth: a wool hood, its back drawn into a short point, the face's opening rolled and bound; a short cape over the shoulders
  P.head.cloth = (b) => {
    const W = headW(0.014), sx = 0.074, top = 0.178, bot = 0.004;
    const disp = (a, e) => 0.03 * Math.exp(-Math.pow((Math.abs(a) - Math.PI) / 0.5, 2) - Math.pow((e - 0.75) / 0.45, 2)) + 0.004 * Math.sin(a * 7 + e * 3) * ksm(-0.2, -0.9, e);
    const f = (u, v) => { const a = (u - 0.5) * TAU, e = -1.3 + v * 2.85, p = W.pt(a, e, disp(a, e)); return [p.x, p.y, p.z]; };
    b.sheet('H', 'cloth', f, { nu: 60, vs: KC_ends(44, 0.3, 'lo'), closedU: true, th: 0.004, inner: 'full', inCol: 0.5, tile: [0.07, 0.07], c: HC, cv: 0.6,
      hole: (u, v) => { const q = f(u, v); return faceHole(V3(q[0], q[1], q[2]), sx, top, bot); },
      col: (u, v, p, n) => clc(p, n, COL.wool, 0, 1 - 0.25 * ksm(0.15, 0, v)) });
    faceRim(b, 'trim', W, sx, top, bot, 0.022, 0.004, () => arr(COL.trim, 0.85));
    capeOf(b, 'cloth', 0.026, (u, v, p, n) => clc(p, n, COL.wool, ksm(0.7, 1, v) * 0.5), 0.07, 'trim');
  };
  // the short cape (chest frame) of a hood or a coif: from round the neck down over the shoulders' tops
  function capeOf(b, role, off, col, tile, hemRole) {
    const W = trunkW(off), yH = (a) => 0.43 + 0.1 * Math.pow(Math.abs(Math.sin(a)), 1.5) - 0.012 * Math.cos(a);
    const f0 = trunkSheet(W, yH, 0.1), f = (u, v) => { const p = f0(u, 1 - v), k = 1 + 0.004 * Math.sin(u * TAU * 9) * v; return [p[0] * k, p[1], p[2] * k]; };
    b.sheet('C', role, f, { nu: 64, nv: 12, closedU: true, th: 0.004, inner: 'full', inCol: 0.5, tile: [tile, tile], c: TC, col });
    if (hemRole) b.band('C', hemRole, (t) => { const A = kc().at(f, t, 0.985); return { p: A.p, n: A.n }; }, 0.016, 0.0035, 96, { col: hemRole === 'trim' ? () => arr(COL.trim, 0.8) : (u, v, p) => lec(p, 0.01, COL.leaD) });
  }
  // leather: a cap of six panels stitched up to a knot at the crown, a brow band, flaps over the ears tied under the chin
  P.head.leather = (b) => {
    // (the rim: over the brows ahead, up over the ears, down behind into a flap over the nape that stands a little off the neck)
    const rimB = (a) => { const s = Math.abs(a); return s < 0.7 ? 0.176 : s < 1.6 ? 0.176 - 0.03 * ksm(0.7, 1.4, s) : 0.146 - 0.07 * ksm(1.6, 2.6, s); };
    const W = headW(0.01), rimY = (a) => { const s = Math.abs(a); return s < 1.6 ? rimB(a) : 0.146 - 0.17 * ksm(1.75, 2.75, s); };
    const seam = (a) => { const k = (a / (Math.PI / 3)) % 1, d = Math.min(Math.abs(k - 0.5), 1 - Math.abs(k - 0.5)); return 0.5 - d; };
    const disp = (a, e) => 0.0022 * Math.exp(-Math.pow(seam(a + Math.PI / 6) / 0.035, 2)) * ksm(0.1, 0.5, e) + 0.002 + 0.016 * ksm(-0.3, -1.0, e) * ksm(1.9, 2.6, Math.abs(a));
    const eR = memo1((a) => W.solve(a, (p) => p.y - rimY(a), -1.3, 1.2)), eB = memo1((a) => W.solve(a, (p) => p.y - rimB(a), -1.3, 1.2));
    const f = (u, v) => { const a = (u - 0.5) * TAU, e0 = eR(a), e = e0 + (1.565 - e0) * v, p = W.pt(a, e, disp(a, e)); return [p.x, p.y, p.z]; };
    b.sheet('H', 'lea', f, { nu: 64, vs: KC_ends(26, 0.5, 'lo'), closedU: true, th: 0.003, rim: 0.006, tile: [0.12, 0.12], c: HC,
      col: (u, v, p) => { const a = (u - 0.5) * TAU, s = Math.exp(-Math.pow(seam(a + Math.PI / 6) / 0.03, 2)); return lec(p, v * 0.1, COL.lea, 1 - 0.35 * s); } });
    b.band('H', 'cloth', (t) => { const A = kc().at(f, t, 0.004); return { p: A.p, n: A.n }; }, 0.008, 0.004, 96, { col: () => arr(COL.linen, 0.8) });
    // the brow band
    b.band('H', 'lea', (t) => { const a = (t - 0.5) * TAU, e = eB(a) + 0.07, p = W.pt(a, e, 0.004 + disp(a, e) - 0.002); return { p, n: W.dir(a, e) }; }, 0.024, 0.0035, 80, { us: [0, 0.15, 0.5, 0.85, 1], crown: 0.001, col: (u, v, p) => lec(p, Math.abs(u - 0.5) > 0.38 ? 0 : 0.02, COL.leaD, 1.1) });
    // the ear flaps (+x and -x), over the ears down past the jaw, lined with wool at their edges
    for (const s of [-1, 1]) {
      const fl = (u, v) => { const a = s * (1.05 + u * 1.05), y = 0.16 - v * 0.12 - 0.02 * Math.pow(Math.abs(u - 0.45) * 2, 2) * v, d = V3(Math.sin(a), 0, Math.cos(a)), e = Math.atan2(y - W.c.y, 0.1), p = W.pt(a, e, 0.012 + 0.006 * v); return [p.x, p.y, p.z]; };
      b.sheet('H', 'lea', fl, { nu: 10, nv: 8, th: 0.003, rim: 0.005, tile: [0.12, 0.12], c: HC, col: (u, v, p) => lec(p, Math.min(u, 1 - u, 1 - v) * 0.1, COL.hide) });
      b.band('H', 'cloth', (t) => { const A = kc().at(fl, t, 0.99); return { p: A.p, n: A.n }; }, 0.01, 0.004, 14, { col: () => arr(COL.linen, 0.9) });
    }
    // the chin strap, under the jaw from flap to flap, a small iron buckle
    const strap = (t) => { const s = 2 * t - 1, x = s * 0.088, y = 0.042 - 0.045 * (1 - s * s), z = 0.012 + 0.052 * (1 - s * s), p = headAt(W, x, y, 0.004); p.z = Math.max(p.z * 0.25 + z * 0.75, z); return { p, n: V3(x * 6, -1, (z - 0.02) * 6).normalize() }; };
    b.band('H', 'lea', strap, 0.012, 0.0025, 24, { col: () => arr(COL.leaD, 1.1) });
    { const A = strap(0.2); b.block('H', 'fit', A.p, A.n, V3(1, 0, 0), 0.016, 0.004, 0.012, arr(COL.iron)); }
    { const A = kc().at(f, 0.5, 1); b.stud('H', 'lea', { p: A.p, n: V3(0, 1, 0) }, 0.012, 0.007, lec(A.p, 0.05, COL.leaD)); }
  };
  // scale: a helm of four iron plates on a frame of riveted bronze bands, a nasal, a point at the crown; a curtain of scales from its
  // rim round the sides and the back of the head, over the neck
  P.head.scale = (b) => {
    const W = headW(0.014), cone = (e) => 0.026 * ksm(0.6, 1.57, e) * ksm(0.6, 1.57, e);
    const rimY = (a) => 0.168 - 0.016 * ksm(0.8, 2.6, Math.abs(a));
    const eR = memo1((a) => W.solve(a, (p) => p.y - rimY(a), -1.0, 1.2));
    const f = (u, v) => { const a = (u - 0.5) * TAU, e0 = eR(a), e = e0 + (1.568 - e0) * v, p = W.pt(a, e, 0.004 + cone(e) + 0.008 * Math.pow(Math.max(0, Math.cos(e)), 2) * 0.3); return [p.x, p.y, p.z]; };
    b.sheet('H', 'steel', f, { nu: 64, vs: KC_ends(24, 0.4, 'lo'), closedU: true, th: 0.0025, rim: 0.006, tile: [0.3, 0.3], c: HC, col: (u, v, p) => stc(p, v * 0.12, COL.steelD) });
    // the frame: the brow band round its rim, four bands up to the crown, rivets along them; the finial
    const at = (a, v, add) => { const A = kc().at(f, a / TAU + 0.5, v); A.p.addScaledVector(A.n, add || 0); return A; };
    b.band('H', 'fit', (t) => { const A = at((t - 0.5) * TAU, 0.03, 0.0015); return { p: A.p, n: A.n }; }, 0.024, 0.003, 96, { us: [0, 0.12, 0.5, 0.88, 1], crown: 0.001, col: (u, v, p) => stc(p, 0.05, COL.brass, 0.95) });
    for (const a0 of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      b.band('H', 'fit', (t) => { const A = at(a0, 0.04 + t * 0.93, 0.0015); return { p: A.p, n: A.n }; }, 0.02, 0.003, 22, { us: [0, 0.15, 0.5, 0.85, 1], crown: 0.0008, col: (u, v, p) => stc(p, 0.05, COL.brass, 0.95) });
      for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { const A = at(a0 + s * 0.065 * (1 - k * 0.2), 0.1 + k * 0.2, 0.004); b.stud('H', 'fit', A, 0.0034, 0.0022, stc(A.p, 0.05, COL.brass)); }
    }
    for (let k = 0; k < 16; k++) { const A = at((k + 0.5) / 16 * TAU - Math.PI, 0.03, 0.0045); if (Math.abs(Math.sin(((k + 0.5) / 16 * TAU - Math.PI) * 2)) > 0.2) b.stud('H', 'fit', A, 0.0036, 0.0024, stc(A.p, 0.05, COL.brass)); }
    { const A = at(0, 1, 0); b.lathe('H', 'fit', [[0.0005, 0], [0.009, 0.002], [0.006, 0.012], [0.0025, 0.02], [0.004, 0.026], [0.0005, 0.031]], 10, stc(A.p, 0.05, COL.brass), new THREE.Matrix4().setPosition(A.p.x, A.p.y - 0.004, A.p.z)); }
    // the nasal: from the brow band down over the bridge of the nose, flared at its foot
    const nas = (u, v) => { const y = 0.186 - v * 0.078, w = 0.0085 + 0.004 * ksm(0.6, 1, v), x = (u - 0.5) * 2 * w, p = headAt(W, x, y, 0.004); return [p.x, p.y, Math.max(p.z, 0.106 + (0.186 - y) * 0.22) + 0.002]; };
    b.sheet('H', 'steel', nas, { nu: 3, nv: 8, th: 0.003, rim: 0.004, tile: [0.3, 0.3], c: V3(0, 0.15, 0), col: (u, v, p) => stc(p, Math.min(u, 1 - u) * 0.02, COL.steelD) });
    // the curtain of scales on a leather backing: from inside the rim, round the sides and back, down over the ears to the neck
    const Wc = headW(0.02), cu = (u, v) => {
      const a0 = Math.PI + (u - 0.5) * 2 * (Math.PI - 0.95), a = a0 > Math.PI ? a0 - TAU : a0, af = Math.abs(a);
      const e0 = eR(a) + 0.05, y0 = Wc.pt(a, e0).y, yEnd = -0.045 + 0.08 * ksm(2.0, 1.0, af), y = y0 + (yEnd - y0) * v;
      const e = Wc.solve(a, (p) => p.y - y, -1.45, 1.2), p = Wc.pt(a, e, 0.006 + 0.026 * ksm(0.55, 1, v) * (0.75 - 0.25 * Math.cos(a)));
      return [p.x, p.y, p.z];
    };
    const cuS = (u, v) => cu(1 - u, v);
    b.sheet('H', 'scale', cuS, { nu: 40, vs: KC_ends(12, 0.3, 'both'), th: 0.004, inner: 'full', inCol: 0.35, tile: [0.2, 0.2], c: HC, col: (u, v, p) => stc(p, 0.05, COL.scale, 1 - 0.2 * v) });
    b.band('H', 'lea', (t) => { const A = kc().at(cuS, t, 0.99); return { p: A.p, n: A.n }; }, 0.012, 0.003, 60, { col: (u, v, p) => lec(p, 0.01, COL.leaD) });
  };
  // chain: a mail coif over a padded cap, the face's opening bound in leather, a mantle of mail over the shoulders
  P.head.chain = (b) => {
    const W = headW(0.013), sx = 0.076, top = 0.178, bot = 0.0;
    const disp = (a, e) => 0.003 * Math.sin(a * 9 + e * 2) * ksm(-0.3, -1.0, e) + 0.004 * ksm(-0.6, -1.2, e);
    const f = (u, v) => { const a = (u - 0.5) * TAU, e = -1.32 + v * 2.88, p = W.pt(a, e, disp(a, e)); return [p.x, p.y, p.z]; };
    b.sheet('H', 'mail', f, { nu: 60, vs: KC_ends(44, 0.3, 'lo'), closedU: true, th: 0.003, inner: 'full', inCol: 0.3, tile: [0.22, 0.22], c: HC, cv: 0.6,
      hole: (u, v) => { const q = f(u, v); return faceHole(V3(q[0], q[1], q[2]), sx, top, bot); },
      col: (u, v, p) => stc(p, 0.05, COL.mail) });
    // (the padding's edge just inside the leather, narrow: a wide one stood before the eyes when they looked up and aside)
    faceRim(b, 'lin', W, sx * 0.995, top - 0.002, bot + 0.004, 0.01, 0.005, (u, v, p, n) => clc(p, n || V3(0, 0, 1), COL.linen, 0, 0.85), 0.0015);
    faceRim(b, 'lea', W, sx, top, bot, 0.016, 0.0035, (u, v, p) => lec(p, 0.01, COL.leaD));
    capeOf(b, 'mail', 0.03, (u, v, p) => stc(p, 0.05, COL.mail), 0.22, null);
  };
  // plate: an open bascinet, its skull drawn up to a point behind, its edge rolled; a mail aventail laced to its rim round the cheeks,
  // the chin and the nape, its mantle over the shoulders (no visor: the eyes stay clear)
  P.head.plate = (b) => {
    const S = G.GFX.S, hf = headFn(), C = V3(0, 0.125, -0.012);
    const shellFn = (x, y, z) => S.smax(hf(x, y, z) - 0.016, S.ell(x, y, z, 0, 0.128, -0.016, 0.112, 0.142, 0.128) - 0.004, 0.02);
    const W = WR.bas || (WR.bas = wrapT(shellFn, C, 0, -1.5, 1.57, 64, 64));
    const rimY = (a) => { const s = Math.abs(a); return s < 0.62 ? 0.172 - 0.006 * s : s < 1.0 ? 0.168 - 0.13 * ksm(0.62, 1.0, s) : 0.038 - 0.04 * ksm(1.6, 2.8, s); };
    const eR = memo1((a) => W.solve(a, (p) => p.y - rimY(a), -1.45, 1.2));
    const peak = (a, e) => 0.022 * Math.exp(-Math.pow((Math.abs(a) - Math.PI) / 0.9, 2)) * ksm(0.4, 1.3, e) * ksm(1.6, 1.1, e);
    const f = (u, v) => { const a = (u - 0.5) * TAU, e0 = eR(a), e = e0 + (1.568 - e0) * v, de = (e - e0) * 0.12, p = W.pt(a, e, bead(de) + peak(a, e)); return [p.x, p.y, p.z]; };
    b.sheet('H', 'steel', f, { us: KC_rimU(64), vs: KC_ends(26, 0.6, 'lo'), closedU: true, th: 0.0025, rim: 0.008, tile: [0.3, 0.3], c: C,
      col: (u, v, p) => { const a = (u - 0.5) * TAU, e0 = eR(a); return stc(p, (v * (1.568 - e0)) * 0.12); } });
    // the vervelles: the brass staples round the rim's sides and back the aventail is laced to
    for (let k = 0; k < 22; k++) { const a = (k + 0.5) / 22 * TAU - Math.PI; if (Math.abs(a) < 0.75) continue; const A = kc().at(f, a / TAU + 0.5, 0.035); A.p.addScaledVector(A.n, 0.002); b.stud('H', 'fit', A, 0.0042, 0.0034, stc(A.p, 0.05, COL.brass)); }
    // the aventail: mail hung from inside the rim round the cheeks, the chin and the back of the head, open from the brows to the
    // mouth; its mantle (chest frame) over the shoulders
    const Wm = headW(0.011), sx = 0.07, top = 0.19, bot = 0.012;
    const dm = (a, e) => 0.003 * Math.sin(a * 9 + e * 2) * ksm(-0.3, -1.0, e) + 0.005 * ksm(-0.6, -1.2, e);
    const fm = (u, v) => { const a = (u - 0.5) * TAU, e = -1.32 + v * 2.88, p = Wm.pt(a, e, dm(a, e)); return [p.x, p.y, p.z]; };
    b.sheet('H', 'mail', fm, { nu: 60, vs: KC_ends(40, 0.3, 'lo'), closedU: true, th: 0.003, inner: 'full', inCol: 0.3, tile: [0.22, 0.22], c: HC, cv: 0.3,
      hole: (u, v) => { const q = fm(u, v), a = (u - 0.5) * TAU; return q[1] > rimY(a) + 0.03 || faceHole(V3(q[0], q[1], q[2]), sx, top, bot); },
      col: (u, v, p) => stc(p, 0.05, COL.mail) });
    faceRim(b, 'lea', Wm, sx, top, bot, 0.014, 0.0035, (u, v, p) => lec(p, 0.01, COL.leaD));
    capeOf(b, 'mail', 0.03, (u, v, p) => stc(p, 0.05, COL.mail), 0.22, 'lea');
  };
  // (KC helpers that are only needed once kc() is there)
  function KC_ends(n, k, e) { return kc().ends(n, k, e); }
  function KC_rimU(n) { return kc().lin(n); }

  // ======== CHEST ========
  // the waist under a coat's hem (pelvis frame): from y0 down to y1 round the hips, off metres out, flaring by fl at its foot; v up
  function waistF(off, y0, y1, fl, disp) {
    const W = hipsW(off), N = 96, eT = [], eB = [];
    for (let i = 0; i <= N; i++) { const a = -Math.PI + TAU * i / N; eT.push(W.solve(a, (p) => p.y - y0, -1.44, 0.58)); eB.push(W.solve(a, (p) => p.y - y1, -1.44, 0.58)); }
    const lt = (T, a) => { const x = (a + Math.PI) / TAU * N, i = clamp(Math.floor(x), 0, N - 1), t = x - i; return T[i] + (T[i + 1] - T[i]) * t; };
    return (u, v) => { const a = (u - 0.5) * TAU, e0 = lt(eB, a), e1 = lt(eT, a), e = e0 + (e1 - e0) * v, p = W.pt(a, e, (fl || 0) * Math.pow(1 - v, 2) + (disp ? disp(a, v) : 0)); return [p.x, p.y, p.z]; };
  }
  const BC = V3(0, 0.02, 0), SC = V3(0.01, -0.1, 0), TCc = V3(0, -0.12, 0.004);
  // a belt round the waist (pelvis frame) at y, w wide, its buckle ahead
  function belt(b, off, y, w, buckle) {
    const W = hipsW(off), N = 96, eY = [];
    for (let i = 0; i <= N; i++) eY.push(W.solve(-Math.PI + TAU * i / N, (p) => p.y - y, -1.44, 0.58));
    const path = (t) => { const a = (t - 0.5) * TAU, i = clamp(Math.floor(t * N), 0, N - 1), e = eY[i] + (eY[i + 1] - eY[i]) * (t * N - i), p = W.pt(a, e); return { p, n: V3(p.x, 0, p.z).normalize() }; };
    b.band('B', 'lea', path, w, 0.0045, 96, { us: [0, 0.12, 0.5, 0.88, 1], crown: 0.0008, col: (u, v, p) => lec(p, Math.abs(u - 0.5) > 0.4 ? 0 : 0.02, COL.lea, 0.9) });
    const A = path(0.5), d = V3(1, 0, 0);
    const bc = arr(buckle || COL.iron);
    for (const [dx, dy, sx, sz] of [[0, w * 0.6, 0.05, 0.006], [0, -w * 0.6, 0.05, 0.006], [-0.022, 0, 0.006, w * 1.2], [0.022, 0, 0.006, w * 1.2], [0.004, 0, 0.034, 0.004]]) b.block('B', 'fit', A.p.clone().addScaledVector(d, dx).add(V3(0, dy, 0)).addScaledVector(A.n, 0.006), A.n, d, sx, 0.006, sz, bc);
    return path;
  }
  // cloth: a padded coat quilted in channels, closed down the front over an overlapping edge with leather toggles, a standing collar,
  // padded sleeves to the elbow, its skirt split over each thigh
  P.chest.cloth = (b) => {
    const W = trunkW(0.02), f = trunkSheet(W, -0.035, 0.086, (a) => 0.005 * ksm(0.09, 0.02, Math.abs(a - 0.05)));
    b.sheet('C', 'quilt', f, { nu: 80, nv: 34, closedU: true, th: 0.006, rim: 0.01, tile: [0.24, 0.3], c: TC, col: (u, v, p, n) => clc(p, n, COL.quilt, 0) });
    // the front edge and its toggles
    const fe = (t) => { const A = kc().at(f, 0.5 + 0.075 / TAU, 0.02 + t * 0.92); return { p: A.p, n: A.n }; };
    b.band('C', 'quilt', fe, 0.026, 0.004, 30, { us: [0, 0.2, 0.5, 0.8, 1], crown: 0.0025, col: (u, v, p, n) => clc(p, n, COL.quilt, 0, 0.95) });
    for (let k = 0; k < 5; k++) { const A = fe(0.12 + k * 0.19); b.block('C', 'lea', A.p.clone().addScaledVector(A.n, 0.007), A.n, V3(1, 0, 0), 0.028, 0.008, 0.008, lec(A.p, 0.02, COL.leaD)); }
    // the collar: a quilted band standing round the neck, dipping under the chin, bound at its top
    const col = (u, v) => { const q = f(u, 0.985), k = 1.08 - 0.05 * v; return [q[0] * k, q[1] - 0.012 + v * (0.06 - 0.036 * ksm(0.01, 0.075, q[2])), (q[2] - 0.005) * k + 0.005]; };
    b.sheet('C', 'quilt', col, { nu: 48, nv: 4, closedU: true, th: 0.006, rim: 0.008, tile: [0.12, 0.3], c: V3(0, 0.55, 0), col: (u, v, p, n) => clc(p, n, COL.quilt, 0, 0.92) });
    b.band('C', 'trim', (t) => { const A = kc().at(col, t, 1); return { p: A.p.clone().add(V3(0, -0.004, 0)), n: A.n }; }, 0.012, 0.005, 48, { col: () => arr(COL.trim, 0.85) });
    // the sleeves
    const sl = sleeveF(0.082, 0.064, -0.28, 0.002, (a, v) => 0.003 * Math.sin(a * 6 + v * 4) * v);
    b.sheet('S', 'quilt', sl, { nu: 40, nv: 22, closedU: true, th: 0.006, rim: 0.01, edges: { v0: false }, tile: [0.2, 0.3], c: SC, col: (u, v, p, n) => clc(p, n, COL.quilt, 0) });
    b.band('S', 'trim', (t) => { const A = kc().at(sl, t, 0.985); return { p: A.p, n: A.n }; }, 0.016, 0.005, 40, { col: () => arr(COL.trim, 0.85) });
    lining(b, 'S', 'quilt', -0.28, 0.062, 0.064, 0.002, 0, 0.04, COL.woolD);
    // the waist and the skirt
    const wf = waistF(0.026, 0.115, -0.07, 0.012);
    b.sheet('B', 'quilt', wf, { nu: 80, nv: 10, closedU: true, th: 0.006, rim: 0.01, tile: [0.24, 0.3], c: BC, col: (u, v, p, n) => clc(p, n, COL.quilt, 0) });
    skirts(b, 'quilt', 0.032, -0.2, 0.124, 0.142, [0.24, 0.3], (u, v, p, n) => clc(p, n, COL.quilt, ksm(0.6, 1, v) * 0.35), 'trim');
  };
  // the split skirt of a coat or a shirt: a curtain round each thigh, open between the legs
  function skirts(b, role, y0, y1, r0, r1, tile, col, hemRole, a0, a1) {
    const f = skirtF(a0 === undefined ? -0.55 : a0, a1 === undefined ? Math.PI + 0.55 : a1, y0, y1, r0, r1, (a, v) => 0.004 * Math.sin(a * 5 + 1) * v);
    b.sheet('T', role, f, { nu: 36, nv: 10, th: 0.005, inner: 'full', inCol: 0.55, tile, c: TCc, col });
    if (hemRole) b.band('T', hemRole, (t) => { const A = kc().at(f, t, 0.99); return { p: A.p, n: A.n }; }, 0.016, 0.005, 36, { col: hemRole === 'trim' ? () => arr(COL.trim, 0.85) : (u, v, p) => lec(p, 0.01, COL.leaD) });
    return f;
  }
  // leather: a jerkin of boiled leather moulded over the chest, laced at its sides, its edges bound and riveted; spaulders of three
  // lames, a belt, tassets over the thighs
  P.chest.leather = (b) => {
    // (the breast moulded in one piece with a low ridge; under it three lames round the belly, each lying over the one below, thickest
    // at its foot, its edge dark)
    const W = trunkW(0.022), LY0 = -0.03, LH = 0.075, LT = LY0 + 3 * LH;
    const lameF = (y) => (y >= LT ? -1 : clamp((y - LY0) / LH, 0, 2.999) % 1);
    const disp = (a, e) => {
      const y = W.pt(a, e).y, l = lameF(y);
      return 0.0045 * Math.exp(-a * a / 0.004) * ksm(-0.4, 0.2, e) * ksm(LT, LT + 0.04, y) - 0.006 * ksm(1.3, 1.6, Math.abs(a)) * ksm(1.9, 1.6, Math.abs(a)) + (l < 0 ? 0 : 0.0042 * (1 - l) + bead(l * LH, 0.0018, 0.003));
    };
    const f = trunkSheet(W, LY0, 0.09, disp);
    b.sheet('C', 'lea', f, { nu: 80, nv: 64, closedU: true, th: 0.004, rim: 0.008, tile: [0.16, 0.16], c: TC, col: (u, v, p) => { const l = lameF(p.y); return lec(p, Math.min(v * 0.5, (1 - v) * 0.5, l < 0 ? 1 : l * LH), l < 0 ? COL.lea : COL.hide); } });
    for (let k = 1; k <= 3; k++) {
      const y = LY0 + k * LH + 0.007;
      b.band('C', 'lea', (t) => { const a = (t - 0.5) * TAU, e = W.solve(a, (p) => p.y - y, -1.5, 0.6); return { p: W.pt(a, e, disp(a, e) + 0.0015), n: W.dir(a, e) }; }, 0.013, 0.003, 80, { crown: 0.0008, col: (u, v, p) => lec(p, 0, COL.leaD, 1.05) });
      for (let i = 0; i < 18; i++) { const a = (i + 0.5) / 18 * TAU - Math.PI, e = W.solve(a, (p) => p.y - y, -1.5, 0.6), p = W.pt(a, e, disp(a, e) + 0.004); b.stud('C', 'fit', { p, n: W.dir(a, e) }, 0.0036, 0.0024, stc(p, 0.05, COL.brass)); }
    }
    for (const v of [0.012, 0.985]) b.band('C', 'lea', (t) => { const A = kc().at(f, t, v); return { p: A.p, n: A.n }; }, 0.014, 0.004, 96, { crown: 0.001, col: (u, vv, p) => lec(p, 0, COL.leaD, 1.1) });
    for (let k = 0; k < 24; k++) { const A = kc().at(f, (k + 0.5) / 24, 0.012); A.p.addScaledVector(A.n, 0.004); b.stud('C', 'fit', A, 0.0042, 0.0026, stc(A.p, 0.05, COL.brass)); }
    // the laces up each side: crossed cords between two bound edges
    for (const s of [-1, 1]) {
      const a0 = s * Math.PI / 2;
      for (let k = 0; k < 6; k++) for (const d of [-1, 1]) {
        const y0 = 0.05 + k * 0.05, P0 = (t) => { const vv = 0.1 + (y0 + t * 0.05 - 0.05) * 1.3, A = kc().at(f, 0.5 + (a0 + d * (0.07 - 0.14 * t)) / TAU, clamp(vv, 0.05, 0.9)); A.p.addScaledVector(A.n, 0.003); return { p: A.p, n: A.n }; };
        b.band('C', 'lea', P0, 0.005, 0.0028, 4, { col: () => arr(COL.cord, 0.8) });
      }
    }
    // the spaulders: a cap over the shoulder and two lames under it round the outside of the arm, riveted, a strap round the arm
    const cap = capF(V3(0.012, -0.03, 0), V3(0.18, 1, 0), [0.1, 0.104], 1.38);
    b.sheet('S', 'lea', cap, { nu: 30, vs: KC_ends(10, 0.5, 'hi'), closedU: true, th: 0.004, rim: 0.008, edges: { v0: false }, tile: [0.16, 0.16], c: V3(0.014, -0.06, 0), col: (u, v, p) => lec(p, (1 - v) * 0.12) });
    for (let k = 0; k < 2; k++) {
      const lf = (u, v) => { const ph = (u - 0.5) * 3.2, r = 0.09 + 0.003 * k + 0.01 * v + bead((1 - v) * 0.06, 0.0025, 0.004); return [0.006 + r * Math.cos(ph), -0.075 - 0.05 * k - v * 0.06, r * 1.04 * Math.sin(ph)]; };
      b.sheet('S', 'lea', lf, { nu: 18, nv: 4, th: 0.004, rim: 0.006, tile: [0.16, 0.16], c: V3(0, -0.1, 0), col: (u, v, p) => lec(p, Math.min(1 - v, v, (0.5 - Math.abs(u - 0.5)) * 2) * 0.06) });
      for (const u of [0.05, 0.95]) { const A = kc().at(lf, u, 0.3); A.p.addScaledVector(A.n, 0.004); b.stud('S', 'fit', A, 0.004, 0.0025, stc(A.p, 0.05, COL.brass)); }
    }
    under(b, 1.6, 0.1, 0.066, -0.18, 0.006);
    b.band('S', 'lea', (t) => { const a = (t - 0.5) * TAU; return { p: V3(0.074 * Math.sin(a) + 0.004, -0.19, 0.078 * Math.cos(a)), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.016, 0.0035, 28, { col: (u, v, p) => lec(p, 0.02, COL.leaD) });
    // a sleeve of the jerkin under the spaulders (the shirt below shows from the elbow)
    b.sheet('S', 'lea', sleeveF(0.086, 0.064, -0.2, 0.005), { nu: 32, nv: 14, closedU: true, th: 0.004, rim: 0.006, edges: { v0: false }, tile: [0.16, 0.16], c: SC, col: (u, v, p) => lec(p, (1 - v) * 0.2, COL.hide) });
    lining(b, 'S', 'lea', -0.2, 0.063, 0.065, 0.005, 0, 0.046, COL.leaD);
    // the jerkin's skirt to the hips, a belt over it, tassets of two lames over each thigh
    b.sheet('B', 'lea', waistF(0.028, 0.115, -0.05, 0.008), { nu: 80, nv: 8, closedU: true, th: 0.004, rim: 0.008, tile: [0.16, 0.16], c: BC, col: (u, v, p) => lec(p, v * 0.1, COL.hide) });
    belt(b, 0.04, 0.075, 0.038, COL.iron);
    for (let k = 0; k < 2; k++) {
      const tf = skirtF(-0.3, 1.95, 0.02 - 0.09 * k, -0.085 - 0.09 * k, 0.128 + 0.006 * k, 0.134 + 0.006 * k);
      b.sheet('T', 'lea', tf, { nu: 16, nv: 4, th: 0.004, rim: 0.007, tile: [0.16, 0.16], c: TCc, col: (u, v, p) => lec(p, Math.min(u, 1 - u, v, 1 - v) * 0.1) });
      for (const u of [0.1, 0.9]) { const A = kc().at(tf, u, 0.2); A.p.addScaledVector(A.n, 0.004); b.stud('T', 'fit', A, 0.0042, 0.0026, stc(A.p, 0.05, COL.brass)); }
    }
  };
  // scale: a shirt of scales on leather, its edges bound, short sleeves of scales, a skirt of scales over the thighs, a belt
  P.chest.scale = (b) => {
    const W = trunkW(0.024), f0 = trunkSheet(W, -0.03, 0.09), f = (u, v) => f0(u, 1 - v);
    b.sheet('C', 'scale', f, { nu: 80, nv: 34, closedU: true, th: 0.005, rim: 0.008, tile: [0.28, 0.24], c: TC, col: (u, v, p) => stc(p, 0.05, COL.scale) });
    for (const v of [0.012, 0.988]) b.band('C', 'lea', (t) => { const A = kc().at(f0, t, v); return { p: A.p, n: A.n }; }, 0.018, 0.005, 96, { crown: 0.001, col: (u, vv, p) => lec(p, 0, COL.leaD, 1.05) });
    b.band('C', 'lea', (t) => { const A = kc().at(f0, 0.5, 0.012 + t * 0.976); return { p: A.p, n: A.n }; }, 0.02, 0.005, 30, { crown: 0.0012, col: (u, vv, p) => lec(p, 0, COL.leaD, 1.05) });
    for (let k = 0; k < 6; k++) { const A = kc().at(f0, 0.5, 0.1 + k * 0.15); A.p.addScaledVector(A.n, 0.006); b.stud('C', 'fit', A, 0.006, 0.0035, stc(A.p, 0.05, COL.brass)); }
    const sl = sleeveF(0.094, 0.071, -0.18, 0.007);
    b.sheet('S', 'scale', sl, { nu: 40, nv: 16, closedU: true, th: 0.005, rim: 0.008, edges: { v0: false }, tile: [0.24, 0.2], c: SC, col: (u, v, p) => stc(p, 0.05, COL.scale) });
    b.band('S', 'lea', (t) => { const A = kc().at(sl, t, 0.985); return { p: A.p, n: A.n }; }, 0.016, 0.005, 40, { col: (u, v, p) => lec(p, 0, COL.leaD) });
    lining(b, 'S', 'lea', -0.18, 0.07, 0.072, 0.007, 0, 0.048, COL.leaD);
    const wf0 = waistF(0.03, 0.115, -0.07, 0.01), wf = (u, v) => wf0(u, 1 - v);
    b.sheet('B', 'scale', wf, { nu: 80, nv: 8, closedU: true, th: 0.005, rim: 0.008, tile: [0.28, 0.24], c: BC, col: (u, v, p) => stc(p, 0.05, COL.scale) });
    belt(b, 0.044, 0.09, 0.034, COL.brass);
    skirts(b, 'scale', 0.03, -0.2, 0.128, 0.146, [0.2, 0.2], (u, v, p) => stc(p, 0.05, COL.scale), 'lea');
  };
  // chain: a hauberk of riveted mail over a padded coat (its collar and its sleeves' ends show), short sleeves, a split skirt, a belt
  P.chest.chain = (b) => {
    const W = trunkW(0.017), f = trunkSheet(W, -0.035, 0.088, (a, e) => 0.003 * Math.sin(a * 11) * ksm(0.2, -0.6, e));
    b.sheet('C', 'mail', f, { nu: 80, nv: 34, closedU: true, th: 0.003, rim: 0.004, tile: [0.26, 0.26], c: TC, col: (u, v, p) => stc(p, 0.05, COL.mail) });
    const col = (u, v) => { const q = f(u, 0.985), k = 1.1 - 0.05 * v; return [q[0] * k, q[1] - 0.012 + v * 0.05, (q[2] - 0.005) * k + 0.005]; };
    b.sheet('C', 'pad', col, { nu: 48, nv: 4, closedU: true, th: 0.007, rim: 0.008, tile: [0.06, 0.06], c: V3(0, 0.55, 0), col: (u, v, p, n) => clc(p, n, COL.trim, 0, 0.9) });
    const sl = sleeveF(0.09, 0.068, -0.2, 0.006, (a, v) => 0.002 * Math.sin(a * 9) * v);
    b.sheet('S', 'mail', sl, { nu: 40, nv: 18, closedU: true, th: 0.003, rim: 0.004, edges: { v0: false }, tile: [0.22, 0.22], c: SC, col: (u, v, p) => stc(p, 0.05, COL.mail) });
    b.sheet('S', 'pad', tubeF(-0.17, -0.235, K0(0.064), K0(0.068)), { nu: 28, nv: 3, closedU: true, th: 0.006, rim: 0.006, tile: [0.06, 0.06], c: V3(0, -0.2, 0), col: (u, v, p, n) => clc(p, n, COL.trim, 0, 0.9) });
    lining(b, 'S', 'pad', -0.235, 0.063, 0.067, 0, 0, 0.044, COL.woolD);
    b.sheet('B', 'mail', waistF(0.024, 0.115, -0.07, 0.01), { nu: 80, nv: 10, closedU: true, th: 0.003, rim: 0.004, tile: [0.26, 0.26], c: BC, col: (u, v, p) => stc(p, 0.05, COL.mail) });
    belt(b, 0.036, 0.085, 0.036, COL.iron);
    skirts(b, 'mail', 0.032, -0.24, 0.126, 0.144, [0.22, 0.22], (u, v, p) => stc(p, 0.05, COL.mail), null);
  };
  // plate: a globose breastplate with a low ridge, a backplate, a fauld of two lames, tassets over the thighs, pauldrons of a great
  // cop and three lames with a tube of plate under them
  const PW = 0.82, HW = [[-0.03, 0.19], [0.1, 0.192], [0.22, 0.206], [0.33, 0.218], [0.43, 0.214], [0.53, 0.186]];
  const HF = [[-0.03, 0.15], [0.1, 0.153], [0.22, 0.17], [0.31, 0.177], [0.42, 0.161], [0.53, 0.123]], HB = [[-0.03, 0.142], [0.12, 0.136], [0.28, 0.15], [0.42, 0.152], [0.53, 0.129]];
  P.chest.plate = (b) => {
    const KC = kc(), hull = KC.hull(HW, HF, HB, PW, (a, y) => 0.008 * Math.exp(-a * a / 0.012) * ksm(0.02, 0.3, y));
    const BA = (v) => 1.72 - 0.6 * ksm(0.5, 1, v), BT = (s) => 0.51 - 0.045 * Math.pow(Math.max(0, 1 - s * s), 1.5);
    const breastF = (u, v) => { const s = 2 * u - 1, yt = BT(s), y = -0.012 + (yt + 0.012) * v, de = Math.min((1 - v) * (yt + 0.012), (1 - Math.abs(s)) * BA(v) * 0.2, v * (yt + 0.012) + 0.004); return hull(s * BA(v), y, 0.01 + bead(de) + 0.0008 * nz(s * 4, y * 9, 1)); };
    b.sheet('C', 'steel', breastF, { us: KC_ends(30, 0.82, 'both'), vs: KC_ends(22, 0.82, 'both'), th: 0.0025, rim: 0, tile: [0.3, 0.3], c: TC,
      col: (u, v, p) => { const s = 2 * u - 1, yt = BT(s); return stc(p, Math.min((1 - v) * (yt + 0.012), (1 - Math.abs(s)) * BA(v) * 0.2, v * (yt + 0.012))); } });
    const BBk = (v) => 1.5 - 0.5 * ksm(0.5, 1, v);
    const backF = (u, v) => { const s = 2 * u - 1, yt = 0.512 - 0.02 * (1 - s * s), y = -0.012 + (yt + 0.012) * v, de = Math.min((1 - v) * (yt + 0.012), (1 - Math.abs(s)) * BBk(v) * 0.2); return hull(Math.PI + s * BBk(v), y, 0.0085 + bead(de)); };
    b.sheet('C', 'steel', backF, { us: KC_ends(18, 0.8, 'both'), vs: KC_ends(12, 0.8, 'both'), th: 0.0025, rim: 0, tile: [0.3, 0.3], c: TC, col: (u, v, p) => stc(p, Math.min((1 - v) * 0.5, (0.5 - Math.abs(u - 0.5)) * 0.5)) });
    // the arming coat under the plates, seen at the sides and the armholes
    const W = trunkW(0.008); b.sheet('C', 'pad', trunkSheet(W, -0.02, 0.09), { nu: 48, nv: 16, closedU: true, th: 0.004, tile: [0.06, 0.06], c: TC, col: (u, v, p, n) => clc(p, n, COL.trim, 0, 0.85) });
    // straps over the shoulders, buckled to the breastplate
    for (const s of [-1, 1]) b.band('C', 'lea', (t) => { const ang = s * (0.62 + t * (Math.PI - 1.24)), q = hull(ang, 0.5 + 0.05 * Math.sin(t * Math.PI), 0.016); return { p: V3(q[0], q[1], q[2]), n: V3(q[0], 0.6, q[2]).normalize() }; }, 0.024, 0.004, 16, { col: (u, v, p) => lec(p, 0.02, COL.leaD) });
    // the fauld: two lames round the hips, each over the one below, riveted at its sides
    for (let k = 0; k < 2; k++) {
      const yt = 0.112 - 0.05 * k, fl = (u, v) => { const a = (u - 0.5) * TAU, s = Math.sin(a), c = Math.cos(a), de = Math.min(v, 1 - v) * 0.06, o = 0.016 + 0.0065 * k + 0.008 * v + bead(de, 0.003, 0.004);
        const Wd = 0.2 + o, D = (c >= 0 ? 0.158 : 0.15) + o; return [Wd * Math.sign(s) * Math.pow(Math.abs(s), PW), yt - 0.06 * v, D * Math.sign(c) * Math.pow(Math.abs(c), PW)]; };
      b.sheet('B', 'steel', fl, { nu: 40, vs: KC_ends(5, 0.6, 'both'), closedU: true, th: 0.0022, rim: 0.005, tile: [0.3, 0.3], c: BC, col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.06) });
      for (const a of [-1.45, 1.45]) { const A = KC.at(fl, 0.5 + a / TAU, 0.45); b.stud('B', 'fit', A, 0.0045, 0.0026, stc(A.p, 0.05, COL.iron)); }
    }
    // the tassets: two lames on the front and the outside of each thigh
    for (let k = 0; k < 2; k++) {
      const tf0 = skirtF(-0.35, 1.8, 0.02 - 0.09 * k, -0.08 - 0.09 * k, 0.13 + 0.006 * k, 0.138 + 0.006 * k, (a, v) => bead(Math.min(v, 1 - v) * 0.1, 0.003, 0.004)), tf = (u, v) => tf0(1 - u, v);
      b.sheet('T', 'steel', tf, { nu: 18, vs: KC_ends(5, 0.6, 'both'), th: 0.0022, rim: 0.005, tile: [0.3, 0.3], c: TCc, col: (u, v, p) => stc(p, Math.min(u, 1 - u, v, 1 - v) * 0.1) });
      for (const u of [0.12, 0.88]) { const A = KC.at(tf, u, 0.25); b.stud('T', 'fit', A, 0.0042, 0.0026, stc(A.p, 0.05, COL.iron)); }
    }
    pauldron(b);
  };
  function pauldron(b) {
    const KC = kc();
    const copF = (u, v) => { const ph = (u - 0.5) * TAU, tm = 1.55 + 0.42 * Math.cos(ph), th = 0.04 + v * (tm - 0.04), dx = Math.cos(ph) * Math.sin(th), dy = Math.cos(th), dz = Math.sin(ph) * Math.sin(th), bb = bead((1 - v) * tm * 0.118);
      return [0.01 + (0.105 + bb) * dx, -0.04 + (0.104 + bb) * dy, (0.112 + bb) * dz]; };
    b.sheet('S', 'steel', copF, { nu: 32, vs: KC_ends(12, 0.6, 'hi'), closedU: true, th: 0.0025, rim: 0.007, edges: { v0: false }, tile: [0.3, 0.3], c: V3(0.012, -0.06, 0), col: (u, v, p) => stc(p, (1 - v) * (1.55 + 0.42 * Math.cos((u - 0.5) * TAU)) * 0.118) });
    for (let k = 0; k < 3; k++) {
      const lf = (u, v) => { const ph = (u - 0.5) * 3.0, r = 0.092 + 0.003 * k + 0.01 * Math.pow(v, 1.5) + bead((1 - v) * 0.062, 0.0036, 0.005); return [0.005 + r * Math.cos(ph), -0.086 - 0.045 * k - v * 0.062, r * 1.05 * Math.sin(ph)]; };
      b.sheet('S', 'steel', lf, { nu: 18, vs: KC_ends(6, 0.6, 'both'), th: 0.0022, rim: 0.005, tile: [0.3, 0.3], c: V3(0, -0.12, 0), col: (u, v, p) => stc(p, Math.min(1 - v, v, (0.5 - Math.abs(u - 0.5)) * 3) * 0.062) });
      for (const u of [0.03, 0.5, 0.97]) { const A = KC.at(lf, u, 0.32); b.stud('S', 'fit', A, 0.0042, 0.0026, stc(A.p, 0.05, COL.iron)); }
    }
    b.sheet('S', 'steel', tubeF(-0.2, -0.29, K0(0.066), K0(0.068), null, 0), { nu: 20, nv: 3, closedU: true, th: 0.002, rim: 0.004, tile: [0.3, 0.3], c: V3(0, -0.25, 0), col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.09) });
    lining(b, 'S', 'steel', -0.29, 0.065, 0.067, 0, 0, 0.038, COL.grime);
    under(b, 1.5, 0.105, 0.062, -0.23, 0.005);
    for (const u of [0.34, 0.42, 0.5, 0.58, 0.66]) { const A = KC.at(copF, u, 0.9); b.stud('S', 'fit', A, 0.005, 0.003, stc(A.p, 0.05, COL.brass)); }
  }

  // ======== LEGS ========
  // a tube round the thigh (hip frame), narrower on its inner side (between the legs), y0 down to y1; v down
  const thighF = (y0, y1, R, disp) => (u, v) => {
    const a = (u - 0.5) * TAU, y = y0 + (y1 - y0) * v, s = Math.sin(a), c = Math.cos(a), r = ktab(R, v) + (disp ? disp(a, v) : 0), ri = r * (s < 0 ? 1 - 0.14 * s * s : 1);
    return [ri * s, y, 0.006 + (r + 0.006 * (c > 0 ? c : 0)) * c];
  };
  const KNC = V3(0, -0.18, -0.005);
  // cloth: padded breeches quilted down the thigh, tied at the knee; the shins wound in wool puttees, a garter at the top
  P.legs.cloth = (b) => {
    const th = thighF(0.04, -0.43, [[0, 0.104], [0.3, 0.112], [0.7, 0.1], [1, 0.084]]);
    b.sheet('T', 'quilt', th, { nu: 40, nv: 24, closedU: true, th: 0.006, rim: 0.008, tile: [0.2, 0.3], c: V3(0, -0.2, 0), col: (u, v, p, n) => clc(p, n, COL.quilt, 0, 0.92) });
    b.band('T', 'trim', (t) => { const A = kc().at(th, t, 0.94); return { p: A.p, n: A.n }; }, 0.014, 0.005, 40, { col: () => arr(COL.trim, 0.8) });
    b.sheet('B', 'quilt', waistF(0.022, 0.07, -0.1, 0.006), { nu: 80, nv: 10, closedU: true, th: 0.006, rim: 0.008, tile: [0.2, 0.3], c: BC, col: (u, v, p, n) => clc(p, n, COL.quilt, 0, 0.92) });
    belt(b, 0.03, 0.06, 0.03, COL.iron);
    puttees(b, 0.0, -0.36, 0.068, 0.064, COL.wrap);
  };
  // wound strips of wool round a shin (kn frame), each turn over the one below, a garter at the top
  function puttees(b, y0, y1, r0, r1, base) {
    const R = (v) => r0 + (r1 - r0) * v + 0.006 * Math.exp(-Math.pow((v - 0.35) / 0.25, 2));
    const pf = (u, v) => { const a = (u - 0.5) * TAU, y = y0 + (y1 - y0) * v, s = ((y0 - y) / 0.034 + u) % 1, d = 0.0035 * (1 - s) + 0.0012 * Math.sin(a * 3 + v * 9); return [(R(v) + d) * Math.sin(a), y, -0.012 + (R(v) * 1.08 + d) * Math.cos(a)]; };
    b.sheet('K', 'cloth', pf, { nu: 36, nv: 60, closedU: true, th: 0.004, rim: 0.006, tile: [0.06, 0.06], c: V3(0, (y0 + y1) / 2, -0.012), col: (u, v, p, n) => clc(p, n, base, ksm(0.5, 1, v) * 0.35) });
    b.band('K', 'trim', (t) => { const a = (t - 0.5) * TAU; return { p: V3((R(0.03) + 0.004) * Math.sin(a), y0 - 0.01, -0.012 + (R(0.03) * 1.08 + 0.004) * Math.cos(a)), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.014, 0.004, 32, { col: () => arr(COL.trim, 0.8) });
  }
  // leather: cuisses of hardened leather over the front of the thighs, strapped behind; moulded knee cops; shin guards strapped on;
  // a girdle
  P.legs.leather = (b) => {
    const KC = kc();
    const cuF = (u, v) => { const a = -0.8 + u * (Math.PI / 2 + 1.75), y = -0.02 - 0.35 * v, rx = ktab([[0, 0.108], [0.35, 0.114], [0.8, 0.1], [1, 0.09]], v), de = Math.min(v * 0.35, (1 - v) * 0.35, Math.min(u, 1 - u) * 0.3), bb = 0.002 * ksm(0.012, 0, de);
      return [(rx + bb) * Math.cos(a), y, 0.006 + (rx + 0.006 + bb) * Math.sin(a)]; };
    b.sheet('T', 'lea', cuF, { us: KC_ends(16, 0.6, 'both'), vs: KC_ends(12, 0.6, 'both'), th: 0.004, rim: 0.007, tile: [0.16, 0.16], c: V3(0, -0.2, 0), col: (u, v, p) => lec(p, Math.min(v * 0.35, (1 - v) * 0.35, Math.min(u, 1 - u) * 0.3)) });
    for (const y of [-0.1, -0.3]) { const k = Math.sqrt(Math.max(0.05, 1 - Math.pow((y + 0.19) / 0.25, 2)));
      b.band('T', 'lea', (t) => { const a = Math.PI / 2 + 0.95 + t * (TAU - 1.75 - Math.PI / 2); return { p: V3((0.093 * k + 0.004) * Math.cos(a), y, 0.006 + (0.1 * k + 0.004) * Math.sin(a)), n: V3(Math.cos(a), 0, Math.sin(a)) }; }, 0.018, 0.003, 16, { col: (u, v, p) => lec(p, 0.02, COL.leaD) }); }
    const pol = capF(V3(0, 0.0, 0.028), V3(0, 0.02, 1), [0.042, 0.07], 1.15);
    b.sheet('K', 'lea', pol, { nu: 20, vs: KC_ends(6, 0.6, 'hi'), closedU: true, th: 0.004, rim: 0.006, edges: { v0: false }, tile: [0.16, 0.16], c: V3(0, 0, 0), col: (u, v, p) => lec(p, (1 - v) * 0.07, COL.hide) });
    const gf = (u, v) => { const a = -1.75 + u * 3.5, y = -0.06 - 0.28 * v, rx = ktab([[0, 0.078], [0.4, 0.074], [1, 0.07]], v), rz = ktab([[0, 0.078], [0.5, 0.082], [1, 0.084]], v), de = Math.min(v, 1 - v) * 0.28, bb = 0.0018 * ksm(0.01, 0, de); return [(rx + bb) * Math.sin(a), y, -0.006 + (rz + bb + 0.006 * Math.exp(-a * a / 0.05)) * Math.cos(a)]; };
    b.sheet('K', 'lea', gf, { nu: 20, vs: KC_ends(10, 0.6, 'both'), th: 0.004, rim: 0.007, tile: [0.16, 0.16], c: KNC, col: (u, v, p) => lec(p, Math.min(v, 1 - v, u, 1 - u) * 0.2) });
    for (const y of [-0.11, -0.29]) {
      b.band('K', 'lea', (t) => { const a = 1.7 + t * (TAU - 3.4); return { p: V3(0.074 * Math.sin(a), y, -0.006 + 0.086 * Math.cos(a)), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.014, 0.003, 14, { col: (u, v, p) => lec(p, 0.02, COL.leaD) });
      const A = { p: V3(0.08, y, -0.012), n: V3(1, 0, 0) }; b.block('K', 'fit', A.p, A.n, V3(0, 0, 1), 0.02, 0.004, 0.016, arr(COL.iron));
    }
    belt(b, 0.03, 0.04, 0.03, COL.iron);
  };
  // scale: cuisses of scales on leather, a steel knee cop, scaled greaves, all strapped behind
  P.legs.scale = (b) => {
    const KC = kc();
    const cuF = (u, v) => { const a = -0.8 + u * (Math.PI / 2 + 1.75), y = -0.02 - 0.35 * v, rx = ktab([[0, 0.11], [0.35, 0.116], [0.8, 0.102], [1, 0.092]], v); return [rx * Math.cos(a), y, 0.006 + (rx + 0.006) * Math.sin(a)]; };
    b.sheet('T', 'scale', cuF, { nu: 18, nv: 12, th: 0.005, rim: 0.007, tile: [0.2, 0.2], c: V3(0, -0.2, 0), col: (u, v, p) => stc(p, 0.05, COL.scale) });
    b.band('T', 'lea', (t) => { const A = KC.at(cuF, t, 0.012); return { p: A.p, n: A.n }; }, 0.016, 0.005, 20, { col: (u, v, p) => lec(p, 0, COL.leaD) });
    for (const y of [-0.1, -0.3]) { const k = Math.sqrt(Math.max(0.05, 1 - Math.pow((y + 0.19) / 0.25, 2)));
      b.band('T', 'lea', (t) => { const a = Math.PI / 2 + 0.95 + t * (TAU - 1.75 - Math.PI / 2); return { p: V3((0.093 * k + 0.004) * Math.cos(a), y, 0.006 + (0.1 * k + 0.004) * Math.sin(a)), n: V3(Math.cos(a), 0, Math.sin(a)) }; }, 0.018, 0.003, 16, { col: (u, v, p) => lec(p, 0.02, COL.leaD) }); }
    const pol = capF(V3(0, 0.0, 0.03), V3(0, 0.02, 1), [0.04, 0.07], 1.1);
    b.sheet('K', 'steel', pol, { nu: 20, vs: KC_ends(6, 0.6, 'hi'), closedU: true, th: 0.0022, rim: 0.005, edges: { v0: false }, tile: [0.3, 0.3], c: V3(0, 0, 0), col: (u, v, p) => stc(p, (1 - v) * 0.077) });
    { const A = KC.at(pol, 0, 0); b.stud('K', 'fit', A, 0.006, 0.003, stc(A.p, 0.05, COL.brass)); }
    const gf0 = (u, v) => { const a = -1.75 + u * 3.5, y = -0.06 - 0.29 * v, rx = ktab([[0, 0.08], [0.4, 0.076], [1, 0.072]], v), rz = ktab([[0, 0.08], [0.5, 0.084], [1, 0.086]], v); return [rx * Math.sin(a), y, -0.006 + rz * Math.cos(a)]; };
    b.sheet('K', 'scale', gf0, { nu: 20, nv: 10, th: 0.005, rim: 0.007, tile: [0.2, 0.2], c: KNC, col: (u, v, p) => stc(p, 0.05, COL.scale) });
    for (const y of [-0.12, -0.3]) b.band('K', 'lea', (t) => { const a = 1.7 + t * (TAU - 3.4); return { p: V3(0.076 * Math.sin(a), y, -0.006 + 0.088 * Math.cos(a)), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.014, 0.003, 14, { col: (u, v, p) => lec(p, 0.02, COL.leaD) });
    belt(b, 0.03, 0.04, 0.03, COL.brass);
  };
  // chain: chausses of mail over the whole leg, a steel poleyn on each knee, garters below them, a belt with their points
  P.legs.chain = (b) => {
    const KC = kc(), th = thighF(0.04, -0.44, [[0, 0.1], [0.3, 0.106], [0.7, 0.094], [1, 0.08]], (a, v) => 0.002 * Math.sin(a * 7 + v * 20));
    b.sheet('T', 'mail', th, { nu: 40, nv: 24, closedU: true, th: 0.003, rim: 0.004, tile: [0.22, 0.22], c: V3(0, -0.2, 0), col: (u, v, p) => stc(p, 0.05, COL.mail) });
    const sh = tubeF(0.02, -0.37, (v) => ktab([[0, 0.078], [0.35, 0.074], [1, 0.066]], v), (v) => ktab([[0, 0.074], [1, 0.07]], v), (v) => ktab([[0, 0.088], [0.35, 0.096], [1, 0.072]], v), -0.01);
    b.sheet('K', 'mail', sh, { nu: 32, nv: 22, closedU: true, th: 0.003, rim: 0.004, tile: [0.22, 0.22], c: KNC, col: (u, v, p) => stc(p, 0.05, COL.mail) });
    const pol = capF(V3(0, 0.0, 0.034), V3(0, 0.02, 1), [0.044, 0.074], 1.1);
    b.sheet('K', 'steel', pol, { nu: 20, vs: KC_ends(6, 0.6, 'hi'), closedU: true, th: 0.0022, rim: 0.005, edges: { v0: false }, tile: [0.3, 0.3], c: V3(0, 0, 0), col: (u, v, p) => stc(p, (1 - v) * 0.08) });
    b.band('K', 'lea', (t) => { const a = (t - 0.5) * TAU; return { p: V3(0.082 * Math.sin(a), -0.085, -0.008 + 0.09 * Math.cos(a)), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.016, 0.004, 28, { col: (u, v, p) => lec(p, 0.02, COL.leaD) });
    belt(b, 0.026, 0.04, 0.03, COL.iron);
    // the points: laces from the belt down to the top of each thigh
    for (const s of [-1, 1]) b.band('T', 'lea', (t) => { const a = s * 0.6 + 0.3, y = 0.07 - t * 0.05; return { p: V3(0.104 * Math.sin(a), y, 0.006 + 0.11 * Math.cos(a)), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.006, 0.003, 4, { col: () => arr(COL.cord, 0.8) });
  };
  // plate: cuisses with a ridge, strapped behind; poleyns with their wings; greaves closed round the shin, hinged outside
  P.legs.plate = (b) => {
    const KC = kc();
    const cuF = (u, v) => { const a = -0.75 + u * (Math.PI / 2 + 1.7), y = -0.04 - 0.33 * v, rx = ktab([[0, 0.108], [0.35, 0.114], [0.8, 0.098], [1, 0.09]], v), de = Math.min(v * 0.33, (1 - v) * 0.33, Math.min(u, 1 - u) * 0.3), bb = bead(de, 0.0032, 0.0045) + 0.005 * Math.exp(-Math.pow((a - Math.PI / 2) / 0.18, 2));
      return [(rx + bb) * Math.cos(a), y, 0.006 + (rx + 0.005 + bb) * Math.sin(a)]; };
    b.sheet('T', 'steel', cuF, { us: KC_ends(16, 0.7, 'both'), vs: KC_ends(10, 0.7, 'both'), th: 0.0022, rim: 0.004, tile: [0.3, 0.3], c: V3(0, -0.2, 0), col: (u, v, p) => stc(p, Math.min(v * 0.33, (1 - v) * 0.33, Math.min(u, 1 - u) * 0.3)) });
    for (const y of [-0.12, -0.29]) { const k = Math.sqrt(Math.max(0.05, 1 - Math.pow((y + 0.19) / 0.25, 2)));
      b.band('T', 'lea', (t) => { const a = Math.PI / 2 + 0.95 + t * (TAU - 1.7 - Math.PI / 2); return { p: V3((0.093 * k + 0.004) * Math.cos(a), y, 0.006 + (0.1 * k + 0.004) * Math.sin(a)), n: V3(Math.cos(a), 0, Math.sin(a)) }; }, 0.018, 0.0025, 16, { col: (u, v, p) => lec(p, 0.02, COL.leaD) }); }
    for (const u of [0.06, 0.94]) for (const v of [0.24, 0.76]) { const A = KC.at(cuF, u, v); b.stud('T', 'fit', A, 0.0042, 0.0026, stc(A.p, 0.05, COL.iron)); }
    const pol = capF(V3(0, 0.0, 0.03), V3(0, 0.02, 1), [0.04, 0.072], 1.1), wing = capF(V3(0.062, -0.006, 0.012), V3(1, 0, 0.25), [0.012, 0.055], 1.3);
    b.sheet('K', 'steel', pol, { nu: 20, vs: KC_ends(6, 0.6, 'hi'), closedU: true, th: 0.0022, rim: 0.004, edges: { v0: false }, tile: [0.3, 0.3], c: V3(0, 0, 0), col: (u, v, p) => stc(p, (1 - v) * 0.079) });
    b.sheet('K', 'steel', wing, { nu: 16, vs: KC_ends(5, 0.6, 'hi'), closedU: true, th: 0.002, rim: 0.004, edges: { v0: false }, tile: [0.3, 0.3], c: V3(0.062, -0.006, 0.012), col: (u, v, p) => stc(p, (1 - v) * 0.07) });
    { const A = KC.at(wing, 0, 0); b.stud('K', 'fit', A, 0.006, 0.003, stc(A.p, 0.05, COL.brass)); }
    const grF = (u, v) => { const a = (u - 0.5) * TAU, y = -0.046 - 0.324 * v, s = Math.sin(a), de = Math.min(v, 1 - v) * 0.324, bb = bead(de, 0.003, 0.004);
      const rx = ktab([[0, 0.074], [0.25, 0.078], [0.55, 0.071], [0.85, 0.069], [1, 0.073]], v), rzf = ktab([[0, 0.07], [0.3, 0.072], [0.55, 0.079], [0.85, 0.081], [1, 0.088]], v), rzb = ktab([[0, 0.08], [0.22, 0.095], [0.45, 0.086], [0.7, 0.076], [1, 0.078]], v);
      return [(rx + bb) * Math.cos(a), y, -0.005 + ((s > 0 ? rzf : rzb) + bb + 0.005 * Math.exp(-Math.pow((a - Math.PI / 2) / 0.2, 2))) * s]; };
    b.sheet('K', 'steel', grF, { nu: 24, vs: KC_ends(12, 0.7, 'both'), closedU: true, th: 0.0022, rim: 0, tile: [0.3, 0.3], c: KNC, col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.324, null, 1 - 0.2 * ksm(0.5, 1, v)) });
    for (const v of [0.2, 0.78]) { const A = KC.at(grF, 0.5, v), Bi = KC.at(grF, 0, v); b.block('K', 'fit', A.p.clone().addScaledVector(A.n, 0.002), A.n, V3(0, 1, 0), 0.012, 0.004, 0.03, arr(COL.iron)); b.block('K', 'lea', Bi.p.clone().addScaledVector(Bi.n, 0.002), Bi.n, V3(0, 1, 0), 0.014, 0.003, 0.04, lec(Bi.p, 0.02, COL.leaD)); }
    belt(b, 0.026, 0.04, 0.03, COL.iron);
  };

  // ======== HANDS (the glove itself is the figure's hand in the piece's leather, mail or wool: BASE below) ========
  const ELC = V3(0, -0.14, 0.003);
  // cloth: woollen gloves, the forearms wound in strips up from the wrist, a band at the cuff
  P.hands.cloth = (b) => {
    const R = (v) => ktab([[0, 0.046], [0.3, 0.05], [0.65, 0.057], [1, 0.06]], v);
    const wf = (u, v) => { const a = (u - 0.5) * TAU, y = -0.29 + v * 0.26, s = ((y + 0.29) / 0.03 + u) % 1, d = 0.0032 * s + 0.001 * Math.sin(a * 3); return [(R(v) + d) * Math.sin(a), y, 0.004 + (R(v) * 1.06 + d) * Math.cos(a)]; };
    b.sheet('E', 'cloth', wf, { nu: 30, nv: 46, closedU: true, th: 0.004, rim: 0.005, tile: [0.06, 0.06], c: ELC, col: (u, v, p, n) => clc(p, n, COL.wrap, 0) });
    b.band('N', 'trim', (t) => { const a = (t - 0.5) * TAU; return { p: V3(0.046 * Math.sin(a), 0.006, 0.048 * Math.cos(a)), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.014, 0.004, 28, { col: () => arr(COL.trim, 0.8) });
  };
  // leather: gauntlet gloves, their cuffs flared up the forearm, stitched; bracers laced on the inside of the arm
  P.hands.leather = (b) => {
    const cf = tubeF(0.085, -0.012, (v) => 0.062 - 0.018 * v, (v) => 0.064 - 0.022 * v, null, 0.002);
    b.sheet('N', 'lea', cf, { nu: 26, nv: 5, closedU: true, th: 0.0035, rim: 0.006, tile: [0.14, 0.14], c: V3(0, 0.03, 0), col: (u, v, p) => lec(p, Math.min(v, 1 - v) * 0.1, COL.lea) });
    b.band('N', 'lea', (t) => { const A = kc().at(cf, t, 0.03); return { p: A.p, n: A.n }; }, 0.008, 0.0035, 26, { col: (u, v, p) => lec(p, 0, COL.leaD) });
    const br = tubeF(-0.09, -0.2, (v) => 0.058 - 0.006 * v, (v) => 0.064 - 0.006 * v, null, 0.003);
    b.sheet('E', 'lea', br, { nu: 26, nv: 6, closedU: true, th: 0.004, rim: 0.006, tile: [0.14, 0.14], c: ELC, col: (u, v, p) => lec(p, Math.min(v, 1 - v) * 0.11, COL.hide) });
    lining(b, 'E', 'lea', -0.2, 0.051, 0.057, 0, 0.003, 0.038, COL.leaD);
    for (let k = 0; k < 4; k++) b.band('E', 'lea', (t) => { const y = -0.1 - k * 0.026 - t * 0.022, x = -0.064 + 0.002 * t, z = 0.004 + (t - 0.5) * 0.026; return { p: V3(x, y, z), n: V3(-1, 0, 0) }; }, 0.004, 0.0025, 3, { col: () => arr(COL.cord, 0.8) });
  };
  // scale: vambraces of scales on leather with a steel cop at the elbow, scales over the backs of the leather gloves
  P.hands.scale = (b) => {
    const KC = kc(), vb0 = tubeF(-0.05, -0.27, (v) => 0.062 - 0.014 * v, (v) => 0.068 - 0.016 * v, null, 0.003), vb = (u, v) => vb0(u, v);
    b.sheet('E', 'scale', vb, { nu: 26, nv: 10, closedU: true, th: 0.004, rim: 0.006, tile: [0.16, 0.16], c: ELC, col: (u, v, p) => stc(p, 0.05, COL.scale) });
    lining(b, 'E', 'lea', -0.27, 0.047, 0.051, 0, 0.003, 0.031, COL.leaD);
    for (const v of [0.015, 0.985]) b.band('E', 'lea', (t) => { const A = KC.at(vb, t, v); return { p: A.p, n: A.n }; }, 0.012, 0.004, 26, { col: (u, vv, p) => lec(p, 0, COL.leaD) });
    const cou = capF(V3(0.01, -0.005, -0.02), V3(0.5, -0.05, -0.86), [0.044, 0.062], 1.05);
    b.sheet('E', 'steel', cou, { nu: 18, vs: KC_ends(6, 0.6, 'hi'), closedU: true, th: 0.0022, rim: 0.004, edges: { v0: false }, tile: [0.3, 0.3], c: V3(0, -0.02, 0), col: (u, v, p) => stc(p, (1 - v) * 0.065) });
    const hb = (u, v) => { const x = -0.044 + u * 0.088, y = 0.012 - v * 0.064, z = -0.034 - 0.012 * (1 - Math.pow((u - 0.5) * 2, 2)) + 0.004 * v; return [x, y, z]; };
    b.sheet('N', 'scale', hb, { nu: 8, nv: 6, th: 0.004, rim: 0.005, tile: [0.12, 0.12], c: V3(0, -0.02, 0), col: (u, v, p) => stc(p, 0.05, COL.scale) });
    b.band('N', 'lea', (t) => { const a = (t - 0.5) * TAU; return { p: V3(0.046 * Math.sin(a), 0.01, 0.042 * Math.cos(a)), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.014, 0.004, 28, { col: (u, v, p) => lec(p, 0.01, COL.leaD) });
  };
  // chain: mail mittens and mail sleeves over the forearms, a leather strap at each wrist
  P.hands.chain = (b) => {
    const sl = tubeF(0.01, -0.285, (v) => ktab([[0, 0.058], [0.35, 0.062], [1, 0.05]], v), (v) => ktab([[0, 0.062], [0.35, 0.068], [1, 0.054]], v), null, 0.003, (a, v) => 0.0015 * Math.sin(a * 8 + v * 30));
    b.sheet('E', 'mail', sl, { nu: 28, nv: 16, closedU: true, th: 0.003, rim: 0.004, tile: [0.2, 0.2], c: ELC, col: (u, v, p) => stc(p, 0.05, COL.mail) });
    lining(b, 'E', 'mail', -0.285, 0.049, 0.053, 0, 0.003, 0.031, COL.grime);
    b.band('N', 'lea', (t) => { const a = (t - 0.5) * TAU; return { p: V3(0.047 * Math.sin(a), 0.012, 0.045 * Math.cos(a)), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.014, 0.004, 28, { col: (u, v, p) => lec(p, 0.01, COL.leaD) });
    const A = { p: V3(-0.049, 0.012, 0), n: V3(-1, 0, 0) }; b.block('N', 'fit', A.p, A.n, V3(0, 0, 1), 0.016, 0.004, 0.018, arr(COL.iron));
  };
  // plate: hourglass gauntlets (a flared cuff, a plate over the back of the hand, lames over the knuckles, a cap on the thumb);
  // vambraces strapped inside the arm; couters with their fans
  P.hands.plate = (b) => {
    const KC = kc();
    b.sheet('N', 'steel', tubeF(0.07, -0.012, (v) => 0.07 - 0.02 * v, (v) => 0.064 - 0.022 * v, null, -0.002), { nu: 20, vs: KC_ends(4, 0.6, 'both'), closedU: true, th: 0.002, rim: 0.004, tile: [0.3, 0.3], c: V3(0, 0.03, 0), col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.08) });
    const part = (y0, y1, rx, rz, cz, span) => { const f = (u, v) => { const a = -Math.PI / 2 + (u - 0.5) * span * 2, y = y0 + (y1 - y0) * v, de = Math.min(v, 1 - v) * Math.abs(y1 - y0), bb = bead(de, 0.0024, 0.003); return [(rx + bb) * Math.cos(a), y, cz + (rz + bb) * Math.sin(a)]; };
      b.sheet('N', 'steel', f, { nu: 10, vs: [0, 0.25, 0.75, 1], th: 0.002, rim: 0.003, tile: [0.3, 0.3], c: V3(0, (y0 + y1) / 2, cz), col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.04) }); };
    part(-0.008, -0.054, 0.05, 0.038, 0.004, 1.7);
    for (let k = 0; k < 3; k++) part(-0.05 - 0.016 * k, -0.07 - 0.016 * k, 0.05 - 0.002 * k, 0.03, 0.008, 1.45);
    const tb = capF(V3(-0.04, -0.016, 0.018), V3(-1, 0.1, 0.35), [0.016, 0.022], 1.1);
    b.sheet('N', 'steel', tb, { nu: 12, nv: 4, closedU: true, th: 0.0018, rim: 0.003, edges: { v0: false }, tile: [0.3, 0.3], c: V3(-0.04, -0.016, 0.018), col: (u, v, p) => stc(p, (1 - v) * 0.024) });
    const cou = capF(V3(0.01, -0.005, -0.018), V3(0.5, -0.05, -0.86), [0.046, 0.066], 1.1), fan = capF(V3(0.046, -0.01, 0.0), V3(1, 0, 0.1), [0.012, 0.06], 1.35);
    b.sheet('E', 'steel', cou, { nu: 18, vs: KC_ends(6, 0.6, 'hi'), closedU: true, th: 0.0022, rim: 0.004, edges: { v0: false }, tile: [0.3, 0.3], c: V3(0, -0.02, 0), col: (u, v, p) => stc(p, (1 - v) * 0.07) });
    b.sheet('E', 'steel', fan, { nu: 16, vs: KC_ends(5, 0.6, 'hi'), closedU: true, th: 0.002, rim: 0.004, edges: { v0: false }, tile: [0.3, 0.3], c: V3(0.046, -0.01, 0), col: (u, v, p) => stc(p, (1 - v) * 0.08) });
    { const A = KC.at(fan, 0, 0); b.stud('E', 'fit', A, 0.006, 0.003, stc(A.p, 0.05, COL.brass)); }
    const vam = tubeF(-0.045, -0.268, (v) => 0.0625 - 0.0165 * v + 0.005 * (1 - ksm(0, 0.15, v)), (v) => 0.0665 - 0.0195 * v + 0.005 * (1 - ksm(0, 0.15, v)), null, 0, (a, v) => bead(Math.min(v, 1 - v) * 0.22, 0.003, 0.004));
    b.sheet('E', 'steel', vam, { nu: 22, vs: KC_ends(8, 0.7, 'both'), closedU: true, th: 0.002, rim: 0, tile: [0.3, 0.3], c: ELC, col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.22) });
    lining(b, 'E', 'lea', -0.268, 0.045, 0.047, 0, 0, 0.031, COL.leaD);
    for (const v of [0.34, 0.76]) { b.band('E', 'lea', (t) => { const A = KC.at(vam, t, v); return { p: A.p, n: A.n }; }, 0.014, 0.0022, 22, { col: (u, vv, p) => lec(p, 0.02, COL.leaD) }); const A = KC.at(vam, 0, v); b.block('E', 'fit', A.p.clone().addScaledVector(A.n, 0.003), A.n, V3(0, 1, 0), 0.018, 0.004, 0.02, arr(COL.iron)); }
  };

  // ======== FEET (the shoe itself is the figure's boot in the piece's material: BASE below) ========
  const FTC = V3(0, -0.36, 0.03);
  // a shaft round the lower shin (kn frame), y0 down to y1
  const shaftF = (y0, y1, r0, r1, disp) => tubeF(y0, y1, (v) => r0 + (r1 - r0) * v, (v) => (r0 + (r1 - r0) * v) * 1.04, (v) => (r0 + (r1 - r0) * v) * 1.08, -0.002, disp);
  // the top of the foot (kn frame): a point over the instep at (x, z), its height and the way it faces
  const footTop = (x, z) => { const y = z < 0.06 ? -0.348 : -0.348 - (z - 0.06) * 0.42 - Math.pow(Math.max(0, z - 0.12) / 0.06, 2) * 0.03, k = 1 - Math.pow(Math.abs(x) / 0.062, 4) * 0.5; return { p: V3(x, y + 0.004 - (1 - k) * 0.03, z), n: V3(x * 6, 1, z > 0.06 ? 0.42 : 0).normalize() }; };
  // cloth: shoes of thick wool bound on with strips across the instep and round the ankle
  P.feet.cloth = (b) => {
    puttees(b, -0.24, -0.4, 0.068, 0.07, COL.woolD);
    for (const z of [0.03, 0.075, 0.12]) b.band('K', 'cloth', (t) => { const x = (t - 0.5) * 0.14, q = footTop(clamp(x, -0.064, 0.064), z + x * 0.15); if (Math.abs(x) > 0.058) q.p.y -= (Math.abs(x) - 0.058) * 3; return q; }, 0.016, 0.004, 12, { col: (u, v, p, n) => clc(p, n, COL.wrap, 0.2) });
  };
  // leather: boots to the mid-calf, a cuff turned down at the top, laced up the front, a strap with an iron buckle at the ankle
  P.feet.leather = (b) => {
    const sh = shaftF(-0.2, -0.4, 0.069, 0.064, (a, v) => -0.0015 * Math.exp(-a * a / 0.02) * (v < 0.95 ? 1 : 0));
    b.sheet('K', 'lea', sh, { nu: 28, nv: 10, closedU: true, th: 0.004, rim: 0.007, tile: [0.14, 0.14], c: FTC, col: (u, v, p) => lec(p, Math.min(v, 1 - v) * 0.2, COL.lea) });
    const cuff = tubeF(-0.195, -0.24, K0(0.076), K0(0.08), K0(0.084), -0.002);
    b.sheet('K', 'lea', cuff, { nu: 28, nv: 3, closedU: true, th: 0.004, rim: 0.008, tile: [0.14, 0.14], c: V3(0, -0.22, 0), col: (u, v, p) => lec(p, Math.min(v, 1 - v) * 0.04, COL.hide) });
    for (let k = 0; k < 4; k++) for (const d of [-1, 1]) b.band('K', 'lea', (t) => { const y = -0.25 - k * 0.032 - t * 0.026, a = d * (0.18 - 0.36 * t); return { p: V3(0.071 * Math.sin(a), y, 0.072 * Math.cos(a) + 0.002), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.004, 0.0025, 3, { col: () => arr(COL.cord, 0.8) });
    b.band('K', 'lea', (t) => { const a = (t - 0.5) * TAU; return { p: V3(0.069 * Math.sin(a), -0.37, 0.074 * Math.cos(a)), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.014, 0.0035, 28, { col: (u, v, p) => lec(p, 0.01, COL.leaD) });
    b.block('K', 'fit', V3(0.074, -0.37, 0), V3(1, 0, 0), V3(0, 0, 1), 0.02, 0.004, 0.018, arr(COL.iron));
  };
  // scale: boots of leather with scaled shafts and a plate of scales over the instep
  P.feet.scale = (b) => {
    const KC = kc(), sh0 = shaftF(-0.22, -0.385, 0.071, 0.067), sh = (u, v) => sh0(u, v);
    b.sheet('K', 'scale', sh, { nu: 28, nv: 8, closedU: true, th: 0.004, rim: 0.006, tile: [0.15, 0.15], c: FTC, col: (u, v, p) => stc(p, 0.05, COL.scale) });
    b.band('K', 'lea', (t) => { const A = KC.at(sh, t, 0.02); return { p: A.p, n: A.n }; }, 0.014, 0.004, 28, { col: (u, v, p) => lec(p, 0, COL.leaD) });
    const ins = (u, v) => { const x = (u - 0.5) * 0.11, z = 0.02 + v * 0.12, q = footTop(x, z); q.p.addScaledVector(q.n, 0.004); return [q.p.x, q.p.y, q.p.z]; };
    b.sheet('K', 'scale', ins, { nu: 8, nv: 8, th: 0.004, rim: 0.005, tile: [0.12, 0.12], c: V3(0, -0.42, 0.06), col: (u, v, p) => stc(p, 0.05, COL.scale) });
  };
  // chain: mail sabatons on a thick leather sole, mail up over the ankle, a strap round it
  P.feet.chain = (b) => {
    const sh = shaftF(-0.24, -0.39, 0.068, 0.066, (a, v) => 0.0015 * Math.sin(a * 8 + v * 20));
    b.sheet('K', 'mail', sh, { nu: 28, nv: 10, closedU: true, th: 0.003, rim: 0.004, tile: [0.2, 0.2], c: FTC, col: (u, v, p) => stc(p, 0.05, COL.mail) });
    b.block('K', 'lea', V3(0, -0.452, 0.04), V3(0, -1, 0), V3(1, 0, 0), 0.108, 0.014, 0.27, lec(V3(0, -0.45, 0.04), 0.02, COL.leaD));
    b.band('K', 'lea', (t) => { const a = (t - 0.5) * TAU; return { p: V3(0.07 * Math.sin(a), -0.33, 0.073 * Math.cos(a)), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.014, 0.004, 28, { col: (u, v, p) => lec(p, 0.01, COL.leaD) });
  };
  // plate: sabatons of four lames over the foot, an ankle plate, a strap under the arch
  P.feet.plate = (b) => {
    const yTop = (z) => ktab([[-0.03, -0.342], [0.05, -0.352], [0.1, -0.368], [0.14, -0.384], [0.185, -0.41]], z) + 0.013;
    [[-0.01, 0.052], [0.042, 0.095], [0.085, 0.138], [0.128, 0.19]].forEach((q, k) => {
      const toe = k === 3, f = (u, v) => { const ps = -(u - 0.5) * Math.PI * 0.94, z = q[0] + (q[1] - q[0]) * v, kk = toe ? Math.sqrt(Math.max(0.02, 1 - Math.pow(Math.max(0, z - (q[1] - 0.034)) / 0.036, 2))) : 1, h = yTop(z) + 0.0035 * v + 0.43;
        const de = Math.min(v, 1 - v) * (q[1] - q[0]), bb = bead(de, 0.0024, 0.003); return [(0.06 + bb) * kk * Math.sin(ps), -0.43 + (h + bb) * Math.cos(ps) * (toe ? Math.max(0.35, kk) : 1), z]; };
      b.sheet('K', 'steel', f, { nu: 12, vs: toe ? KC_ends(5, 0, 'both') : [0, 0.25, 0.75, 1], th: 0.0022, rim: 0.003, tile: [0.3, 0.3], c: V3(0, -0.43, (q[0] + q[1]) / 2), col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.05, null, 0.9) });
    });
    const an = shaftF(-0.27, -0.37, 0.074, 0.072, (a, v) => bead(Math.min(v, 1 - v) * 0.1, 0.003, 0.004));
    b.sheet('K', 'steel', an, { nu: 24, vs: KC_ends(6, 0.6, 'both'), closedU: true, th: 0.0022, rim: 0.004, tile: [0.3, 0.3], c: FTC, col: (u, v, p) => stc(p, Math.min(v, 1 - v) * 0.1) });
    b.band('K', 'lea', (t) => { const a = Math.PI / 2 + (t - 0.5) * 3.2; return { p: V3(0.062 * Math.sin(a), -0.44 + 0.04 * Math.abs(Math.cos(a)), 0.03 + 0.03 * Math.cos(a)), n: V3(Math.sin(a), -0.6, 0).normalize() }; }, 0.016, 0.003, 10, { col: (u, v, p) => lec(p, 0.01, COL.leaD) });
  };
  // the figure's own hand and boot, worn as the piece's glove and shoe: [role, colour]
  const BASE = {
    hands: { cloth: ['cloth', COL.wrap], leather: ['glove', COL.lea], scale: ['glove', COL.leaD], chain: ['mail', COL.mail], plate: ['glove', COL.leaD] },
    feet: { cloth: ['cloth', COL.woolD], leather: ['lea', COL.lea], scale: ['lea', COL.leaD], chain: ['mail', COL.mail], plate: ['lea', COL.leaD] },
  };

  // =====================================================================================================================
  // ---- the pieces made: each piece's parts put together by bone and role (and the same broken), once for every figure ----
  function mergeParts(list) {
    let nv = 0, ni = 0;
    for (const p of list) { const n = p.geo.attributes.position.count; nv += n; ni += p.geo.index ? p.geo.index.count : n; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3).fill(1), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const v = V3(), nm = new THREE.Matrix3(); let o = 0, oi = 0;
    for (const p of list) {
      const A = p.geo.attributes, n = A.position.count, m4 = p.m4, flip = m4 && m4.determinant() < 0; if (m4) nm.getNormalMatrix(m4);
      for (let i = 0; i < n; i++) {
        const j = (o + i) * 3;
        v.fromBufferAttribute(A.position, i); if (m4) v.applyMatrix4(m4); pos[j] = v.x; pos[j + 1] = v.y; pos[j + 2] = v.z;
        if (A.normal) { v.fromBufferAttribute(A.normal, i); if (m4) v.applyMatrix3(nm).normalize(); nor[j] = v.x; nor[j + 1] = v.y; nor[j + 2] = v.z; }
        if (A.uv) { uv[(o + i) * 2] = A.uv.getX(i); uv[(o + i) * 2 + 1] = A.uv.getY(i); }
        if (A.color) { col[j] = A.color.getX(i); col[j + 1] = A.color.getY(i); col[j + 2] = A.color.getZ(i); }
      }
      const I = p.geo.index;
      if (I) for (let i = 0; i < I.count; i += 3) { idx[oi + i] = I.getX(i) + o; idx[oi + i + 1] = I.getX(flip ? i + 2 : i + 1) + o; idx[oi + i + 2] = I.getX(flip ? i + 1 : i + 2) + o; }
      else for (let i = 0; i < n; i += 3) { idx[oi + i] = o + i; idx[oi + i + 1] = o + (flip ? i + 2 : i + 1); idx[oi + i + 2] = o + (flip ? i + 1 : i + 2); }
      oi += I ? I.count : n; o += n;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    return g;
  }
  // the same parts worn out: grime and scorching in patches, rust on the metal, holes worn through cloth, leather and mail
  const HOLED = { cloth: 1, quilt: 1, lea: 1, mail: 1, trim: 1, pad: 1, lin: 1, hide: 1 }, NORUST = { pcloth: 1, pquilt: 1, limb: 1, shoe: 1 };
  function damage(g, role) {
    const P0 = g.attributes.position, C0 = g.attributes.color, n = P0.count, col = new Float32Array(n * 3), rust = COL.rust;
    for (let i = 0; i < n; i++) {
      const x = P0.getX(i), y = P0.getY(i), z = P0.getZ(i), d = Math.max(0, nz2(x * 9 + 4.1, y * 9 + 1.3, z * 9 + 2.7)), s = Math.max(0, nz2(x * 23 + 1, y * 21, z * 25 + 3));
      let r = C0.getX(i), gg = C0.getY(i), bb = C0.getZ(i); const l = (r + gg + bb) / 3;
      r += (l - r) * 0.45; gg += (l - gg) * 0.45; bb += (l - bb) * 0.45;
      const k = 0.62 - d * 0.32 - s * 0.12; r *= k; gg *= k; bb *= k;
      if ((!HOLED[role] && !NORUST[role]) || role === 'mail') { const t = Math.min(0.6, d * 0.9); r += (rust.r * 0.7 - r) * t; gg += (rust.g * 0.7 - gg) * t; bb += (rust.b * 0.7 - bb) * t; }
      col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = bb;
    }
    const h = new THREE.BufferGeometry(); for (const k in g.attributes) if (k !== 'color') h.setAttribute(k, g.attributes[k]); h.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const I = g.index.array, out = [];
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i], b2 = I[i + 1], c = I[i + 2];
      if (HOLED[role]) { const x = (P0.getX(a) + P0.getX(b2) + P0.getX(c)) / 3, y = (P0.getY(a) + P0.getY(b2) + P0.getY(c)) / 3, z = (P0.getZ(a) + P0.getZ(b2) + P0.getZ(c)) / 3; if (nz2(x * 17 + 0.3, y * 17 + 5.1, z * 17 + 1.7) > 0.5) continue; }
      out.push(a, b2, c);
    }
    h.setIndex(out); h.computeBoundingSphere();
    return h;
  }
  const BUILT = {};
  function built(slot, mat, broken) {
    const k = slot + ':' + mat + (broken ? ':x' : '');
    if (BUILT[k]) return BUILT[k];
    if (broken) { const B0 = built(slot, mat, false); return (BUILT[k] = { list: B0.list.map((it) => ({ bone: it.bone, role: it.role, g: damage(it.g, it.role) })), tris: B0.tris }); }
    const t0 = performance.now(), b = builder();
    try { P[slot][mat](b); } catch (e) { console.warn('armorlook: ' + k, e); }
    const by = {}; for (const p of b.parts) { const kk = p.bone + '|' + p.role; (by[kk] || (by[kk] = [])).push(p); }
    const out = { list: [], tris: 0 };
    for (const kk in by) { const [bone, role] = kk.split('|'), g = mergeParts(by[kk]); out.list.push({ bone, role, g }); out.tris += g.index.count / 3 * (bone === 'S' || bone === 'E' || bone === 'N' || bone === 'T' || bone === 'K' ? 2 : 1); }
    AL.stats.tris[k] = Math.round(out.tris); AL.stats.ms[k] = Math.round(performance.now() - t0);
    return (BUILT[k] = out);
  }
  AL.built = built;
  // The piece as it is worn by who wears the clothes of classlook1.js (AL.P1, armorlook1.js): made for where his shoulders are, its
  // parts by bone, surface and whether they bend with the joints
  const FITTED = {};
  function fitted(slot, mat, broken, cls) {
    const AV = G.avatar, f = AL.P1 && AL.P1[slot] && AL.P1[slot][mat], at = AV.SHAPE[cls] && AV.SHAPE[cls].at; if (!f || !at) return null;
    const k = slot + ':' + mat + (slot === 'chest' || slot === 'hands' ? ':' + at.join() : '') + (broken ? ':x' : ''); if (FITTED[k]) return FITTED[k];
    if (broken) { const F0 = fitted(slot, mat, false, cls); return (FITTED[k] = { list: F0.list.map((q) => Object.assign({}, q, { g: damage(q.g, slot === 'feet' && q.role === 'hide' ? 'shoe' : q.role) })), tris: F0.tris }); }
    const t0 = performance.now(), T = AV.K1.workshop(at), out = { list: [], tris: 0 }; f(T);
    // (one shape for each surface on a limb, the stiff with what bends: what is stiff goes wholly with its own joint)
    const ON = slot === 'legs' ? { Kl: 'Tl', Kr: 'Tr' } : slot === 'hands' ? { Nl: 'El', Nr: 'Er' } : {}, AT = { B: 0, C: 1, Sl: 3, Sr: 4, El: 5, Er: 6, Nl: 7, Nr: 8, Tl: 9, Tr: 10, Kl: 11, Kr: 12 }, by = new Map();
    for (const [kk, list] of T.parts) { const [b0, role, b] = kk.split('|'), bone = ON[b0] || b0, k2 = bone + '|' + role; let q = by.get(k2); if (!q) by.set(k2, (q = { bone, role, bend: false, l: [] })); if (b === '1' || bone !== b0) q.bend = true; for (const p of list) q.l.push({ g: p.g, w: p.w || (() => [[AT[b0], 1]]) }); }
    for (const q of by.values()) { const g = AV.K1.together(q.l, T.org(q.bone), q.bend); out.list.push({ bone: q.bone, role: q.role, bend: q.bend, g }); out.tris += g.index.count / 3; }
    (AL.stats.fit || (AL.stats.fit = {}))[k] = [Math.round(out.tris), Math.round(performance.now() - t0)]; return (FITTED[k] = out);
  }
  AL.fitted = fitted;

  // ---- the materials of a figure: one per role, rarity and state (each figure its own: your own body's glow, pstatus.js) ----
  const ROLE = {
    cloth: { tex: 'wool', ns: 0.8, r: 1, m: 0, t: 0.32 }, quilt: { tex: 'al_quilt', ns: 0.9, r: 1, m: 0, t: 0.32 },
    lea: { tex: 'leather', ns: 0.7, r: 0.8, m: 0, t: 0.28 }, glove: { tex: 'glove', ns: 0.7, r: 0.78, m: 0, t: 0.26 },
    mail: { tex: 'al_mail', ns: 1, r: 1, m: 1, mm: 1, t: 0.34 }, scale: { tex: 'al_scale', ns: 1, r: 1, m: 1, t: 0.32 },
    steel: { tex: 'steel', ns: 0.14, r: 0.6, m: 0.8, noMap: 1, t: 0.38 }, fit: { r: 0.48, m: 0.8, t: 0.22 },
    trim: { tex: 'weave', ns: 0.6, r: 0.95, m: 0, dye: 1 }, pad: { tex: 'weave', ns: 0.8, r: 1, m: 0, pad: 1 }, lin: { tex: 'weave', ns: 0.8, r: 1, m: 0, t: 0.16 },
    // (AL.P1's own: iron, leather, and the clothes under them in the class's colour)
    iron: { tex: 'k1_iron', ns: 0.7, r: 0.6, m: 0.92, t: 0.36 }, hide: { tex: 'leather', ns: 0.9, r: 0.8, m: 0, t: 0.26 },
    pcloth: { tex: 'k1_cloth', ns: 0.9, r: 1, m: 0, pad: 1 }, limb: { tex: 'k1_limb', ns: 1, r: 1, m: 0, pad: 1 }, pquilt: { tex: 'al_quilt', ns: 0.9, r: 1, m: 0, pad: 1 },
  };
  const BROKE = new THREE.Color(0.62, 0.57, 0.52), DYE0 = new THREE.Color(0.55, 0.5, 0.44);
  AL.tintOf = (role, rar, broken, cls) => {
    const R = ROLE[role] || ROLE.fit, c = new THREE.Color(1, 1, 1);
    if (R.pad) { const PAL = G.avatar.PAL && G.avatar.PAL[cls]; c.setHex(PAL ? PAL.main : 0x4a4038); return broken ? c.multiplyScalar(0.6) : c; }
    if (broken) return R.dye ? c.copy(DYE0).multiplyScalar(0.7) : c.copy(BROKE);
    const rc = rar && rar !== 'common' && G.RARITY[rar] ? new THREE.Color(G.RARITY[rar].color) : null;
    if (R.dye) return rc ? c.copy(rc).multiplyScalar(0.6) : c.copy(DYE0).multiplyScalar(1.3);
    if (rc) c.lerp(rc, R.t);
    return c;
  };
  function matOf(J, role, rar, broken, base, how) {
    const key = (how || '') + role + '|' + rar + '|' + (broken ? 1 : 0) + (base ? '|b' + base.getHexString() : '') + '|' + (J.dressCls || '');
    const mc = J.alMats || (J.alMats = {}); if (mc[key]) return mc[key];
    const R = ROLE[role] || ROLE.fit, m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: R.r, metalness: R.m, vertexColors: !base });
    m.color.copy(AL.tintOf(role, rar, broken, J.dressCls)); if (base) m.color.multiply(base);
    if (broken) { m.roughness = Math.min(1, R.r * 1.35 + 0.1); m.metalness = R.m * 0.55; }
    const t = R.tex && G.GFX && G.GFX.tex ? G.GFX.tex(R.tex) : null;
    if (t) { if (!R.noMap) m.map = t.map; m.normalMap = t.normalMap; m.roughnessMap = t.orm; m.aoMap = t.orm; if (R.mm) m.metalnessMap = t.orm; m.normalScale.set(R.ns, R.ns); }
    m.userData.al = 1;
    return (mc[key] = m);
  }
  AL.matOf = matOf;

  // ---- on a figure ----
  const bonesOf = (J) => ({ H: [J.head], C: [J.chest], B: [J.body], S: J.arms.map((a) => a.sh), E: J.arms.map((a) => a.el), N: J.arms.map((a) => a.hand), T: J.legs.map((l) => l.hip), K: J.legs.map((l) => l.kn) });
  const EMPTY = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3)); g.setIndex([]); return g; })();
  const CUT = new WeakMap();
  // a shape cut along keep()'s edge (in the bone's frame, m4): a triangle across it is cut in two there, so that the edge is a clean line;
  // one all on a side goes by its middle. lift(p): what is left moved a little there. The shape itself when nothing goes and none is moved
  function cutGeo(g0, m4, keep, key, lift) {
    let M = CUT.get(g0); if (!M) CUT.set(g0, (M = new Map()));
    const kk = key + '|' + m4.elements.map((e) => e.toFixed(4)).join(',');
    if (M.has(kk)) return M.get(kk);
    // (none of it kept: nothing to go through)
    if (keep === NONE && (g0.index || g0.attributes.position).count > 2) { M.set(kk, EMPTY); return EMPTY; }
    const P0 = g0.attributes.position, I = g0.index, n = I ? I.count : P0.count, N = P0.count, v = V3(), w = V3(), q = V3(), out = [], K = new Int8Array(N), more = [], seen = new Map();
    const whole = Object.values(g0.attributes).some((a) => a.isInterleavedBufferAttribute);
    const kept = (i) => { if (!K[i]) { v.fromBufferAttribute(P0, i).applyMatrix4(m4); K[i] = keep(v.x, v.y, v.z) ? 1 : -1; } return K[i] > 0; };
    // the point of the side a - b (a kept, b not) where the edge crosses it: a corner of its own, one for both the triangles of that side
    const cross = (a, b) => {
      const k = a * N + b; let i = seen.get(k); if (i !== undefined) return i;
      let lo = 0, hi = 1; w.fromBufferAttribute(P0, a).applyMatrix4(m4); q.fromBufferAttribute(P0, b).applyMatrix4(m4);
      for (let s = 0; s < 10; s++) { const t = (lo + hi) / 2; v.lerpVectors(w, q, t); if (keep(v.x, v.y, v.z)) lo = t; else hi = t; }
      i = N + more.length; more.push([a, b, lo]); seen.set(k, i); return i;
    };
    let cut = 0;
    for (let i = 0; i + 2 < n; i += 3) {
      const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2;
      const s = whole ? 0 : kept(a) + kept(b) + kept(c);
      if (s === 1) { const [p, r, t] = kept(a) ? [a, b, c] : kept(b) ? [b, c, a] : [c, a, b]; out.push(p, cross(p, r), cross(p, t)); cut++; continue; }
      if (s === 2) { const [d, p, r] = !kept(a) ? [a, b, c] : !kept(b) ? [b, c, a] : [c, a, b], e = cross(r, d); out.push(p, r, e, p, e, cross(p, d)); cut++; continue; }
      v.fromBufferAttribute(P0, a).add(w.fromBufferAttribute(P0, b)).add(q.fromBufferAttribute(P0, c)).multiplyScalar(1 / 3).applyMatrix4(m4);
      if (keep(v.x, v.y, v.z)) out.push(a, b, c); else cut++;
    }
    let g = g0;
    if (cut && !out.length) g = EMPTY;
    else if (cut || (lift && !whole)) {
      g = new THREE.BufferGeometry();
      for (const k in g0.attributes) {
        const a0 = g0.attributes[k], z = a0.itemSize; if (whole || !(more.length || (lift && k === 'position'))) { g.setAttribute(k, a0); continue; }
        const A = a0.array, B = new A.constructor((N + more.length) * z); B.set(A.length > N * z ? A.subarray(0, N * z) : A);
        more.forEach(([a, b, t], i) => { for (let j = 0; j < z; j++) B[(N + i) * z + j] = A[a * z + j] + (A[b * z + j] - A[a * z + j]) * t; });
        g.setAttribute(k, new THREE.BufferAttribute(B, z, a0.normalized));
      }
      if (lift && !whole) { const p = g.attributes.position, back = new THREE.Matrix4().copy(m4).invert(); for (let i = 0; i < p.count; i++) { lift(v.fromBufferAttribute(p, i).applyMatrix4(m4)); v.applyMatrix4(back); p.setXYZ(i, v.x, v.y, v.z); } }
      g.setIndex(out); if (!g0.boundingSphere) g0.computeBoundingSphere(); g.boundingSphere = g0.boundingSphere.clone(); }
    M.set(kk, g);
    return g;
  }
  AL.cutGeo = cutGeo;
  // every mesh hanging on a bone (not those of the bones below it, nor the armour), its place in the bone's frame, whether the class
  // put it on
  function walkBone(bone, stop, dressed, fn) {
    const go = (o, m4, dr) => {
      for (const c of o.children) {
        if (stop.has(c) || (c.userData && (c.userData.al || c.userData.pack))) continue;
        c.updateMatrix(); const m = m4 ? new THREE.Matrix4().multiplyMatrices(m4, c.matrix) : c.matrix.clone(), d = dr || dressed.has(c);
        if (c.isMesh) fn(c, m, d);
        go(c, m, d);
      }
    };
    go(bone, null, false);
  }
  const NONE = () => false;
  // the class's clothes under the armour: what each worn slot cuts away (in the bone's frame)
  // The helms with a mantle over the shoulders: what a class wears over its shirt lies as high as it, one through the other. A cape or a
  // haori is raised off it, a jacket is drawn in under it (by so much)
  const MANTLE = { cloth: 1, chain: 1, plate: 1 }, LIFT = { sniper: 0.02, blade: 0.02, mage: 0.02, grenadier: -0.016, priest: 0.02, para: -0.016, engineer: -0.012 };
  const overMantle = (up) => (p) => { const k = up * ksm(0.12, 0.26, p.y), y = p.y - 0.18, l = Math.hypot(p.x, y, p.z) || 1; p.x += p.x / l * k; p.y += y / l * k; p.z += p.z / l * k; };
  // (AV.DRESS: a coat's skirts or a robe hang out from under the armour on the breast; at the hips, where its own skirt and its tassets
  // lie, they and the legs of the trousers are drawn in under it. ox, oy: the bone's own place from the pelvis)
  const underTassets = (ox, oy) => (p) => { const y = p.y + oy, x = p.x + ox, k = 1 - ksm(-0.2, -0.42, y); if (k <= 0) return; const w = 0.138 + 0.018 * ksm(0.02, -0.1, y) + 0.05 * ksm(-0.1, -0.3, y), r = Math.hypot(x / w, p.z / (w * 0.8)); if (r <= 1) return; const f = 1 - k + k * (0.82 + 0.18 * r) / r; p.x = x * f - ox; p.z *= f; };
  function cutRules(spec, own) {
    // (fitted pieces of cloth are worn over the class's clothes: they cut nothing)
    const on = (sl) => { const p = spec[SLOTS.indexOf(sl)]; return !!p && !(own && AL.P1 && sl !== 'head' && p.mat === 'cloth'); }, R = {};
    const and = (k, part, fn) => { const r = R[k] || (R[k] = {}); const prev = r[part]; r[part] = prev === NONE || fn === NONE ? NONE : prev ? ((x, y, z) => prev(x, y, z) && fn(x, y, z)) : fn; };
    if (on('head')) { and('H', 'dress', NONE); and('H', 'base', NONE); and('C', 'dress', (x, y, z) => { const r = Math.hypot(x, z); return !(r < 0.17 && y > 0.46 + 0.05 * ksm(0.11, 0.17, r)); }); }
    if (on('chest')) { and('C', 'dress', NONE); and('S', 'dress', NONE); and('B', 'dress', own ? (on('legs') ? NONE : (x, y) => y < -0.03) : (x, y) => y < -0.26); }
    if (on('legs')) { and('T', 'dress', NONE); and('B', 'dress', (x, y) => y > -0.06); and('K', 'dress', (x, y) => y < -0.36); }
    if (on('hands')) { and('E', 'dress', NONE); and('N', 'dress', NONE); if (own && AL.P1) and('S', 'dress', (x, y) => y > -0.35); }
    if (on('feet')) and('K', 'dress', (x, y) => y > -0.22);
    return R;
  }
  function cutClothes(J, spec, S) {
    const own = !!J.cutNew, fit = own && !!AL.P1, hard = (i) => !!spec[i] && !(fit && spec[i].mat === 'cloth'), under = own && hard(SLOTS.indexOf('chest')), R = cutRules(spec, own), BN = bonesOf(J), up = spec[0] && MANTLE[spec[0].mat] && !hard(SLOTS.indexOf('chest')) ? LIFT[J.dressCls] || 0 : 0, all = new Set(), dressed = new Set(J.dressed || []), base = new Set(J.M ? Object.values(J.M) : []);
    for (const k in BN) for (const b of BN[k]) all.add(b);
    if (under && !R.T) R.T = { dress: () => true };
    for (const k in R) for (const bone of BN[k]) {
      const ox = k === 'T' ? (bone === BN.T[0] ? -0.1 : 0.1) : 0, in1 = under && (k === 'B' || (k === 'T' && !hard(SLOTS.indexOf('legs')))) ? underTassets(ox, ox ? -0.06 : 0) : null;
      const stop = new Set(all); stop.delete(bone);
      walkBone(bone, stop, dressed, (o, m4, d) => {
        const keep = d ? R[k].dress : R[k].base;
        // (what the class hid under its own pieces is back where ours cover the bone, the head aside)
        if (!d && !fit && k !== 'H' && !o.visible && base.has(o.material) && !(own && o.material === J.M.boot && !spec[SLOTS.indexOf('feet')])) { S.vis.push([o, o.visible]); o.visible = true; }
        if (!keep || !o.geometry || !o.geometry.attributes.position) return;
        const g = cutGeo(o.geometry, m4, keep, k + (d ? 'd' : 'b') + ':' + spec.map((p) => (p ? (p.mat === 'cloth' ? 2 : 1) : 0)).join('') + (up ? 'm' + up : '') + (in1 ? 'u' + ox : ''), up && d && k === 'C' ? overMantle(up) : d ? in1 : null);
        if (g !== o.geometry) { S.trim.push([o, o.geometry]); o.geometry = g; }
      });
    }
  }
  // the hand and the boot of the figure worn as the piece's glove and shoe
  function wearBase(J, p, S) {
    const sw = BASE[p.slot] && BASE[p.slot][p.mat]; if (!sw || !J.M) return;
    const bones = p.slot === 'hands' ? J.arms.map((a) => a.hand) : J.legs.map((l) => l.kn), m0 = p.slot === 'hands' ? J.M.glove : J.M.boot, m = matOf(J, sw[0], p.rar, p.broken, sw[1]);
    for (const bone of bones) for (const c of bone.children) if (c.isMesh && c.material === m0) { S.swap.push([c, c.material]); c.material = m; }
  }
  // the common suit where the armour lies over it (between its pieces, under their edges): the dark wool worn under armour, only a
  // touch of the class's colour left in it
  const UNDER = CC(0x342e28);
  function wearUnder(J, spec, S) {
    const m0 = J.M && J.M.suit; if (!m0) return;
    const on = (sl) => !!spec[SLOTS.indexOf(sl)], bones = new Set();
    if (on('chest')) { bones.add(J.chest); bones.add(J.body); for (const a of J.arms) bones.add(a.sh); }
    if (on('hands')) for (const a of J.arms) bones.add(a.el);
    if (on('legs')) { bones.add(J.body); for (const l of J.legs) { bones.add(l.hip); bones.add(l.kn); } }
    if (on('feet')) for (const l of J.legs) bones.add(l.kn);
    if (!bones.size) return;
    const mc = J.alMats || (J.alMats = {}), key = 'under|' + (J.dressCls || '') + '|' + m0.color.getHexString();
    const m = mc[key] || (mc[key] = (() => { const u = m0.clone(); u.color.lerp(UNDER, 0.7); u.userData.al = 1; return u; })());
    for (const bone of bones) for (const c of bone.children) if (c.isMesh && c.material === m0) { S.swap.push([c, c.material]); c.material = m; }
  }

  // the head under a helm: the man's own (avatar.js MEN), bare already but for the heavy's, whose great helm hid it; the helm sits a
  // little lower on a true head than on the common one it was made on
  function headOf(J, S) {
    const h = S.hold[J.head.uuid]; if (h) h.position.set(0, -0.02, 0.004);
    if (J.near || J.menOn) return;
    const o = G.avatar.Men.mesh(J, J.dressCls); if (o) { const g = new THREE.Group(); g.userData.al = 1; g.add(o); J.head.add(g); S.groups.push(g); }
  }

  function holder(S, bone, mirror) {
    const k = bone.uuid; if (S.hold[k]) return S.hold[k];
    const g = new THREE.Group(); g.userData.al = 1; if (mirror) g.scale.x = -1; bone.add(g); S.groups.push(g);
    return (S.hold[k] = g);
  }
  // (the mail or the cloth that hangs from a helm goes in under the pieces on the shoulders)
  const IDM = new THREE.Matrix4(), ALL = () => true, tucked = (p) => { const x = Math.abs(p.x), e = 0.115; if (x > e) p.x = Math.sign(p.x) * (e + (x - e) * 0.2); };
  const WIDE = { mage: 1, priest: 1 };
  // (the joints' matrices are kept as long as the clothes are: KC.undo runs when they come off)
  function fit(J, F, p, S) {
    const KC = kc(), B = { B: J.body, C: J.chest, Sl: J.arms[0].sh, Sr: J.arms[1].sh, El: J.arms[0].el, Er: J.arms[1].el, Nl: J.arms[0].hand, Nr: J.arms[1].hand, Tl: J.legs[0].hip, Tr: J.legs[1].hip, Kl: J.legs[0].kn, Kr: J.legs[1].kn };
    if (!J.alSk) { J.alSk = {}; KC.undo(J, () => { J.alSk = null; }); }
    // (cloth goes over the class's own clothes, where those let it: not under a robe's skirts, in its wide sleeves, under its cape)
    const wide = p.mat === 'cloth' && { legs: J.drape ? 'TKB' : '', hands: WIDE[J.dressCls] ? 'E' : '', chest: WIDE[J.dressCls] ? 'S' : '' }[p.slot] || '';
    for (const q of F.list) {
      if (wide.includes(q.bone[0]) && !(p.slot === 'chest' && S.hardChest)) continue;
      if (p.slot === 'legs' && q.bone === 'B' && S.hardChest) continue;   // (their belt, under what hangs from the breast's)
      const m = matOf(J, q.role, p.rar, p.broken, null, q.bend ? 'bent' : 'fit'), o = q.bend ? KC.bent(q.g, m, J.alSk[q.bone] || (J.alSk[q.bone] = KC.bend(J, B[q.bone]))) : new THREE.Mesh(q.g, m);
      o.castShadow = true; o.frustumCulled = false; o.userData.al = 1; o.userData.alFit = 1; o.userData.alSlot = p.slot; o.userData.alRole = q.role;
      const k = 'fit' + q.bone; if (!S.hold[k]) { const g = (S.hold[k] = new THREE.Group()); g.userData.al = 1; B[q.bone].add(g); S.groups.push(g); } S.hold[k].add(o);
    }
  }
  function wear(J, code) {
    const spec = AL.decode(code);
    if (!spec.some(Boolean)) { J.alOn = null; return; }
    const t0 = performance.now(), S = (J.alOn = { groups: [], trim: [], swap: [], vis: [], hold: {}, code });
    cutClothes(J, spec, S); wearUnder(J, spec, S);
    const BN = bonesOf(J);
    for (const p of spec) {
      if (!p) continue;
      const F0 = J.cutNew && AL.P1, hc = F0 && spec[1] && spec[1].mat !== 'cloth'; S.hardChest = hc; const F = F0 ? fitted(p.slot, p.mat, p.broken, J.dressCls) : null;
      if (F) { fit(J, F, p, S); if (p.slot === 'hands' && p.mat !== 'cloth') wearBase(J, p, S); continue; }
      const B = built(p.slot, p.mat, p.broken);
      for (const it of B.list) BN[it.bone].forEach((bone, i) => {
        const tuck = it.bone === 'C' && p.slot === 'head' && hc && spec[1].mat !== 'chain';
        const m = new THREE.Mesh(tuck ? cutGeo(it.g, IDM, ALL, 'tuck', tucked) : it.g, matOf(J, it.role, p.rar, p.broken));
        m.castShadow = true; m.frustumCulled = false; m.userData.al = 1; m.userData.alSlot = p.slot; m.userData.alRole = it.role;
        holder(S, bone, BN[it.bone].length === 2 && i === 0).add(m);
      });
      wearBase(J, p, S);
    }
    if (spec[0]) headOf(J, S);
    AL.stats.wearMs = Math.round(performance.now() - t0);
  }
  // your own body's materials that a buff lights (pstatus.js): the armour's with them
  function glowMats(J) {
    const AV = G.avatar; if (!AV || J !== AV._J || !AV.mats) return;
    const s = new Set(AV.mats); J.body.parent.traverse((o) => { const m = o.material; if (o.isMesh && m && m.emissive && m.userData && m.userData.al && !s.has(m)) { s.add(m); } });
    if (J.alMats) for (const k in J.alMats) { const m = J.alMats[k]; if (m.emissive && !s.has(m) && m.emissive.getHex() === 0) s.add(m); }
    AV.mats = [...s];
  }
  AL.strip = (J) => {
    const S = J && J.alOn; if (!S) return;
    for (const g of S.groups) if (g.parent) g.parent.remove(g);
    for (let i = S.trim.length - 1; i >= 0; i--) S.trim[i][0].geometry = S.trim[i][1];
    for (let i = S.swap.length - 1; i >= 0; i--) S.swap[i][0].material = S.swap[i][1];
    for (let i = S.vis.length - 1; i >= 0; i--) S.vis[i][0].visible = S.vis[i][1];
    J.alOn = null;
  };
  AL.redress = (J) => { if (J && J.alCode && J.alCode !== '-----') { wear(J, J.alCode); glowMats(J); } };
  // put on what is worn (equip: P.equip, or a code); nothing done when it is what the figure already wears
  AL.sync = (J, x) => {
    if (!J || !J.chest) return;
    const code = typeof x === 'string' ? (x.length === 5 ? x : '-----') : AL.code(x);
    if (code === (J.alCode || '-----')) return;
    G.avatar.unshape(J); AL.strip(J); J.alCode = code; wear(J, code); G.avatar.shape(J); glowMats(J);
  };
  // ---- the arms seen in first person (weapons.js W.mats, which every arm of the view models wears): the glove and the bracer from the
  // hands' piece, the sleeve from the chest's. Their shapes stay the view models' own; their colours and surfaces become the piece's
  // (only surfaces of the same kind swapped in: no shader is made again), coated by the rarity like the body's
  const FPL = {
    // [texture, colour, roughness, metalness, role]
    glove: { cloth: [null, 0x6a5e4c, 0.95, 0, 'cloth'], leather: [null, 0x5e4430, 0.72, 0, 'glove'], scale: [null, 0x46342a, 0.72, 0, 'glove'], chain: [null, 0x7a7e84, 0.5, 0.75, 'mail'], plate: [null, 0x50545a, 0.5, 0.85, 'steel'] },
    bracer: { cloth: ['wool', 0x6e6250, 1, 0, 'cloth'], leather: ['leather', 0x56402c, 0.85, 0, 'lea'], scale: ['al_scale', 0x80807a, 1, 1, 'scale'], chain: ['al_mail', 0x8c9096, 1, 1, 'mail'], plate: ['steel', 0x5c6065, 0.58, 0.8, 'steel'] },
    sleeve: { cloth: ['al_quilt', 0x837358, 1, 0, 'quilt'], leather: ['leather', 0x56402c, 0.85, 0, 'lea'], scale: ['al_scale', 0x80807a, 1, 1, 'scale'], chain: ['al_mail', 0x8c9096, 1, 1, 'mail'], plate: ['steel', 0x5c6065, 0.58, 0.8, 'steel'] },
  };
  const FPS = { glove: 'hands', bracer: 'hands', sleeve: 'chest' };
  // the class's own cloth on the arms where no armour is worn: { sleeve, bracer: [texture, colour, roughness] } ('cuff': braidCuff)
  const FPC = { priest: { sleeve: ['wool', 0x9a8e74, 1], bracer: ['cuff', 0xb8ac92, 1] },
    para: { sleeve: ['weave', 0x1c6e7c, 1], bracer: ['leather', 0x50341f, 0.85] },
    engineer: { sleeve: ['skin', 0xb08468, 0.8], bracer: ['leather', 0x66482c, 0.9] } };
  // the priest's cuffs: wool of the vestment with bands of gold braid woven round them, a line of stitches at each side
  let cuffTex = null;
  function braidCuff() {
    if (cuffTex) return cuffTex;
    const c = document.createElement('canvas'), n = 256, g = (c.width = c.height = n) && c.getContext('2d'), h = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5; return s - Math.floor(s); };
    g.fillStyle = '#c9bea4'; g.fillRect(0, 0, n, n);
    for (let y = 0; y < n; y += 4) for (let x = 0; x < n; x += 4) { const k = h(x, y); g.fillStyle = ((x + y) >> 2) % 2 ? `rgba(70,54,30,${0.1 + 0.16 * k})` : `rgba(255,248,226,${0.05 + 0.13 * k})`; g.fillRect(x, y, 4, 4); }
    const y0 = 78, w = 100; g.fillStyle = '#5a3e18'; g.fillRect(0, y0, n, w);
    g.lineCap = 'butt'; g.strokeStyle = '#a87e34'; g.lineWidth = 11; for (const y of [y0 + 7, y0 + w - 7]) { g.beginPath(); g.moveTo(0, y); g.lineTo(n, y); g.stroke(); }
    g.lineWidth = 8; g.strokeStyle = '#b88e42'; for (let x = 0; x < n; x += 64) { g.beginPath(); g.moveTo(x, y0 + w / 2); g.lineTo(x + 32, y0 + 17); g.lineTo(x + 64, y0 + w / 2); g.lineTo(x + 32, y0 + w - 17); g.closePath(); g.stroke(); g.fillStyle = '#c8a050'; g.beginPath(); g.arc(x + 32, y0 + w / 2, 8, 0, 7); g.fill(); }
    for (let i = 0; i < 1500; i++) { g.fillStyle = h(i, 3) > 0.5 ? 'rgba(255,226,150,0.2)' : 'rgba(30,18,4,0.26)'; g.fillRect((h(i, 1) * n) | 0, y0 + ((h(i, 2) * w) | 0), 7, 2); }
    g.fillStyle = '#6e5c3c'; for (let x = 0; x < n; x += 16) for (const y of [y0 - 15, y0 + w + 11]) g.fillRect(x, y, 9, 4);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (cuffTex = t);
  }
  let fpCode = null, fpKeep = null;
  AL.fp = (equip) => {
    const W = G.weapons && G.weapons.mats; if (!W || !W.glove) return;
    const code = typeof equip === 'string' ? equip : AL.code(equip), cls = (G.player && G.player.cls) || '', own = FPC[cls], sub = code[1] + code[3] + (own ? cls : '');
    if (sub === fpCode) return;
    fpCode = sub;
    const spec = AL.decode(code);
    if (!fpKeep) { fpKeep = {}; for (const k in FPL) { const m = W[k]; if (m) fpKeep[k] = { color: m.color.clone(), r: m.roughness, mt: m.metalness, map: m.map, nm: m.normalMap, rm: m.roughnessMap, ao: m.aoMap }; } }
    for (const k in FPL) {
      const m = W[k], o = fpKeep[k]; if (!m || !o) continue;
      m.color.copy(o.color); m.roughness = o.r; m.metalness = o.mt; m.map = o.map; m.normalMap = o.nm; m.roughnessMap = o.rm; m.aoMap = o.ao;
      const p = spec[SLOTS.indexOf(FPS[k])], L = p && FPL[k][p.mat];
      if (!L) {
        const q = !p && own && own[k], t = q && o.map && o.nm && o.rm && o.ao && G.GFX && G.GFX.tex ? G.GFX.tex(q[0] === 'cuff' ? 'wool' : q[0]) : null; if (!q) continue;
        m.color.setHex(q[1]); m.roughness = q[2]; if (t && t.map && t.normalMap && t.orm) { m.map = q[0] === 'cuff' ? braidCuff() : t.map; m.normalMap = t.normalMap; m.roughnessMap = t.orm; m.aoMap = t.orm; }
        continue;
      }
      m.color.setHex(L[1]).multiply(AL.tintOf(L[4], p.rar, p.broken));
      m.roughness = p.broken ? Math.min(1, L[2] * 1.3 + 0.1) : L[2]; m.metalness = L[3] * (p.broken ? 0.55 : 1);
      const t = L[0] && o.map && o.nm && o.rm && o.ao && G.GFX && G.GFX.tex ? G.GFX.tex(L[0]) : null;
      if (t && t.map && t.normalMap && t.orm) { m.map = t.map; m.normalMap = t.normalMap; m.roughnessMap = t.orm; m.aoMap = t.orm; }
    }
  };
  // everything of it that is cut once, piece by piece - the pieces whole, the faces under a helm, the pieces broken - made between the start
  // and the first area (warmup.js W.later), not when one is first picked up (a head or a chest took a few tenths of a second)
  AL.pieces = function () {
    const l = [];
    for (const s of SLOTS) for (const m of MATS) l.push({ k: 'armour ' + s + ' ' + m, ms: s === 'head' || s === 'chest' ? 80 : 25, run: () => built(s, m, false) });
    // (a face only for who may wear a helm: W.later.want)
    for (const c in G.avatar.Men.WHO) l.push({ k: 'face ' + c, ms: 130, of: [], run: () => G.avatar.Men.game(c) });
    const cls = () => (G.avatar._J && G.avatar._J.dressCls) || '';
    if (AL.P1) for (const s in AL.P1) for (const m of MATS) l.push({ k: 'fitted ' + s + ' ' + m, ms: s === 'chest' ? 60 : 30, run: () => fitted(s, m, false, cls()) });
    for (const s of SLOTS) for (const m of MATS) l.push({ k: 'broken ' + s + ' ' + m, ms: 15, run: () => built(s, m, true) });
    return l;
  };
  // figures in every material (each role's material, the faces, the cloth under), for the shaders to be made with the rest (warmup.js)
  AL.warmBodies = function () {
    const A = G.avatar, g = new THREE.Group();
    MATS.forEach((m, i) => {
      const F = A.buildFigure(); A.dress(F.J, i % 2 ? 'soldier' : 'mage');
      AL.sync(F.J, AL.make(SLOTS.map((s, k) => [s, m, RARS[(i + k) % RARS.length], k === 4])));
      F.root.traverse((o) => { o.frustumCulled = false; }); g.add(F.root);
    });
    return g;
  };
  AL._P = P;
  AL._kit = { builder, wrapT, trunkW, hipsW, headW, trunkSheet, bodyFn, headFn, cutRules };
})();
