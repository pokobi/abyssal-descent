'use strict';
// The two foes of 沈黙の図書館: what they are, their bodies, their blows, how they sound.
//   本の群れ   fifteen old books on the wing about a great one that stands open in their midst, an eye drawn in ink over its two pages. The
//             books are its body, each to be hit where it is seen; as it is hurt they drop out of the flock one by one, and lie on the floor
//   写字生     a monk who went on copying after everybody had gone: a habit stiff with ink, a desk hung on his neck, a long sheet running
//             down off it, a bundle of rolls on his back and a goose quill as long as an arm. Ink runs out of his eyes and his mouth
// What they do in their flight, their walk and their waiting is worked out by each screen from how the foe moves there, so a guest's copy
// does as the host's does. (Read after foemoves_h.js; the variants, which fieldvars.js makes for the foes read before it, are made here
// by the same sum.)
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, HB = X.HB, FF = G.FieldFoes, MV = G.FoeMoves;
  if (!HB || !FF || !MV) return;
  const { gk, sculpt, paint, xf, cmerge, flipX, sheet, put, joint, coat, mkMat, clock, fbm, vn, skeleton, trunkFn, pelvisFn, footFn, shinFn, upperArmFn, forearmFn, handFn, headFn, reach, step, gait, toSpine, hangAt } = HB;
  const H = MV.H, SS = () => G.GFX.S, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, R = U.rand, UP = V(0, 1, 0), WARN = 0xff6040;
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1), sm = (k) => k * k * (3 - 2 * k), lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const hsh = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const damp = (v, to, k, dt) => (dt ? U.damp(v, to, k, dt) : v);

  // ---------------------------------------------------------------- what they are
  const base = { variant: 'field', vicon: '', flyer: false, hover: false, big: false, elem: null, el: null, elRes: null, shield: 0, revive: false, dodge: false, aura: false, undead: false, frontArmor: 0, split: false, web: false, cloak: false, blink: false, color: null, eye: null, orn: null, special: false, fieldFoe: true, fields: ['library'] };
  const mine = [], add = (o) => { const d = Object.assign({}, base, o); d.minArea = d.unlockK * 5 + 1; d.desc += '\n【沈黙の図書館限定】'; G.ENEMIES.push(d); mine.push(d); return d; };
  add({ id: 'ff_bookswarm', plan: 'bat', look: 'bookswarm', nl: 'swarm', name: '飛び回る古書', icon: '📚', hp: 95, dmg: 12, speed: 8.2, size: 1, attack: 'pages', range: 18, cd: 2.8, ai: 'flyer', flyer: true, h: 1.35, sound: 'bookswarm', pitch: 1, unlockK: 1, rarity: 'uncommon', eye: '#d8541c',
    desc: '棚を離れて飛び回る古書の塊。列になって突っ込み、破れたページを飛ばし、頭上から降り注ぐ。真ん中の大きな本が弱点。' });
  add({ id: 'ff_scribe', plan: 'villager', look: 'scribe', nl: 'scribe', name: '死してなお書く写字生', icon: '📜', hp: 125, dmg: 13, speed: 4.2, size: 1, attack: 'inkthrow', range: 20, cd: 3.0, ai: 'ranged', h: 1.8, undead: true, sound: 'groan', pitch: 1.15, unlockK: 0, rarity: 'common', eye: '#c8b080',
    desc: '誰もいなくなった後も写本を続けた修道士。インクを浴びると足が鈍る。近づくと羽根ペンで払い、床に太い筆線を走らせる。' });
  // the variants: as fieldvars.js makes them
  const FV = G.FOE_VARY, VR = G.FieldVars;
  if (FV && VR) {
    VR.BODY.ff_bookswarm = ['bone'];   // (no bones to rise on)
    const tier = (r) => (G.RARITY && G.RARITY[r] ? G.RARITY[r].tier : 0);
    for (const d of mine) for (const v of G.ENEMY_VARIANTS) {
      if (v.key === 'normal') continue; if (!VR.fits(d, v.key)) { VR.left.push([d.id, v.key]); continue; }
      const s = FV.vary(d, v), unlockK = FV.unlockK[v.key], [text, home] = d.desc.split('\n');
      G.ENEMIES.push(Object.assign({}, d, s, { id: d.id + '_' + v.key, base: d.id, variant: v.key, unlockK, minArea: unlockK * 5 + 1, rarity: tier(d.rarity) > tier(s.rarity) ? d.rarity : s.rarity, desc: text + FV.varyDesc(v) + FV.elDesc(v.el) + (home ? '\n' + home : '') }));
    }
  }
  G.ENEMY_BY_ID = Object.fromEntries(G.ENEMIES.map((e) => [e.id, e]));

  // ---------------------------------------------------------------- shapes
  const _p = V(), _q = V(), _t = V(), _u = V(), _s = V();
  const crv = (P, t, out) => {
    const n = P.length - 1, x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), k = x - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)], k2 = k * k, k3 = k2 * k;
    const f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * k + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * k2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * k3);
    return out.set(f(0), f(1), f(2));
  };
  // a cord along a bent line through the points P, r thick (a number, or by how far along); o: sides, rings, flat, up
  function cord(P, r, o) {
    o = o || {}; const sides = o.sides || 6, rings = o.rings || Math.max(4, (P.length - 1) * 5), flat = o.flat || 1, rad = typeof r === 'number' ? () => r : r, pos = [], nor = [], uv = [], idx = [];
    _u.set(...(o.up || [0.13, 0.98, 0.11])).normalize();
    for (let j = 0; j <= rings; j++) {
      const t = j / rings; crv(P, t, _p); crv(P, Math.min(1, t + 0.004), _t); crv(P, Math.max(0, t - 0.004), _q); _t.sub(_q).normalize();
      _u.addScaledVector(_t, -_u.dot(_t)); if (_u.lengthSq() < 1e-6) _u.set(_t.y, _t.z, _t.x).addScaledVector(_t, -(_t.y * _t.x + _t.z * _t.y + _t.x * _t.z)); _u.normalize(); _s.crossVectors(_t, _u);
      const q = Math.max(0.0004, rad(t));
      for (let i = 0; i < sides; i++) { const a = i / sides * TAU, c = cos(a), s = sin(a); pos.push(_p.x + (_s.x * c + _u.x * s * flat) * q, _p.y + (_s.y * c + _u.y * s * flat) * q, _p.z + (_s.z * c + _u.z * s * flat) * q); const nx = _s.x * c * flat + _u.x * s, ny = _s.y * c * flat + _u.y * s, nz = _s.z * c * flat + _u.z * s, l = Math.hypot(nx, ny, nz) || 1; nor.push(nx / l, ny / l, nz / l); uv.push(i / sides, t * rings * 0.2); }
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + (i + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides); }
    for (const e of [0, 1]) { crv(P, e, _p); crv(P, e ? 0.99 : 0.01, _q); _t.subVectors(_p, _q).normalize(); const c = pos.length / 3; pos.push(_p.x, _p.y, _p.z); nor.push(_t.x, _t.y, _t.z); uv.push(0, 0); const f = e * rings * sides, first = pos.length / 3; for (let i = 0; i < sides; i++) { pos.push(pos[(f + i) * 3], pos[(f + i) * 3 + 1], pos[(f + i) * 3 + 2]); nor.push(_t.x, _t.y, _t.z); uv.push(0, 0); } for (let i = 0; i < sides; i++) { const a = first + i, b = first + (i + 1) % sides; if (e) idx.push(c, a, b); else idx.push(c, b, a); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  const flat = (c, j) => (x, y, z, nx, ny, nz, o) => { const k = 1 + (j || 0) * (fbm(x * 40, y * 40, z * 40) - 0.5) * 2; o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; };
  const white = (g) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.computeBoundingSphere(); return g; };
  const named = (Gm) => { for (const k in Gm) if (Gm[k] && Gm[k].isBufferGeometry) Gm[k].name = 'nl_' + k; return Gm; };

  // ---------------------------------------------------------------- the picture of the pages, and of the boards
  // pages: the upper half the great book's two pages (lines of writing, and over them the eye), the lower left one page of writing, the
  // lower right blank paper (its edges: fine lines, the leaves)
  // (a table of chances looked up, and a grain made of it: half a million of them are asked for)
  const TAB = new Float32Array(16384); { let q = 7919; for (let i = 0; i < 16384; i++) { q = (q * 48271) % 2147483647; TAB[i] = q / 2147483647; } }
  const tab = (a, b) => TAB[((Math.floor(b * 7) & 127) << 7) | (Math.floor(a) & 127)], vt = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), p = (j & 127) << 7, q = ((j + 1) & 127) << 7, m = i & 127, n = (i + 1) & 127; return (TAB[p | m] * (1 - u) + TAB[p | n] * u) * (1 - v) + (TAB[q | m] * (1 - u) + TAB[q | n] * u) * v; };
  const grain = (x, y, z) => { x += 13.1 * (z || 0); y += 7.7 * (z || 0); return vt(x, y) * 0.55 + vt(x * 2.1, y * 2.1) * 0.29 + vt(x * 4.3, y * 4.3) * 0.16; };
  // (three pages of it of writing, js/oddscript.js, drawn once and looked up)
  const PGS = 256, script = (x, y, rows, seed) => {   // 0..1: how much ink of a page of writing at x, y (0..1 of the page)
    const D = gk('nl_ink', () => { const c = document.createElement('canvas'); c.width = PGS * 3; c.height = PGS; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, PGS * 3, PGS); for (let p = 0; p < 3; p++) { const n = p < 2 ? 13 : 11, h = PGS * 0.84 / n; for (let r = 0; r < n; r++) { let X = PGS * (p === 2 && r < 2 ? 0.31 : 0.13); const e = PGS * (r % 5 === 4 ? 0.6 : 0.89); for (let w = 0; w < 9; w++) { const k = 'nl' + p + '-' + r + '-' + w, l = G.Odd.len(k, h * 0.62); if (X + l > e) break; G.Odd.text(g, k, p * PGS + X + l / 2, PGS * 0.08 + h * (r + 0.5), h * 0.62, { col: '#000', w: 0.15 }); X += l + h * 0.55; } } } return g.getImageData(0, 0, PGS * 3, PGS).data; });
    const p = seed === 7 ? 2 : seed - 1, v = D[((Math.min(PGS - 1, Math.floor(y * PGS)) * PGS * 3) + p * PGS + Math.min(PGS - 1, Math.floor(x * PGS))) * 4]; return v === undefined ? 0 : (1 - v / 255) * 0.95;
  };
  const pageTex = () => gk('nl_page', () => G.Tex.pixTex(512, (u, v, o) => {
    let k = 0, sh = 1; const n = grain(u * 9, v * 9, 1), sp = grain(u * 60, v * 60, 4);
    if (v < 0.5) {
      const x = u * 2 - 1, y = v * 4 - 1, a = Math.abs(x); k = script(x < 0 ? (x + 1) : x, (y + 1) / 2, 17, x < 0 ? 1 : 2) * 0.55;
      // the eye: its lids in strokes gone over many times, its iris hatched in, lashes and runs of ink
      const lid = 0.62 * (1 - Math.pow(a / 0.86, 1.8)), up = -lid, dn = lid * 0.86, wob = 0.035 * (grain(x * 8, y * 3, 9) - 0.5), r = Math.hypot(x * 1.32, y * 1.0), an = Math.atan2(y, x);
      if (a < 0.86) { if (y > up && y < dn) k *= 0.12; const e = Math.min(Math.abs(y - up + wob), Math.abs(y - up - 0.07 + wob * 2)), e2 = Math.abs(y - dn + wob); if (e < 0.034 * (1.3 - a) || e2 < 0.022) k = 1; }
      if (y > up && y < dn) { if (Math.abs(r - 0.47) < 0.03) k = 1; else if (r < 0.47) k = Math.max(k, grain(an * 14, r * 3, 2) > 0.36 + 0.3 * (0.47 - r) ? 0.92 : 0.3); }
      const las = (an * 9 / PI) % 1; if (y < up - 0.02 && y > up - 0.24 + 0.1 * a && a < 0.8 && Math.abs(las < 0 ? las + 0.5 : las - 0.5) < 0.1) k = 1;
      for (const [c, w, l] of [[-0.3, 0.018, 0.9], [-0.05, 0.026, 1.02], [0.21, 0.016, 0.8], [0.4, 0.022, 0.95]]) if (y > dn - 0.02 && y < l && Math.abs(x - c - 0.01 * sin(y * 17)) < w * (y > l - 0.07 ? 1.6 : 1)) k = 1;
      sh = 1 - 0.55 * Math.exp(-a * 26);
    } else if (u < 0.5) { const x = u * 2, y = v * 2 - 1; k = script(x, y, 15, 7) * 0.85; if (x > 0.13 && x < 0.27 && y > 0.09 && y < 0.2) k = grain(x * 40, y * 40, 3) > 0.42 ? 0.9 : 0.2; sh = 1 - 0.4 * Math.exp(-x * 13); }
    else sh = 0.74 + 0.26 * tab(v * 190, 1);
    const e = 0.86 + 0.24 * n, d = (sp > 0.66 ? 0.86 : 1) * sh; o[0] = lerp(0.84 * e * d, 0.075, k); o[1] = lerp(0.75 * e * d, 0.06, k); o[2] = lerp(0.56 * e * e * d, 0.06, k); o[3] = 1;
  }));
  // the outside of a board: leather, a tooled frame and a stamp in what is left of its gilt (grey: each book has a leather of its own)
  const boardTex = () => gk('nl_board', () => G.Tex.pixTex(256, (u, v, o) => {
    const x = Math.abs(u - 0.5) * 2, y = Math.abs(v - 0.5) * 2, n = grain(u * 12, v * 12, 2), g = grain(u * 55, v * 55, 6), ex = (1 - x) * 0.75, ey = 1 - y, e = Math.min(ex, ey), r = Math.hypot(x * 0.72, y);
    let gd = (Math.abs(e - 0.13) < 0.013 || Math.abs(e - 0.18) < 0.006 || Math.abs(r - 0.3) < 0.013 || Math.abs(x * 0.72 + y - 0.24) < 0.016 || Math.abs(Math.abs(x * 0.72 - y) - 0.02) < 0.01 && r < 0.3) ? 1 : 0; if (n < 0.44) gd *= 0.25;
    const wear = c01((0.05 - e) * 26) * (0.4 + g) + (g > 0.7 ? 0.25 : 0), k = 0.42 + 0.34 * n + 0.16 * (g - 0.5) + 0.35 * wear, dk = gd && !(n < 0.44) ? 0 : (Math.abs(e - 0.155) < 0.01 ? 0.7 : 1);
    o[0] = lerp(k * (dk || 1), 0.98, gd * 0.9); o[1] = lerp(k * (dk || 1), 0.86, gd * 0.9); o[2] = lerp(k * (dk || 1), 0.58, gd * 0.9); o[3] = 1;
  }));

  // half a book: its spine along z at x = 0, the board out to +x under the leaves, the leaves up (+y). s: 1 the right half, -1 the left as
  // it is laid open. spread: the great one's pages. Two shapes: the board, the leaves
  function half(W, L, T, s, spread) {
    const bt = 0.0055 * (W / 0.19), bw = W + 0.011, bl = L / 2 + 0.008, qd = [], uvq = [];
    const quad = (P, a, b, c, d, ua, ub, uc, ud) => { P.p.push(...a, ...b, ...c, ...a, ...c, ...d); P.u.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud); };
    const mk = (P) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.u, 2)); g.computeVertexNormals(); return white(g); };
    const C = { p: [], u: [] }, x0 = -0.004, uo = [[0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]], edge = [0.02, 0.5];
    // (outside, inside, and its three edges)
    quad(C, [x0, -bt, bl], [x0, -bt, -bl], [bw, -bt, -bl], [bw, -bt, bl], uo[0], uo[3], uo[2], uo[1]); quad(C, [x0, 0, bl], [bw, 0, bl], [bw, 0, -bl], [x0, 0, -bl], edge, edge, edge, edge);
    quad(C, [bw, -bt, bl], [bw, -bt, -bl], [bw, 0, -bl], [bw, 0, bl], edge, edge, edge, edge); quad(C, [x0, -bt, bl], [bw, -bt, bl], [bw, 0, bl], [x0, 0, bl], edge, edge, edge, edge); quad(C, [bw, -bt, -bl], [x0, -bt, -bl], [x0, 0, -bl], [bw, 0, -bl], edge, edge, edge, edge);
    // the back of it: half a round over the spine, two bands across it
    for (let i = 0; i < 3; i++) { const a = i / 3 * PI / 2, b = (i + 1) / 3 * PI / 2, r = T * 0.55; quad(C, [-0.0 - sin(a) * 0.004 + x0 * 0, -bt - 0 - r * 0.25 * cos(a), bl], [0, -bt - r * 0.25 * cos(a), -bl], [0.012 * (i + 1) / 1.5, -bt - r * 0.25 * cos(b) * (1 - (i + 1) / 3), -bl], [0.012 * (i + 1) / 1.5, -bt - r * 0.25 * cos(b) * (1 - (i + 1) / 3), bl], edge, edge, edge, edge); }
    // the leaves: up out of the fold, over, and down to the fore edge
    const P = { p: [], u: [] }, NX = 7, top = (k) => T * (0.25 + 0.87 * Math.pow(Math.min(1, k * 5), 0.6) - 0.3 * k * k), hl = L / 2;
    const uvT = (k, v) => (spread ? [0.5 + s * 0.5 * k * 0.98, 1 - 0.5 * v] : [0.5 * (s > 0 ? k : k) * 0.98 + 0.004, 0.5 - 0.5 * v]), uvE = (k, v) => [0.52 + 0.46 * k, 0.02 + 0.46 * v];
    for (let i = 0; i < NX; i++) {
      const a = i / NX, b = (i + 1) / NX, ya = top(a), yb = top(b), xa = a * W, xb = b * W;
      quad(P, [xa, ya, hl], [xb, yb, hl], [xb, yb, -hl], [xa, ya, -hl], uvT(a, 1), uvT(b, 1), uvT(b, 0), uvT(a, 0));
      quad(P, [xa, 0, hl], [xb, 0, hl], [xb, yb, hl], [xa, ya, hl], uvE(a, 0), uvE(b, 0), uvE(b, yb / T * 0.3), uvE(a, ya / T * 0.3)); quad(P, [xb, 0, -hl], [xa, 0, -hl], [xa, ya, -hl], [xb, yb, -hl], uvE(b, 0), uvE(a, 0), uvE(a, ya / T * 0.3), uvE(b, yb / T * 0.3));
    }
    const y1 = top(1); quad(P, [W, 0, hl], [W, 0, -hl], [W, y1, -hl], [W, y1, hl], uvE(0, 0), uvE(1, 0), uvE(1, 0.3), uvE(0, 0.3));
    const gs = [mk(C), mk(P)]; return s > 0 ? gs : gs.map((g) => { const q = flipX(g); q.name = ''; return q; });
  }
  // a leaf by itself, a little curled
  const leafGeo = () => gk('nl_leaf', () => { const g = new THREE.PlaneGeometry(0.135, 0.19, 4, 4), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.9 * x * x + 0.5 * y * y * (x > 0 ? 1.6 : 0.4)); uv.setXY(i, uv.getX(i) * 0.49, uv.getY(i) * 0.49); } g.computeVertexNormals(); return white(g); });
  const paperMat = (M) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.92, map: pageTex(), vertexColors: true, side: THREE.DoubleSide }); if (M) M.all.push(m); return m; };

  // ---------------------------------------------------------------- 本の群れ
  X.PLANCOL.bookswarm = { skin: '#8a6a4a', sec: '#6a5a3a', rough: 0.7, blood: 0xb0a07c, tex: 'skin' };
  const NB = 15, NL = 12, BW = 0.19, BL = 0.27, MIDY = 0.68;
  const LEATHER = [0x8a4a30, 0x5a6a44, 0x9a7a4a, 0x40506a, 0x7a2e2a, 0x6e5640, 0x3c5a50, 0xa08a62];
  const swarmGeo = () => gk('nl_swarm', () => {
    const Gm = {}, [c, p] = half(BW, BL, 0.034, 1); Gm.board = c; Gm.block = p; Gm.leaf = leafGeo();
    // the great one, stood up and laid open towards +z
    const W = 0.29, L = 0.45, bs = [], ps = [], iron = [];
    for (const s of [1, -1]) {
      const [a, b] = half(W, L, 0.06, s, true), m = (g) => g.rotateZ(s * 0.2).rotateX(PI / 2); bs.push(m(a)); ps.push(m(b));
      // irons on its corners and a boss in the middle of each board
      for (const y of [-1, 1]) iron.push(xf(new THREE.BoxGeometry(0.075, 0.012, 0.06), [s * (W - 0.024), -0.004, y * (L / 2 - 0.02)], [0, 0, 0]).rotateZ(s * 0.2).rotateX(PI / 2));
      iron.push(xf(new THREE.CylinderGeometry(0.02, 0.05, 0.022, 8), [s * W * 0.52, -0.016, 0], [PI, 0, 0]).rotateZ(s * 0.2).rotateX(PI / 2));
      // a strap off each, its buckle hanging
      iron.push(xf(new THREE.BoxGeometry(0.03, 0.036, 0.006), [s * (W + 0.05), -0.165, 0.085], [0.2, 0, s * 0.2]));
    }
    for (const g of bs) { const a = g.attributes.color; for (let i = 0; i < a.count; i++) a.setXYZ(i, 0.3, 0.12, 0.075); } Gm.tomeB = cmerge(bs); Gm.tomeP = cmerge(ps);
    Gm.tomeB = cmerge([Gm.tomeB].concat([-1, 1].map((s) => paint(cord([[s * W * 0.95, 0.0, 0.05], [s * (W + 0.045), -0.03, 0.075], [s * (W + 0.05), -0.15, 0.085]], 0.013, { flat: 0.25, rings: 8, up: [s, 0, 0.3] }), flat([0.5, 0.42, 0.34])))));
    for (const y of [-0.15, -0.05, 0.05, 0.15]) iron.push(xf(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 8, 1, false, 0, PI), [0, y, -0.004], [0, PI / 2, 0]));
    Gm.iron = paint(cmerge(iron), (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 40, y * 40, z * 40); o[0] = 0.5 * (0.6 + 0.6 * n); o[1] = 0.42 * (0.6 + 0.6 * n); o[2] = 0.27 * (0.6 + 0.6 * n); }, 8);
    Gm.pupil = new THREE.SphereGeometry(1, 12, 8);
    return named(Gm);
  });
  // what each frame a foe of these tells its own body (as fieldfoes_c.js's do)
  const feeder = (stride) => ({ on: false, v: 0, m: 0, run: 0, ph: 0, seed: Math.random() * 97, rise: 1, rT: 0, px: 0, py: 0, pz: 0, yaw: 0, s: 1, vx: 0, vz: 0, stride });
  const feed = (e, b, dt) => {
    const p = e.pos, s = e.model.scale || 1;
    if (b.on && dt > 1e-5) {
      const d = Math.min(Math.hypot(p.x - b.px, p.z - b.pz), 16 * dt), v = d / dt, top = e.speed > 0 ? e.speed : e.def.speed, f = d > 1e-4 ? cl(((p.x - b.px) * sin(e.yaw) + (p.z - b.pz) * cos(e.yaw)) / d, -1, 1) : 1;
      b.v = U.damp(b.v, v, 10, dt); b.m = U.damp(b.m, c01(b.v / (top * 0.42)), 12, dt); b.fw = U.damp(b.fw === undefined ? 1 : b.fw, f, 9, dt); b.ph += d / s * TAU / b.stride;
      b.vx = U.damp(b.vx, cl((p.x - b.px) / dt, -16, 16), 9, dt); b.vz = U.damp(b.vz, cl((p.z - b.pz) / dt, -16, 16), 9, dt);
    }
    b.px = p.x; b.py = p.y; b.pz = p.z; b.yaw = e.yaw; b.s = s; b.on = true; b.hurt = e.maxHp > 0 ? c01(1 - e.hp / e.maxHp) : 0; b.air = Math.max(0, p.y - (e._lastGY || p.y));
    if (e.state === 'spawn') { b.rT += dt; b.rise = c01(b.rT / 0.9); } else b.rise = 1;
    const S = e.st, ice = S && S.frozen > 0; b.sk = U.damp(b.sk || 0, S && S.stun > 0 && !ice ? 1 : 0, 6, dt); b.fk = U.damp(b.fk || 0, S && S.fear > 0 && !ice ? 1 : 0, 6, dt);
  };
  const winding = (b, a, dt) => (b.wd = Math.max(a.wind || 0, (b.wd || 0) - dt * 6));
  // how long each book takes to come down in the rain, and where it lands (of RAIN.r)
  const RAIN = { r: 1.9, wind: 1.15, up: 3.4, T: 0.42, lie: 0.85 }, GOLD = 2.39996;
  const rainAt = (i) => ({ a: i * GOLD + 0.4, r: Math.sqrt((i + 0.5) / NB) * RAIN.r * 0.92, T: 0.2 + 0.22 * hsh(i * 3 + 2) });

  B.bookswarm = function (root, M) {
    const Gm = swarmGeo(), b = feeder(2), lt = G.GFX.tex ? G.GFX.tex('leather') : null;
    coat(M.skin, null, { roughness: 0.62 }); M.skin.map = boardTex(); if (lt) { M.skin.normalMap = lt.normalMap; M.skin.normalScale = new THREE.Vector2(0.5, 0.5); }
    const iron = coat(M.sec, 'steel', { roughness: 0.5, metalness: 0.7 }), paper = paperMat(M); M.eye.emissiveIntensity = 1.5;
    const mid = joint(root, 0, MIDY, 0), tome = joint(mid, 0, 0, 0); put(tome, Gm.tomeB, M.skin); put(tome, Gm.tomeP, paper); put(tome, Gm.iron, iron);
    const pupil = put(tome, Gm.pupil, M.eye, 0, 0, 0.052, 0, 0, 0, [0.028, 0.04, 0.012]);
    const im = (g, m, n) => { const q = new THREE.InstancedMesh(g, m, n); q.frustumCulled = false; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mid.add(q); return q; };
    const boards = im(Gm.board, M.skin, NB * 2), blocks = im(Gm.block, paper, NB * 2), leaves = im(Gm.leaf, paper, NL), col = new THREE.Color();
    for (let i = 0; i < NB; i++) { col.setHex(LEATHER[(i * 5 + 2) % LEATHER.length]).multiplyScalar(1.55); boards.setColorAt(i * 2, col); boards.setColorAt(i * 2 + 1, col); }
    const K = [...Array(NB)].map((_, i) => { const u = (i + 0.5) / NB, dir = i % 3 ? 1 : -1; return { n: joint(mid, 0, 0, 0), a0: i * GOLD, w: dir * (1.5 + 0.9 * hsh(i + 3)), r: 0.44 + 0.3 * hsh(i + 11), h: (u - 0.5) * 1.06, ph: hsh(i + 20) * TAU, om: 9 + 4 * hsh(i + 31), sc: 0.86 + 0.36 * hsh(i + 7), lag: 0.02 + 0.05 * hsh(i + 5), rain: rainAt(i), out: 0, w0: V(), wv: V(), fy: 0, sp: hsh(i + 60) - 0.5, p: V(), f: V(0, 0, 1), u: V(0, 1, 0), fl: 0.5 }; });
    const ck = {}, W = { ram: 0, pages: 0, rain: 0 }; let act = null, last = { t: 0 }, dead = null, floorL = -MIDY;
    const P = V(), F = V(), O = V(), p1 = V(), f1 = V(), u1 = V(), x1 = V(), m4 = new THREE.Matrix4(), mR = new THREE.Matrix4(), mL = new THREE.Matrix4(), Y180 = new THREE.Matrix4().makeRotationY(PI), RZ = new THREE.Matrix4();
    // from the world to the flock's own space (its middle), and a way too
    const toL = (x, y, z, o) => { const dx = x - b.px, dz = z - b.pz, c = cos(b.yaw), s = sin(b.yaw), k = 1 / b.s; return o.set((dx * c - dz * s) * k, (y - b.py) * k - MIDY, (dx * s + dz * c) * k); };
    const toW = (p, o) => { const c = cos(b.yaw), s = sin(b.yaw), k = b.s; return o.set(b.px + (p.x * c + p.z * s) * k, b.py + (p.y + MIDY) * k, b.pz + (-p.x * s + p.z * c) * k); };
    // book i drawn at p, its spine's head along f, its leaves towards u, each half up by fl; k: its size
    const lay = (i, p, f, u, fl, k) => {
      x1.crossVectors(u, f); if (x1.lengthSq() < 1e-6) x1.set(1, 0, 0); x1.normalize(); u1.crossVectors(f, x1).normalize(); f1.copy(f).normalize(); m4.makeBasis(x1, u1, f1).setPosition(p.x, p.y, p.z); m4.scale(_s.set(k, k, k));
      mR.multiplyMatrices(m4, RZ.makeRotationZ(fl)); mL.multiplyMatrices(m4, RZ.makeRotationZ(-fl)).multiply(Y180); boards.setMatrixAt(i * 2, mR); boards.setMatrixAt(i * 2 + 1, mL); blocks.setMatrixAt(i * 2, mR); blocks.setMatrixAt(i * 2 + 1, mL);
    };
    const done = () => { boards.instanceMatrix.needsUpdate = blocks.instanceMatrix.needsUpdate = leaves.instanceMatrix.needsUpdate = true; };
    const drop = (q, i, v) => { q.out = 1e-4; toW(q.p, q.w0); q.wv.set((hsh(i + 90) - 0.5) * 2.4 + b.vx * 0.25, v, (hsh(i + 91) - 0.5) * 2.4 + b.vz * 0.25); const w = G.world, fy = b.on && w && w.floorBelow ? w.floorBelow(q.w0.x, q.w0.y + 0.2, q.w0.z) : -99; q.fy = fy > -50 && fy > q.w0.y - 14 ? fy : b.py; };
    // a book out of the flock, T seconds since: down on its own way, turning over, shut or splayed on the floor (still: it stays there)
    const fallen = (q, i, T, still, sz) => {
      const k = b.s * q.sc, y0 = q.w0.y - q.fy, tf = (q.wv.y + Math.sqrt(q.wv.y * q.wv.y + 26 * Math.max(0.02, y0))) / 13, t = Math.min(T, tf), on = seg(T, tf - 0.12, tf + 0.05), a = q.ph + q.sp * 9 * t, bn = T > tf ? 0.07 * Math.exp(-(T - tf) * 9) * Math.abs(sin((T - tf) * 16)) : 0;
      toL(q.w0.x + q.wv.x * t * 0.6, q.fy + 0.012 * k + Math.max(0, y0 + q.wv.y * t - 6.5 * t * t) + bn, q.w0.z + q.wv.z * t * 0.6, p1); F.set(sin(a), (1 - on) * sin(t * 7 + q.ph) * 0.9, cos(a)); O.set((1 - on) * sin(t * 9 + i), lerp(cos(t * 6 + q.ph), 1, on), (1 - on) * 0.4);
      const open = i % 3 ? lerp(0.6 + 0.6 * sin(t * 15 + i), i % 2 ? 0.03 : 1.52, on) : lerp(0.5, 0.12, on); q.p.copy(p1); if (i % 3 === 1 && !(i % 2)) { O.lerp(_t.set(cos(a), 0.1, -sin(a)), on); p1.y += 0.03 * on; }
      lay(i, p1, F, O, open, q.sc * (still ? Math.max(1e-3, sz) : 1 - seg(T, 1.6, 2.1)));
    };
    function pose(a, dt) {
      const t = a.t || 0, c = act; act = null; const s = c ? c.s : -1, fl0 = a.flinch || 0, sk = b.sk || 0, fk = b.fk || 0, mv = b.on ? b.m : c01(a.mv || 0), wd = winding(b, a, dt);
      const tr = { ram: c && c.k === 'ram' && s < c.T ? 1 : 0, pages: (c && c.k === 'pages' && s < 0.4) || wd > 0 ? 1 : 0, rain: c && c.k === 'rain' && s < RAIN.lie ? 1 : 0 };
      for (const k in W) { W[k] = damp(W[k], tr[k], k === 'rain' ? 9 : 8, dt); if (W[k] < 0.002) W[k] = 0; }
      if (c && c.k === 'rain' && s >= 0) { if (!b.rained) { b.rained = true; const w = G.world, fy = b.on && w && w.floorBelow ? w.floorBelow(b.px, b.py + 0.2, b.pz) : -99; floorL = fy > -50 ? (fy - b.py) / b.s - MIDY : -MIDY; } } else if (!(c && c.k === 'rain')) b.rained = false;
      const vl = Math.hypot(b.vx, b.vz), cy = cos(b.yaw), sy = sin(b.yaw), lx = (b.vx * cy - b.vz * sy) / b.s, lz = (b.vx * sy + b.vz * cy) / b.s;   // (its way, in its own space: the flock strings out behind it)
      const k0 = b.rise < 1 ? sm(b.rise) : 1, spread = (1 + 0.3 * fl0 - 0.22 * fk) * (1 + 0.05 * sin(t * 1.7 + b.seed)) * lerp(1.5, 1, k0), keep = Math.round(NB * lerp(1, 0.34, b.hurt || 0));
      tome.position.set(0.04 * sin(t * 1.3), 0.05 * sin(t * 1.9) - 0.2 * sk + 0.02 * fk * sin(t * 50), 0.02 - 0.12 * W.pages + 0.3 * W.ram);
      const C = G.camera, cx = C ? C.position : null; let pt = 0, yw = 0; if (b.on && cx) { toL(cx.x, cx.y - 0.3, cx.z, _t); pt = cl(-Math.atan2(_t.y, Math.hypot(_t.x, _t.z)), -0.9, 0.9); yw = cl(Math.atan2(_t.x, _t.z), -0.5, 0.5); }
      b.pt = damp(b.pt || 0, pt, 5, dt); b.yw = damp(b.yw || 0, yw, 6, dt); const rn = W.rain;
      tome.rotation.set(b.pt * (1 - rn) + 1.35 * rn + 0.07 * sin(t * 2.3) + 0.5 * fl0 + 0.5 * sk, b.yw * 0.8 + 0.09 * sin(t * 1.1), 0.08 * sin(t * 1.6) + 0.3 * fl0 * (b.seed % 2 < 1 ? 1 : -1) + 0.35 * sk * sin(t * 2));
      const lk = Math.floor(t * 0.9 + b.seed), kx = (hsh(lk) - 0.5) * 0.05 * (c ? 0 : 1), ky = (hsh(lk + 9) - 0.5) * 0.03 * (c ? 0 : 1); pupil.position.x = damp(pupil.position.x, kx, 18, dt); pupil.position.y = damp(pupil.position.y, ky, 18, dt); pupil.position.z = 0.058 - Math.abs(pupil.position.x) * 0.1;
      const pk = 1 + (c && s < 0 ? 0.35 * c.w : 0); pupil.scale.set(0.028 * pk, 0.04 * pk, 0.012);
      for (let i = 0; i < NB; i++) {
        const q = K[i];
        // (as many of them on the wing as it has health for: the last in the list go first)
        if (i >= keep && !q.out && b.on && k0 >= 1 && !(rn > 0.05)) drop(q, i, 1.2); else if (i < keep && q.out) q.out = 0;
        if (q.out) { q.out += dt; fallen(q, i, q.out, false); q.n.position.set(0, 0, 0); continue; }
        const an = q.a0 + q.w * t, r = q.r * spread; p1.set(cos(an) * r, q.h * spread + 0.08 * sin(t * 1.4 + q.ph) - 0.28 * sk, sin(an) * r * 0.88); p1.x -= lx * q.lag; p1.z -= lz * q.lag;
        const dr = q.w > 0 ? 1 : -1; F.set(-sin(an) * dr, 0.25 * cos(t * 1.4 + q.ph), cos(an) * dr); if (vl > 0.5) { const g = 0.75 * mv / vl * b.s; F.x += lx * g * 1.3; F.z += lz * g * 1.3; } O.set(-p1.x * 0.7, 1, -p1.z * 0.7); let fl = 0.3 + (0.85 - 0.6 * sk) * sin(t * q.om * (1 + 0.25 * mv + 0.4 * fk) + q.ph);
        P.copy(p1);
        if (W.ram > 0) {   // in a line, wound about the way they go
          const u = i / (NB - 1), g = u * 10 + t * 8, rr = 0.1 + 0.27 * sin(PI * Math.min(1, u * 1.3 + 0.12)), k = W.ram; _t.set(cos(g) * rr, sin(g) * rr * 0.95 - 0.02, 1.15 - 2.75 * u); P.lerp(_t, k); F.lerp(_t.set(-sin(g) * 0.3, cos(g) * 0.3, 1), k); O.lerp(_t.set(-cos(g) * 0.4, 1, 0), k); fl = lerp(fl, 0.25 + 0.6 * sin(t * 24 + q.ph), k);
        }
        if (W.pages > 0) {   // a wall of them, laid open at you; their leaves run
          const cn = i % 5 - 2, rw = Math.floor(i / 5) - 1, k = W.pages, lift = cn === 0 ? (rw || 0.02) * 0.14 : 0, md = cn === 0 && rw === 0; _t.set(cn * 0.4 + 0.015 * sin(t * 31 + i), rw * 0.4 + lift + (md ? 0.78 : 0) + 0.015 * sin(t * 37 + i * 2), 0.42 - 0.07 * cn * cn - (s >= 0 ? 0.2 * Math.exp(-s * 9) : 0)); P.lerp(_t, k); F.lerp(_t.set(0.06 * cn, -1, 0.0), k); O.lerp(_t.set(-0.12 * cn, 0.0, 1), k); fl = lerp(fl, 0.16 + 0.12 * Math.abs(sin(t * 34 + i)), k);
        }
        if (rn > 0) {   // drawn together overhead; then each down on its own place, there shut on its corner, then flat
          const D = q.rain, k = rn; if (s < 0) { _t.set(cos(D.a + t * 4) * (0.16 + 0.2 * D.r), q.h * 0.6, sin(D.a + t * 4) * (0.16 + 0.2 * D.r)); P.lerp(_t, k); F.lerp(_t.set(0.1, -1, 0.1), k); fl = lerp(fl, 1.2 + 0.25 * sin(t * 40 + i), k); }
          else { const g = c01(s / D.T), on = seg(s, D.T, D.T + 0.12), yk = lerp(q.h * 0.6, floorL + 0.02, g * g) + (s > D.T ? 0.12 * Math.exp(-(s - D.T) * 12) * Math.abs(sin((s - D.T) * 18)) : 0), rr = lerp(0.16 + 0.2 * D.r, D.r, Math.min(1, g * 1.4)) / b.s; _t.set(cos(D.a) * rr, yk, sin(D.a) * rr); P.lerp(_t, k); _t.set(lerp(0.1, cos(D.a * 3), on), lerp(-1, 0, on), lerp(0.1, sin(D.a * 3), on)); F.lerp(_t, k); O.lerp(_t.set(lerp(cos(D.a), 0, on), lerp(0.1, 1, on), lerp(sin(D.a), 0, on)), k); fl = lerp(fl, lerp(1.5, i % 2 ? 0.04 : 0.5, on), k); }
        }
        if (k0 < 1) fl = lerp(1.5, fl, k0);
        q.p.copy(P); q.n.position.copy(P); lay(i, P, F, O, fl, q.sc);
      }
      for (let i = 0; i < NL; i++) {
        const an = i * GOLD - t * (0.8 + 0.5 * hsh(i)), r = (0.55 + 0.4 * hsh(i + 4)) * spread, g = t * (2 + 2 * hsh(i + 8)) + i; P.set(cos(an) * r - lx * 0.09, (hsh(i + 14) - 0.5) * 1.1 + 0.14 * sin(t * 1.1 + i) - 0.3 * sk, sin(an) * r - lz * 0.09); if (W.ram > 0) { _t.set(cos(g) * 0.4, sin(g * 1.3) * 0.4, -0.6 - 1.7 * hsh(i + 3)); P.lerp(_t, W.ram); }
        F.set(sin(g), 0.6 * sin(g * 0.7), cos(g)); O.set(cos(g * 0.8), 0.5, sin(g * 0.8)); x1.crossVectors(O, F).normalize(); u1.crossVectors(F, x1).normalize(); m4.makeBasis(x1, u1, F.normalize()).setPosition(P.x, P.y, P.z).scale(_s.setScalar(k0 * (rn > 0.5 ? 1 - rn : 1) + 1e-4)); leaves.setMatrixAt(i, m4);
      }
      done();
    }
    // its end: every book let go of at once. T: seconds since
    function die(T, on, sz) {
      if (!dead || T < dead.T) { dead = { T, tw: V(), v: 0 }; for (let i = 0; i < NB; i++) { const q = K[i]; if (q.out && T > 0) { q.d0 = q.out; } else { q.d0 = 0; drop(q, i, 1.4 + 2.2 * hsh(i + 44)); } } toW(tome.position, dead.tw); const w = G.world, fy = on && w && w.floorBelow ? w.floorBelow(dead.tw.x, dead.tw.y + 0.2, dead.tw.z) : -99; dead.fy = fy > -50 ? fy : b.py; dead.rx = tome.rotation.x; dead.ry = tome.rotation.y; }
      dead.T = T; for (let i = 0; i < NB; i++) { const q = K[i]; fallen(q, i, q.d0 + T, true, sz); q.n.position.copy(q.p); }
      const y0 = dead.tw.y - dead.fy, tf = Math.sqrt(y0 / 6), g = c01(T / tf), bn = T > tf ? 0.06 * Math.exp(-(T - tf) * 8) * Math.abs(sin((T - tf) * 14)) : 0; toL(dead.tw.x, dead.fy + 0.07 * b.s + (y0 - 0.07) * (1 - g * g) + bn, dead.tw.z, tome.position); tome.rotation.set(lerp(dead.rx, -PI / 2, sm(g)), dead.ry * (1 - g), 0.5 * g); tome.scale.setScalar(Math.max(1e-3, sz)); pupil.scale.setScalar(1e-3 + 0.028 * (1 - g)); pupil.scale.z = 0.008;
      for (let i = 0; i < NL; i++) { const t0 = 0.8 + 1.1 * hsh(i + 2), k = c01(T / t0), an = i * GOLD, r = 0.4 + 0.9 * hsh(i + 4) * k; toW(_t.set(cos(an) * r, 0, sin(an) * r), _q); toL(_q.x, lerp(dead.tw.y, dead.fy + 0.012 + 0.002 * i, k), _q.z, P); const w = (1 - k) * sin(T * 6 + i); F.set(sin(an), w * 0.5, cos(an)); O.set(w * 0.7, 0.02, w); x1.set(cos(an), w * 0.6, -sin(an)).normalize(); F.addScaledVector(x1, -F.dot(x1)).normalize(); u1.crossVectors(F, x1); m4.makeBasis(x1, F, u1.negate()).setPosition(P.x, P.y, P.z).scale(_s.setScalar(Math.max(1e-3, sz))); leaves.setMatrixAt(i, m4); }
      done();
    }
    const model = {
      J: { mid, tome, head: tome, body: mid }, h: 1.35, r: 0.6, fly: true, fa: { vy: 0, blood: 0xb0a07c }, nl: b, swarm: K,
      hits: [{ n: tome, r: 0.21, part: 'head', o: V(0, 0, 0) }, { n: mid, r: 0.2, part: 'body', o: V(0, 0, 0), mid: true }].concat(K.map((q) => ({ n: q.n, r: 0.165, part: 'body', o: V(0, 0.02, 0) }))),
      orn: { head: tome, back: tome, backZ: [-0.06, -0.06], backY: 0.1 }, mats: [paper], own: [{ dispose() { boards.dispose(); blocks.dispose(); leaves.dispose(); } }],
      animate(a) { const dt = clock(ck, a.t || 0); last = a; dead = null; tome.scale.setScalar(1); pose(a, dt); },
      strike(k, q, T) { act = { k, w: q.w, s: q.k, T: T || 9 }; },
      // (the books' places are told from where it is now, not from where it was last seen flying; its frame stands straight, and is not shrunk as a whole)
      die(e) { const p = e.pos; b.px = p.x; b.py = p.y; b.pz = p.z; b.yaw = e.yaw; b.s = model.scale || 1; root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); root.scale.setScalar(b.s); die(e.deathT, true, e.corpse ? 1 : 1 - seg(e.deathT, 1.6, 1.98)); },
      down(k) { if (k > 0.002) { root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); die(k * 0.9, true, 1); } },
    };
    pose(last, 0); return model;
  };

  // ---------------------------------------------------------------- 写字生
  X.PLANCOL.scribe = { skin: '#8a8272', sec: '#2a2018', rough: 0.85, blood: 0x07070c, tex: 'skin' };
  const PS = { hipY: 0.93, hipX: 0.082, L1: 0.44, L2: 0.42, ank: 0.07, spY: 0.1, T: 0.49, shX: 0.158, A1: 0.33, A2: 0.3, g: 0.74, gn: 0.72, hs: 1.08, fing: 1.22, hd: 1.0, gripY: 0.095, nz: 0.034 };
  const WOOL = [0.56, 0.49, 0.385], INKC = [0.022, 0.022, 0.03], SKINP = [0.6, 0.545, 0.43];
  // the wool of his habit: worn pale on the folds that stand out, black and stiff where the ink has got to it (more by wet(x, y, z))
  const wool = (seed, wet, dk) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 9 + seed, y * 9, z * 9), m = 0.72 + 0.56 * fbm(x * 48, y * 48 + seed, z * 48), k = c01((n * 0.62 + (wet ? wet(x, y, z) : 0) - 0.5) * 6); for (let i = 0; i < 3; i++) o[i] = lerp(WOOL[i] * m * (dk || 1), INKC[i], k); };
  const SKU = 32, SKV = 10, HEM = -PS.hipY + 0.085;
  const scribeGeo = () => gk('nl_scribe', () => {
    const P = PS, S = SS(), Gm = {}, T = P.T, trunk = trunkFn(P);
    // the habit over his back and breast, hanging in folds from the shoulders, gathered by the cord
    const habit = (x, y, z) => { const a = Math.atan2(x, z); let d = S.smin(trunk(x, y, z) - 0.026, S.ell(x, y, z, 0, T * 0.42, 0.004, P.shX * 0.94, T * 0.53, 0.146), 0.08); d = S.smin(d, S.ell(x, y, z, 0, 0.03, 0, 0.158, 0.07, 0.124), 0.05); d -= 0.0085 * sin(a * 10 + 2 * sin(y * 7)) * c01((T * 0.7 - y) * 5) + 0.004 * sin(a * 23 + y * 9) * c01((T * 0.6 - y) * 6); return S.smax(d, -0.03 - y, 0.006); };
    Gm.habit = sculpt(habit, [-0.27, -0.05, -0.2], [0.27, T + 0.1, 0.21], 0.0135, wool(1, (x, y, z) => 0.3 * c01(z * 8) * Math.max(c01((0.2 - y) * 5), c01((0.05 + 0.05 * sin(x * 60) + 0.03 * sin(x * 131) - Math.abs(x)) * 24))), 6);
    // the cowl: a roll of it about the neck, a cape over the shoulders, the hood down his back
    Gm.cowl = sculpt((x, y, z) => { let d = S.tor(x, y, z, 0, T + 0.028, 0.005, 0, 0.93, 0.36, 0.088, 0.034) - 0.006 * sin(Math.atan2(x, z) * 7 + y * 20); d = S.smin(d, S.smax(S.ell(x, y, z, 0, T - 0.075, -0.012, 0.232, 0.15, 0.168), -(y - T + 0.15), 0.01) - 0.004 * sin(Math.atan2(x, z) * 13), 0.03); d = S.smin(d, S.ell(x, y, z, 0, T - 0.06, -0.135, 0.085, 0.13, 0.05), 0.05); return d - 0.004 * fbm(x * 30, y * 30, z * 30); }, [-0.26, T - 0.24, -0.22], [0.26, T + 0.1, 0.18], 0.0125, wool(5, (x, y, z) => 0.3 * c01((z - 0.06) * 14) * c01((0.075 + 0.02 * sin(y * 40) - Math.abs(x)) * 24), 0.5), 6);
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.02, [-0.24, -0.2, -0.2], [0.24, 0.13, 0.2], 0.019, wool(3), 6);
    // the cord about his middle, its ends hanging in knots
    Gm.belt = paint(cmerge([0, 1].map((k) => cord([...Array(17)].map((_, i) => { const a = i / 16 * TAU, f = 0.158 + 0.004 * sin(a * 16 + k * PI); return [sin(a) * f * 1.02, 0.1 + k * 0.017 + 0.004 * sin(a * 2), cos(a) * f * 0.86]; }), 0.0095, { rings: 48, sides: 5 }))), flat([0.46, 0.4, 0.28], 0.35), 8);
    Gm.ends = paint(cmerge([-1, 1].map((s) => cmerge([cord([[0, 0, 0], [s * 0.012, -0.1, 0.012], [s * 0.022, -0.3 - 0.06 * s, 0.008]], 0.0075, { rings: 12, sides: 5 }), xf(new THREE.SphereGeometry(0.016, 7, 5), [s * 0.013, -0.12, 0.012]), xf(new THREE.SphereGeometry(0.017, 7, 5), [s * 0.022, -0.3 - 0.06 * s, 0.008], null, [1, 1.3, 1])]))), flat([0.44, 0.38, 0.26], 0.4), 8);
    // the sleeves: narrow above, wide as bells at the wrist, their mouths black with it
    const ua = upperArmFn(P), fa = forearmFn(P), LF = -P.A2 + 0.035;
    Gm.sleeveU = sculpt((x, y, z) => ua(x, y, z) - 0.021 - 0.0045 * sin(y * 46 + z * 22 + x * 12), [-0.11, -P.A1 - 0.08, -0.11], [0.11, 0.1, 0.11], 0.0145, wool(8), 6);
    Gm.sleeveF = sculpt((x, y, z) => { const a = Math.atan2(x, z); let d = S.smin(fa(x, y, z) - 0.02, S.cone(x, y, z - 0.0, 0, 0.0, 0, 0, LF, -0.022, 0.057, 0.096), 0.02) - 0.006 * sin(a * 7 + y * 9) * c01(-y * 6); d = S.smax(d, LF - y + 0.012 * sin(a * 2), 0.006); return S.smax(d, -S.cone(x, y, z, 0, -0.1, 0, 0, LF - 0.02, -0.022, 0.03, 0.088), 0.005); }, [-0.13, LF - 0.03, -0.14], [0.13, 0.09, 0.13], 0.0125, wool(9, (x, y) => c01((LF + 0.1 - y) * 8) * 0.42), 6);
    const skin = (seed, ink) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 40 + seed, y * 40, z * 40), k = 0.76 + 0.42 * n, i = c01(ink(x, y, z, n)); for (let c = 0; c < 3; c++) o[c] = lerp(SKINP[c] * k * (c ? 1 : 1.02), INKC[c], i); };
    Gm.wrist = sculpt((x, y, z) => fa(x, y, z), [-0.05, -P.A2 - 0.02, -0.05], [0.05, -0.1, 0.05], 0.009, skin(3, (x, y, z, n) => (n - 0.42) * 6), 12);
    const hc = skin(4, (x, y, z, n) => c01((-y - 0.05) * 22 + (n - 0.5) * 3));
    Gm.handR = sculpt(handFn(P, [[0.62, 0.95, 0.5], [0.75, 1.0, 0.55], [0.95, 1.15, 0.7], [1.05, 1.2, 0.7]], [0.95, 0.5]), [-0.05, -0.235, -0.075], [0.11, 0.03, 0.09], 0.0064, hc, 14);
    Gm.handL = flipX(sculpt(handFn(P, [[0.25, 0.5, 0.4], [0.3, 0.55, 0.4], [0.35, 0.6, 0.4], [0.45, 0.65, 0.4]], [0.6, 0.4]), [-0.05, -0.245, -0.075], [0.11, 0.03, 0.09], 0.0068, hc, 14));
    Gm.shin = sculpt((x, y, z) => shinFn(P)(x, y, z), [-0.07, -P.L2 - 0.02, -0.08], [0.07, 0.0, 0.07], 0.0145, skin(6, (x, y, z, n) => (n - 0.6) * 5), 10);
    Gm.foot = sculpt((x, y, z) => { let d = footFn(P, true)(x, y, z); d = S.smin(d, S.box(x, y, z, 0, -P.ank + 0.004, 0.045, 0.043, 0.008, 0.125, 0.008), 0.004); return S.smin(d, S.smax(d - 0.007, Math.abs(z - 0.055 - y * 0.4) - 0.014, 0.003), 0.002); }, [-0.07, -P.ank - 0.02, -0.1], [0.07, 0.05, 0.205], 0.0098, (x, y, z, nx, ny, nz, o) => { const st = y < -P.ank + 0.014 || Math.abs(z - 0.055 - y * 0.4) < 0.016; if (st) flat([0.16, 0.1, 0.06], 0.3)(x, y, z, nx, ny, nz, o); else skin(7, (a, b, c, n) => (n - 0.5) * 5)(x, y, z, nx, ny, nz, o); }, 10);
    // the head: shaved but for a ring of hair, the cheeks fallen in, the jaw hanging. Out of the eyes and the mouth the ink runs down
    const runs = (x, y, z, n) => { if (z < 0.02) return 0; const ax = Math.abs(x), ey = Math.hypot((ax - 0.031) * 1.0, (y - 0.174) * 1.25), a = c01((0.0195 - ey) * 190); let r = 0; if (y < 0.176) for (const [c, w, l] of [[0.022, 0.0052, 0.07], [0.033, 0.0068, 0.028], [0.044, 0.0042, 0.105]]) if (y > l + 0.02 * hsh(c * 900 + (x > 0 ? 3 : 0))) r = Math.max(r, c01((w - Math.abs(ax - c - 0.003 * sin(y * 90))) * 420)); const m = y < 0.128 && y > -0.02 ? c01((0.02 - 0.09 * Math.max(0, 0.1 - y) - ax + 0.008 * sin(x * 260)) * 130) : 0; return Math.max(a, r, m); };
    Gm.head = sculpt(headFn(P, { gaunt: 0.95, gape: 0.85 }), [-0.1, -0.06, -0.13], [0.1, 0.31, 0.14], 0.0066, skin(11, (x, y, z, n) => runs(x, y, z, n)), 12);
    Gm.hair = sculpt((x, y, z) => { const a = Math.atan2(x, z); let d = S.ell(x, y, z, 0, 0.2, -0.017, 0.083, 0.094, 0.106) - 0.0045 * sin(a * 31 + y * 60) - 0.003 * sin(a * 67); d = S.smax(d, y - 0.236 - 0.007 * sin(a * 9), 0.008); d = S.smax(d, 0.142 - y + 0.18 * Math.min(0, z + 0.02) - 0.006 * sin(a * 17), 0.008); return S.smax(d, z - 0.052 + 0.25 * Math.max(0, 0.21 - y), 0.01); }, [-0.105, 0.09, -0.14], [0.105, 0.26, 0.1], 0.0075, (x, y, z, nx, ny, nz, o) => { const k = 0.6 + 0.8 * vn(x * 150, y * 26, z * 150); o[0] = 0.2 * k; o[1] = 0.17 * k; o[2] = 0.13 * k; }, 9);
    Gm.orb = new THREE.SphereGeometry(1, 8, 6);
    // the desk: a board with a lip, its straps over his shoulders, an inkwell let into its corner, two spare pens; the sheet on it
    const bx = (w, h, d, x, y, z) => xf(new THREE.BoxGeometry(w, h, d), [x, y, z]), wood = (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 6, y * 50, z * 60), i = c01((fbm(x * 14 + 3, y * 14, z * 14) - 0.55 + 0.5 * c01((-x - 0.08) * 6)) * 6), k = 0.6 + 0.75 * n; o[0] = lerp(0.36 * k, 0.03, i); o[1] = lerp(0.235 * k, 0.026, i); o[2] = lerp(0.135 * k, 0.03, i); };
    Gm.desk = paint(cmerge([bx(0.46, 0.022, 0.3, 0, 0, 0), bx(0.46, 0.04, 0.016, 0, 0.012, 0.15), bx(0.016, 0.034, 0.3, 0.23, 0.008, 0), bx(0.016, 0.034, 0.3, -0.23, 0.008, 0), bx(0.42, 0.06, 0.018, 0, -0.035, -0.12), bx(0.018, 0.05, 0.24, 0.17, -0.03, 0), bx(0.018, 0.05, 0.24, -0.17, -0.03, 0)]), wood, 4);
    Gm.well = cmerge([paint(G.GFX.Geo.lathe([[0.001, 0.0], [0.03, 0.0], [0.036, 0.018], [0.034, 0.04], [0.02, 0.052], [0.026, 0.062], [0.018, 0.062], [0.014, 0.05]], 14), flat([0.3, 0.29, 0.27], 0.35), 8), paint(cmerge([xf(new THREE.CylinderGeometry(0.016, 0.016, 0.004, 12), [0, 0.053, 0]), cord([[0.024, 0.06, 0.01], [0.036, 0.03, 0.016], [0.037, 0.0, 0.018]], (t) => 0.006 + 0.003 * t, { sides: 5, rings: 7 }), xf(new THREE.CylinderGeometry(0.05, 0.05, 0.003, 14), [0.012, 0.001, 0.01], null, [1.2, 1, 0.9])]), flat(INKC), 8)]);
    Gm.straps = paint(cmerge([-1, 1].map((s) => cord([[s * 0.215, 0.08, 0.17], [s * 0.185, 0.24, 0.195], [s * 0.145, T - 0.09, 0.176], [s * 0.118, T + 0.045, 0.055], [s * 0.115, T + 0.045, -0.11], [s * 0.05, T - 0.14, -0.19]], 0.0155, { flat: 0.22, sides: 6, rings: 26, up: [s * 0.2, 0.2, 1] }))), flat([0.2, 0.125, 0.07], 0.3), 8);
    const leaf = (w, l, nv, f) => { const g = sheet((u, v, o) => { const q = f(v); o[0] = (0.5 - u) * w; o[1] = q[0]; o[2] = q[1]; }, 3, nv, 0.0022).toNonIndexed(), p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = c01(p.getX(i) / w + 0.5) * 0.48 + 0.01; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };
    // (on the board; and what runs down off it, hung from its lip, its end rolled up)
    Gm.sheet = leaf(0.26, 0.26, 2, (v) => [0.0145 + 0.004 * sin(v * 5), -0.12 + 0.27 * v]); { const p = Gm.sheet.attributes.position, u = Gm.sheet.attributes.uv; for (let i = 0; i < p.count; i++) u.setY(i, 0.49 - 0.48 * c01((p.getZ(i) + 0.12) / 0.27)); white(Gm.sheet); }
    Gm.run = leaf(0.26, 0.52, 22, (v) => { const q = v * 0.62; if (q < 0.5) return [-q + 0.03 * Math.exp(-q * 30), 0.012 + 0.018 * sin(q * 9) - 0.022 * Math.exp(-q * 30)]; const a = (q - 0.5) * 34, r = 0.03 - 0.0045 * a; return [-0.5 - sin(a) * r, 0.02 + 0.03 - cos(a) * r]; }); { const p = Gm.run.attributes.position, u = Gm.run.attributes.uv; for (let i = 0; i < p.count; i++) u.setY(i, 0.49 - 0.48 * c01(-p.getY(i) / 0.52)); Gm.run = cmerge([white(Gm.run)]); }
    Gm.sheet = cmerge([Gm.sheet]);
    // the rolls on his back, tied in a bundle
    const RL = [[0, 0.0, 0.034], [0.066, 0.012, 0.03], [-0.062, 0.016, 0.032], [0.03, 0.058, 0.028], [-0.03, 0.06, 0.03]];
    Gm.rolls = cmerge(RL.map(([x, z, r], i) => { const g = new THREE.CylinderGeometry(r, r, 0.5 + 0.1 * hsh(i + 2), 11, 1), p = g.attributes.position, uv = g.attributes.uv; for (let k = 0; k < p.count; k++) uv.setXY(k, 0.53 + 0.4 * uv.getX(k), 0.03 + 0.4 * uv.getY(k)); return white(xf(g, [x, 0.03 * (hsh(i) - 0.5), -z], [0, i, 0])); }));
    Gm.ties = paint(cmerge([...RL.flatMap(([x, z, r], i) => [xf(new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.62 + 0.1 * hsh(i + 2), 7), [x, 0.03 * (hsh(i) - 0.5), -z])]), ...[-0.13, 0.14].map((y) => cord([...Array(13)].map((_, i) => { const a = i / 12 * TAU; return [sin(a) * 0.104, y, -0.03 + cos(a) * 0.074]; }), 0.009, { rings: 26, sides: 5 }))]), flat([0.17, 0.11, 0.065], 0.35), 8);
    // the pen: along z, its nib to +z, his grip on it at 0
    const Q = (t) => [0.02 * sin(t * 2.2), 0.05 * t * t, 0.17 - 0.78 * t];
    Gm.pen = cmerge([paint(cord([0, 0.2, 0.4, 0.6, 0.8, 1].map(Q), (t) => 0.0062 * (1 - 0.75 * t), { sides: 6, rings: 18 }), (x, y, z, nx, ny, nz, o) => { const i = c01((z - 0.02) * 9); o[0] = lerp(0.68, 0.03, i); o[1] = lerp(0.62, 0.03, i); o[2] = lerp(0.48, 0.035, i); }), paint(xf(new THREE.ConeGeometry(0.0068, 0.05, 6), [0, 0, 0.19], [PI / 2, 0, 0]), flat(INKC)),
      ...[-1, 1].map((s) => { const N = 34, pos = [], P0 = V(), P1 = V(), wd = (t) => (s > 0 ? 0.062 : 0.04) * Math.pow(sin(PI * Math.pow(c01((t - 0.27) / 0.75), 0.72)), 0.55); for (let i = 0; i < N; i++) { const a = 0.27 + 0.73 * i / N, c = 0.27 + 0.73 * (i + (hsh(i * 3 + s) > 0.86 ? 0.45 : 0.98)) / N, w0 = wd(a), w1 = wd(c); P0.set(...Q(a)); P1.set(...Q(Math.min(1, c))); const e = (p, w) => [p.x + s * w * 0.96, p.y + w * 0.3, p.z - w * 0.75]; const A = [P0.x, P0.y, P0.z], C = [P1.x, P1.y, P1.z], D = e(P0, w0), F = e(P1, w1); if (s > 0) pos.push(...A, ...D, ...F, ...A, ...F, ...C); else pos.push(...A, ...F, ...D, ...A, ...C, ...F); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return paint(g, (x, y, z, nx, ny, nz, o) => { const n = vn(z * 220, x * 6, 2), i = c01((z + 0.2) * 7 + (fbm(x * 40, y * 40, z * 40) - 0.5) * 2.4), k = 0.78 + 0.3 * n; o[0] = lerp(0.74 * k, 0.04, i); o[1] = lerp(0.7 * k, 0.04, i); o[2] = lerp(0.6 * k, 0.05, i); }); })]);
    // the skirt of the habit as it hangs at rest; laid anew each frame (skirtOn)
    const W = SKU + 1, n = W * (SKV + 1), A = { p: new Float32Array(n * 3), uv: new Float32Array(n * 2), col: new Float32Array(n * 3), idx: [] }, o = [0, 0, 0], wc = wool(14, (x, y) => 0.34 * c01((HEM + 0.26 - y) * 4) + 0.16 * c01((x + 0.0) * -4)), fold = (a, t) => { const f = 0.5 + 0.5 * sin(a * 9 + 1.6 * sin(a * 2 + 1) + t * 0.8); return f; };
    for (let j = 0; j <= SKV; j++) for (let i = 0; i < W; i++) { const a = (i % SKU) / SKU * TAU, t = j / SKV, v = j * W + i, f = fold(a, t), r = lerp(0.15, 0.262, Math.pow(t, 0.75)) + 0.034 * (f * f - 0.4) * seg(t, 0, 0.4), y = lerp(0.115, HEM + 0.03 * Math.pow(Math.abs(sin(a * 4 + 1)), 5) + 0.012 * sin(a * 11), t); A.p.set([sin(a) * r * 1.05, y, cos(a) * r * 0.92], v * 3); A.uv.set([i / SKU * 6, t * 4.5], v * 2); wc(A.p[v * 3], y, A.p[v * 3 + 2], 0, 0, 0, o); for (let c = 0; c < 3; c++) A.col[v * 3 + c] = Math.pow(o[c], 2.2) * (0.5 + 0.5 * f) * (t < 0.06 ? 0.6 : 1); }
    for (let j = 0; j < SKV; j++) for (let i = 0; i < SKU; i++) { const p = j * W + i, q = p + W; A.idx.push(p, q, p + 1, p + 1, q, q + 1); }
    Gm.skirt = A; return named(Gm);
  });
  // the poses of a blow, handed over as what they add to the pose he had (fieldfoes_c.js layOver)
  const layOver = (list, q, fn) => {
    const S0 = list.map((o) => [o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z]); fn(); const wr = (v) => v - TAU * Math.round(v / TAU);
    for (let i = 0; i < list.length; i++) { const o = list[i], s = S0[i], p = [o.position.x, o.position.y, o.position.z], r = [o.rotation.x, o.rotation.y, o.rotation.z]; o.position.set(s[0], s[1], s[2]); o.rotation.set(s[3], s[4], s[5]); for (let k = 0; k < 3; k++) { const ax = 'xyz'[k]; if (p[k] !== s[k]) q.add(o.position, ax, p[k] - s[k]); if (r[k] !== s[k + 3]) q.add(o.rotation, ax, wr(r[k] - s[k + 3])); } }
  };
  const unseen = (b) => { const C = b.on && G.camera; if (!C) return false; const c = C.matrixWorld.elements, dx = b.px - c[12], dy = b.py + 1 - c[13], dz = b.pz - c[14]; return dx * dx + dy * dy + dz * dz > 9 && dx * c[8] + dy * c[9] + dz * c[10] > 1.5; };
  // the skirt on him as he stands now: hung from the hips, off his knees and his shins, its hem on the floor and not in it
  function skirtOn(J, Gm, mat, b, lag) {
    const A = Gm.skirt, W = SKU + 1, n = W * (SKV + 1), pa = new Float32Array(A.p), na = new Float32Array(n * 3), g = new THREE.BufferGeometry(), ps = new THREE.BufferAttribute(pa, 3), nr = new THREE.BufferAttribute(na, 3); ps.setUsage(THREE.DynamicDrawUsage); nr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', ps); g.setAttribute('normal', nr); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(A.uv), 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(A.col), 3)); g.setIndex(A.idx); g.boundingSphere = new THREE.Sphere(V(0, -0.35, 0), 1.0); g.name = 'nl_skirt';
    const mesh = put(J.hips, g, mat), up0 = mesh.updateMatrixWorld, KN = [V(), V()], AN = [V(), V()], HJ = [V(), V()], M1 = new THREE.Matrix4(), was = new Float32Array(24).fill(9), LEGP = new Float32Array(96); let laid = false;
    mesh.updateMatrixWorld = function (f) {
      const C = up0.call(this, f); if (laid && unseen(b)) return C;
      let same = true, c = 0; const see = (v) => { const d = was[c] - v; if (d > 1e-4 || d < -1e-4) { same = false; was[c] = v; } c++; };
      for (const q of [J.root, J.hips, J.L[0].hip, J.L[1].hip, J.L[0].kn, J.L[1].kn]) { see(q.quaternion.x); see(q.quaternion.y); see(q.quaternion.z); } see(J.hips.position.y); see(J.root.position.y); see(lag.x); see(lag.z); if (same) return C; laid = true;
      J.root.updateMatrix(); J.hips.updateMatrix(); M1.multiplyMatrices(J.root.matrix, J.hips.matrix); const e = M1.elements, e1 = e[1], e5 = e[5], e9 = e[9], e13 = e[13];
      for (let i = 0; i < 2; i++) { const l = J.L[i]; l.hip.updateMatrix(); l.kn.updateMatrix(); HJ[i].copy(l.hip.position); KN[i].copy(l.kn.position).applyMatrix4(l.hip.matrix); AN[i].copy(l.an.position).applyMatrix4(l.kn.matrix).applyMatrix4(l.hip.matrix); }
      for (let i = 0, c = 0; i < 2; i++) for (let m = 0; m < 2; m++) { const p = m ? KN[i] : HJ[i], q = m ? AN[i] : KN[i]; for (let n = 0; n < 6; n++, c += 4) { const u = n / 5; LEGP[c] = lerp(p.x, q.x, u); LEGP[c + 1] = lerp(p.y, q.y, u); LEGP[c + 2] = lerp(p.z, q.z, u); LEGP[c + 3] = m ? 0.082 : 0.1; } }
      // (straight down is where the cloth would hang: how far that is off the hips' own way down)
      const gx = -e1 * 0.75 + lag.z * 0.22, gz = -e9 * 0.75 + lag.x * 0.22, W3 = W * 3;
      for (let j = 0, v = 0; j <= SKV; j++) {
        const t = j / SKV, h = t * t; for (let i = 0; i < W; i++, v += 3) {
          let x = A.p[v], y = A.p[v + 1], z = A.p[v + 2]; const L = 0.115 - y; x += gx * L * t; z += gz * L * t;
          // (a leg behind the cloth pushes it out, however far out the leg has gone: ray from the middle against five balls down each bone)
          let q = Math.hypot(x, z) || 1e-4; const ux = x / q, uz = z / q; for (let c = 0; c < LEGP.length; c += 4) { const dy = y - LEGP[c + 1], rr = LEGP[c + 3], h2 = rr * rr - dy * dy; if (h2 <= 0) continue; const al = LEGP[c] * ux + LEGP[c + 2] * uz; if (al <= 0) continue; const la = LEGP[c] * uz - LEGP[c + 2] * ux, w = h2 - la * la; if (w > 0) { const n = al + Math.sqrt(w); if (n > q) q = n; } }
          if (j) { const o = v - W3, up = Math.hypot(pa[o], pa[o + 2]) * 0.93; if (q < up) q = up; } x = ux * q; z = uz * q;
          const wy = e1 * x + e5 * y + e9 * z + e13; if (wy < 0.018) { const k = 0.018 - wy; x += e1 * k; y += e5 * k; z += e9 * k; const r = 1 + h * Math.min(0.35, k * 0.8); x *= r; z *= r; }
          pa[v] = x; pa[v + 1] = y; pa[v + 2] = z;
        }
      }
      for (let j = 0, v = 0; j <= SKV; j++) { const up = j ? W3 : 0, dn = j < SKV ? W3 : 0; for (let i = 0; i < W; i++, v += 3) { const l = i ? v - 3 : v + (SKU - 1) * 3, r = i < SKU ? v + 3 : v - (SKU - 1) * 3, o = v - up, d = v + dn, qx = pa[r] - pa[l], qy = pa[r + 1] - pa[l + 1], qz = pa[r + 2] - pa[l + 2], sx = pa[d] - pa[o], sy = pa[d + 1] - pa[o + 1], sz = pa[d + 2] - pa[o + 2]; let nx = sy * qz - sz * qy, ny = sz * qx - sx * qz, nz = sx * qy - sy * qx; const k = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); na[v] = nx * k; na[v + 1] = ny * k; na[v + 2] = nz * k; } }
      ps.needsUpdate = nr.needsUpdate = true; return C;
    };
    return { mesh, geo: g };
  }

  const inkMat = () => gk('nl_inkm', () => new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.2, metalness: 0.0, envMapIntensity: 0.6 }));
  B.scribe = function (root, M) {
    const P = PS, T = P.T, Gm = scribeGeo(), J = skeleton(root, P), { hips, spine, head, arms, L } = J, hy0 = P.hipY;
    const cloth = mkMat(M, { roughness: 0.97 }, 'weave'), skirtM = mkMat(M, { roughness: 0.97, side: THREE.DoubleSide }, 'weave'), wood = mkMat(M, { roughness: 0.7 }, 'walnut'), quill = mkMat(M, { roughness: 0.7, side: THREE.DoubleSide }, null), skin = coat(M.skin, 'skin', { roughness: 0.6 }), hide = coat(M.sec, 'leather', { roughness: 0.75 }), paper = paperMat(M); wood.color.set(0xffffff); M.eye.emissiveIntensity = 0.5;
    const b = feeder(1.12), lag = { x: 0, z: 0, vx: 0, vz: 0 };
    put(spine, Gm.habit, cloth); put(spine, Gm.cowl, cloth); put(hips, Gm.seat, cloth); put(hips, Gm.belt, hide); const ends = joint(hips, 0.085, 0.1, 0.128); put(ends, Gm.ends, hide);
    for (const A of arms) { put(A.sh, Gm.sleeveU, cloth); put(A.el, Gm.sleeveF, cloth); put(A.el, Gm.wrist, skin); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, skin); }
    for (const l of L) { put(l.kn, Gm.shin, skin); put(l.an, Gm.foot, skin); }
    put(head, Gm.head, skin); put(head, Gm.hair, hide); for (const s of [-1, 1]) put(head, Gm.orb, M.eye, s * 0.0315, 0.1735, 0.0815, 0, 0, 0, [0.0052, 0.0052, 0.004]);
    const desk = joint(spine, 0, 0.075, 0.3); put(desk, Gm.desk, wood); put(desk, Gm.sheet, paper); put(desk, Gm.well, hide, -0.178, 0.011, 0.085); const run = joint(desk, 0, 0.034, 0.16); put(run, Gm.run, paper);
    put(spine, Gm.straps, hide); const pack = joint(spine, 0.02, T * 0.5, -0.158); pack.rotation.set(0.08, 0, -0.42); put(pack, Gm.rolls, paper); put(pack, Gm.ties, hide);
    const pen = joint(arms[0].hand, 0.014, -P.gripY, 0.0); put(pen, Gm.pen, quill);
    const sk = skirtOn(J, Gm, skirtM, b, lag);
    const st = {}, all = [root, hips, spine, head, desk, run, ends, ...arms.flatMap((A) => [A.sh, A.el, A.hand]), ...L.flatMap((l) => [l.hip, l.kn, l.an])], tg = V(), t2 = V(), pole = V(), dir = V(), d2 = V(), sw = [0, 0, 0, 0, 0, 0]; let last = { t: 0 };
    const swing = (dt, ax, az) => { lag.vx += (-52 * (lag.x - ax) - 6 * lag.vx) * dt; lag.x = cl(lag.x + lag.vx * dt, -1, 1); lag.vz += (-52 * (lag.z - az) - 6 * lag.vz) * dt; lag.z = cl(lag.z + lag.vz * dt, -1, 1); };
    // act: { k: 'inkthrow' | 'penlash' | 'inkline', w: its wind-up 0..1, s: the time since it struck (-1 before) }
    function pose(a, dt, act) {
      const t = a.t || 0, m = b.on ? b.m : c01(a.mv || 0), w = b.on ? b.ph : a.walk || 0, still = 1 - m, fl = a.flinch || 0, sn = b.sk || 0, fr = b.fk || 0, k = act && act.k, q = act ? act.w : 0, s = act ? act.s : -1, busy = act ? (s < 0 ? seg(q, 0, 0.2) : 1) : 0;
      const g = gait(w, 0.52 * m * (b.on && b.fw < 0 ? -1 : 1), 0.06, 0.2); for (let i = 0; i < 6; i++) sw[i] = g[i]; const s1 = sin(w), br = sin(t * 1.5 + b.seed);
      // inkthrow: down to the well (..0.34), up and back over the shoulder, dripping (..1); flung (0..0.1), and let fall
      const th = k === 'inkthrow', dip = th && s < 0 ? seg(q, 0.02, 0.26) * (1 - seg(q, 0.36, 0.6)) : 0, back = th ? (s < 0 ? seg(q, 0.38, 0.8) : 1 - seg(s, 0, 0.09)) : 0, fling = th && s >= 0 ? seg(s, 0.0, 0.1) * (1 - seg(s, 0.4, 0.75)) : 0;
      // penlash: wound right round to the left, low; let go across to the right (0..0.16)
      const la = k === 'penlash', coil = la && s < 0 ? seg(q, 0.05, 0.75) : 0, cut = la && s >= 0 ? seg(s, 0, 0.17) : 0, rel = la && s >= 0 ? 1 - seg(s, 0.45, 0.8) : 1;
      // inkline: the pen up over his head in both hands (..0.6), held shaking; driven down on the floor before him (0..0.1), kept there
      const li = k === 'inkline', hoist = li ? (s < 0 ? seg(q, 0.05, 0.6) : 1 - seg(s, 0, 0.08)) : 0, stab = li && s >= 0 ? seg(s, 0.0, 0.09) * (1 - seg(s, 0.55, 0.95)) : 0, shk = li && s < 0 && q > 0.55 ? sin(t * 58) * (q - 0.55) : 0;
      const cs = (coil + (la && s >= 0 ? 1 : 0)) * rel, tw = la ? lerp(0.95 * coil, 1, 0) * (s < 0 ? 1 : 0) + (s >= 0 ? lerp(0.95, -0.85, cut) * rel : 0) : 0;
      const hy = hy0 - 0.022 - 0.014 * Math.abs(cos(w)) * m + 0.004 * br - 0.05 * fl - 0.06 * cs - 0.36 * stab - 0.12 * sn - 0.07 * fr + 0.02 * hoist;
      root.position.set(0, 0, 0); root.rotation.set(0, 0, 0.035 * s1 * m + 0.06 * sn * sin(t * 2.2) + 0.02 * fr * sin(t * 49));
      hips.position.set(0, hy, -0.02 - 0.06 * stab); hips.rotation.set(0.05 * m + 0.42 * stab, 0.12 * s1 * m + 0.35 * tw, 0.03 * s1 * m);
      spine.rotation.set(0.3 + 0.06 * m + 0.02 * br - 0.34 * back + 0.34 * fling + 0.12 * dip - 0.46 * hoist + 0.45 * stab - 0.38 * fl + 0.3 * sn + 0.2 * fr, -0.16 * s1 * m + 0.65 * tw - 0.4 * back + 0.42 * fling + 0.03 * shk, 0.05 * dip + 0.3 * fl * (b.seed % 2 < 1 ? 1 : -1) * 0.5 + 0.02 * shk);
      // his eyes on the sheet as he waits, and now and then up at you; in a blow on you
      const c = Math.floor(t * 0.45 + b.seed), up = hsh(c) > 0.55 ? 1 : 0; b.up = damp(b.up === undefined ? 0 : b.up, act || m > 0.5 ? 1 : up, 7, dt); const wr = still * (1 - busy) * (1 - 0.75 * b.up) * (1 - sn) * (1 - fr);
      head.rotation.set(lerp(0.5, -0.12, b.up) + 0.02 * br + 0.2 * dip - 0.02 * hoist - 0.62 * stab + 0.35 * sn - 0.35 * fl - 0.1 * back, 0.1 * sin(t * 0.7) * still * (1 - busy) - 0.75 * tw + 0.3 * back - 0.35 * fling, 0.13 * sin(t * 0.53 + b.seed) * (1 - busy) + 0.25 * sn + 0.04 * shk);
      const sd = 0.05 * cs + 0.05 * stab; step(L[0], P, hy, sw[0] - 0.1 * back + 0.02 * fling - 0.12 * cs - 0.32 * stab - 0.08 * hoist, sw[1], sw[2] + 0.55 * stab, -sd); step(L[1], P, hy, sw[3] + 0.14 * back + 0.16 * fling + 0.18 * cs + 0.24 * stab + 0.1 * hoist, sw[4], sw[5], sd); L[0].an.rotation.y = -0.12; L[1].an.rotation.y = 0.14;
      desk.rotation.set(0.12 - 0.22 * spine.rotation.x + 0.02 * s1 * m - 0.25 * stab, 0, 0.02 * s1 * m); desk.position.set(0, 0.075 + 0.006 * Math.abs(s1) * m - 0.0 * hoist, 0.3);
      // the pen: at the sheet in little runs as he writes; beside him, nib down, as he walks; and the blows
      const A0 = arms[0], A1 = arms[1], ln = (t * 0.23 + b.seed) % 1, wx = 0.075 - 0.15 * (ln * 3 % 1), wz = 0.24 + 0.05 * ln;
      hangAt(J, A0, 0.6, tg); tg.x -= 0.05; tg.z += 0.1 - 0.07 * s1 * m; dir.set(-0.12, -0.72, 0.62); t2.set(wx + 0.004 * sin(t * 41) - 0.03, 0.235 + 0.006 * sin(t * 33), wz + 0.006 * sin(t * 37)); tg.lerp(t2, wr); dir.lerp(d2.set(0.25, -1, 0.35), wr); pole.set(-0.9, -0.35, -0.5);
      const go = (x, y, z, dx, dy, dz, kk) => { if (kk > 0) { tg.lerp(t2.set(x, y, z), kk); dir.lerp(d2.set(dx, dy, dz), kk); } };
      go(-0.19, 0.27, 0.33, 0.0, -1, 0.12, dip); go(-0.36, T + 0.2, -0.16, -0.25, 0.55, -0.8, back); go(-0.05, T - 0.14, 0.56, 0.12, -0.22, 1, fling);
      if (cs > 0) { const u = s < 0 ? 0 : cut; go(lerp(0.27, -0.5, u), lerp(0.2, 0.14, u) + 0.1 * sin(u * PI), lerp(0.24, 0.16, u) + 0.33 * sin(u * PI), lerp(0.95, -1, u), -0.3, lerp(0.1, 0.1, u) + 0.9 * sin(u * PI), cs); }
      go(-0.07 + 0.01 * shk, T + 0.42 + 0.012 * shk, 0.12, 0.05, 0.25, 1, hoist); go(-0.04, 0.02, 0.62, 0.03, -0.92, 0.42, stab);
      if (fl > 0) { tg.x -= 0.1 * fl; tg.y += 0.1 * fl; } reach(A0, P, tg.x, tg.y, tg.z, pole, dir.normalize());
      // the other: on the desk's edge, or thrown out to balance him, or on the pen with the first
      hangAt(J, A1, 0.6, tg); tg.x += 0.05; tg.z += 0.05 + 0.08 * s1 * m; tg.lerp(t2.set(0.225, 0.11, 0.28), 1 - 0.25 * m); let own = 1; if (back + fling > 0) { tg.lerp(t2.set(0.36, 0.3, 0.2 - 0.2 * fling), Math.max(back, fling) * 0.8); } if (cs > 0) tg.lerp(t2.set(0.34, 0.16, -0.12), cs * 0.8);
      if (hoist > 0) { tg.lerp(t2.set(0.07, T + 0.4, 0.06), hoist); own = 1 - hoist; } if (stab > 0) { tg.lerp(t2.set(0.08, 0.1, 0.52), stab); own = Math.min(own, 1 - stab); } tg.y -= 0.16 * sn; pole.set(0.45, -0.9, -0.6); reach(A1, P, tg.x, tg.y, tg.z, pole, null, 0.5 + 0.9 * (1 - own)); A1.hand.rotation.x = -0.35 * own;
      swing(dt, -0.2 * m * (b.fw < 0 ? -1 : 1) - 0.1 * stab + 0.2 * fl, 0.12 * s1 * m + 0.4 * (cs > 0 && s >= 0 ? cut * rel : 0));
      const tilt = spine.rotation.x + hips.rotation.x + desk.rotation.x; run.rotation.set(cl(-tilt + lag.x * 0.7, -1.3, 0.5), 0, lag.z * 0.6); ends.rotation.set(-hips.rotation.x + lag.x * 0.5 - 0.12, 0, lag.z * 0.7);
    }
    // his last: down on his knees, then over on his side, the desk under him. k 0..1
    function die(k) {
      const k1 = seg(k, 0, 0.36), k2 = Math.pow(c01((k - 0.36) / 0.36), 2), bn = k > 0.72 ? 0.05 * Math.exp(-(k - 0.72) * 16) * Math.abs(sin((k - 0.72) * 30)) : 0, hy = lerp(hy0 - 0.03, 0.5, k1);
      root.rotation.set(0.12 * k2, 0.35 * k2, -(1.42 * k2 - bn)); root.position.set(-0.2 * k2, 0.17 * k2, 0); hips.position.set(0, hy, 0.02 * k1); hips.rotation.set(0.1 * k1, 0, 0);
      spine.rotation.set(lerp(0.3, 0.6, k1) - 0.15 * k2, 0.2 * k2, 0.12 * k1 - 0.1 * k2); head.rotation.set(lerp(0.3, 0.6, k1) - 0.2 * k2, 0.2 * k2, 0.35 * k1 - 0.55 * k2);
      for (const l of L) { l.hip.rotation.set(-0.15 * k1 - (l.s < 0 ? 0.2 : 0.45) * k2, 0, l.s * 0.05 - (l.s > 0 ? 0.3 : 0) * k2); l.kn.rotation.set(Math.max(0.08, 1.52 * k1 - (l.s < 0 ? 1.32 : 1.15) * k2), 0, 0); l.an.rotation.set(0.9 * k1, 0, 0); }
      desk.rotation.set(0.1 + 0.25 * k1, 0, 0.1 * k2); desk.position.set(0, 0.075 - 0.02 * k1, 0.3);
      for (const A of arms) { hangAt(J, A, 0.6, tg); tg.x += A.s * 0.05; tg.lerp(t2.set(A.s < 0 ? -0.12 : 0.16, A.s < 0 ? T * 0.95 : T * 0.35, A.s < 0 ? 0.42 : 0.4), sm(c01(k2 * 1.2))); pole.set(A.s * 0.6, -0.4, -0.5); if (A.s < 0) reach(A, P, tg.x, tg.y, tg.z, pole, dir.set(-0.1, 0.3, 1).normalize()); else reach(A, P, tg.x, tg.y, tg.z, pole, null, 0.4); }
      run.rotation.set(-0.9 * (1 - k2) * k1, 0, 1.0 * k2); ends.rotation.set(0, 0, 0.9 * k2);
    }
    return {
      J, h: hy0 + P.spY + T + 0.27, r: 0.42, fa: { vy: 0, blood: 0x07070c }, nl: b, pen, core: { r: 0.18, o: V(0, hy0 + 0.2, 0) },
      hits: [{ n: head, r: 0.115, part: 'head', o: V(0, 0.18, 0) }, { n: spine, r: 0.2, part: 'body', o: V(0, T * 0.52, 0) }, { n: hips, r: 0.18, part: 'body', o: V(0, -0.06, 0) }, { n: hips, r: 0.2, part: 'body', o: V(0, -0.42, 0) }],
      orn: { head, back: spine, backZ: [-0.15, -0.15], backY: T * 0.6 }, mats: [cloth, skirtM, wood, quill, paper], own: [sk.geo],
      animate(a) {
        const dt = clock(st, a.t || 0); last = a;
        // up off his knees, from the floor he had been writing on
        if (b.rise < 1) { const k = b.rise; pose(a, dt, null); die(0.34 * (1 - seg(k, 0.35, 1))); root.position.y -= 0.35 * (1 - seg(k, 0, 0.5)); return; }
        const w = winding(b, a, dt); pose(a, dt, w > 0 ? { k: 'inkline', w: Math.min(1, w), s: -1 } : null);
      },
      strike(k, q) { layOver(all, q, () => pose(last, 0, { k, w: q.w, s: q.k })); },
      die(e) { die(c01(e.deathT / 1.1)); },
      down(k) { if (k > 0.002) die(k); },
    };
  };

  // ---------------------------------------------------------------- the sounds (made of audio.js's pieces)
  const mk = (pos, dur, vol, fn) => { if (G.sfx && G.sfx.make) G.sfx.make(pos, dur, vol, fn); };
  const camD = (p) => p.distanceTo(G.camera.position);
  // flap: a pair of boards clapped on the air; rustle: leaves run through; thud: a book let fall; wet: ink on stone; scratch: the pen
  const flap = (k, t, g) => { k.nz({ t, buf: 'pink', f: [['bandpass', k.vr(520, 0.25), 1.1]], g, a: 0.012, d: 0.05 }); k.nz({ t: t + 0.01, f: [['bandpass', k.vr(2600, 0.2), 1.2]], g: g * 0.3, a: 0.006, d: 0.035 }); };
  const rustle = (k, t, d, g) => { const n = Math.round(d * 34); for (let i = 0; i < n; i++) k.nz({ t: t + i / n * d, f: [['bandpass', k.vr(3300, 0.35), 1.6]], g: g * (0.4 + 0.6 * Math.random()), a: 0.004, d: 0.02 }); };
  const thud = (k, t, g) => { k.nz({ t, buf: 'brown', f: [['lowpass', k.vr(420, 0.2)]], g, a: 0.001, d: 0.07 }); k.nz({ t: t + 0.004, buf: 'pink', f: [['bandpass', k.vr(1100, 0.2), 1.2]], g: g * 0.4, a: 0.001, d: 0.04 }); };
  const wet = (k, t, g) => { k.nz({ t, buf: 'pink', f: [['bandpass', k.vr(900, 0.2), 1.3, 320, 0.12]], g, a: 0.002, d: 0.11 }); k.tn({ t, type: 'sine', f0: k.vr(420, 0.2), f1: 130, g: g * 0.35, a: 0.002, d: 0.08 }); for (let i = 0; i < 4; i++) k.tn({ t: t + 0.04 + 0.16 * Math.random(), type: 'sine', f0: k.vr(900, 0.4), f1: 1500, g: g * 0.08, a: 0.002, d: 0.02 }); };
  const SND = {
    flutter(pos, v) { mk(pos, 0.5, 0.3 * v, (k) => { for (let i = 0; i < 5; i++) flap(k, k.t + i * 0.075 * k.vr(1, 0.3), 0.6 + 0.3 * Math.random()); rustle(k, k.t, 0.35, 0.16); }); },
    cry(pos, v, p) { mk(pos, 0.7, 0.55 * v, (k) => { rustle(k, k.t, 0.5, 0.5); for (let i = 0; i < 8; i++) flap(k, k.t + i * 0.05, 0.4 + 0.05 * i); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 700 * p, 3, 1700 * p, 0.4]], g: 0.35, a: 0.2, d: 0.25 }); }); },
    fall(pos, n) { mk(pos, 0.9, 0.7, (k) => { for (let i = 0; i < n; i++) thud(k, k.t + (n > 1 ? 0.5 * Math.random() : 0), 0.5 + 0.5 * Math.random()); rustle(k, k.t, 0.3, 0.2); }); },
    scratch(pos) { mk(pos, 0.7, 0.22, (k) => { for (let i = 0; i < 6; i++) k.nz({ t: k.t + i * 0.1 * k.vr(1, 0.2), f: [['bandpass', k.vr(4200, 0.15), 3, k.vr(5200, 0.15), 0.06]], g: 0.5, a: 0.015, d: 0.05 }); }); },
    step(pos, v) { mk(pos, 0.16, 0.26 * v, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 380]], g: 0.7, a: 0.002, d: 0.05 }); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', k.vr(1300, 0.2), 1]], g: 0.2, a: 0.03, d: 0.1 }); }); },
    drop(pos) { mk(pos, 0.12, 0.2, (k) => k.tn({ t: k.t, type: 'sine', f0: k.vr(700, 0.2), f1: 1300, g: 0.4, a: 0.001, d: 0.03 })); },
  };
  if (G.sfx && G.sfx.monster) {   // (the flock has no voice but its leaves)
    const mon0 = G.sfx.monster, die0 = G.sfx.monsterDie;
    G.sfx.monster = function (pos, kind, pitch, vol) { if (kind === 'bookswarm') return SND.cry(pos, vol || 1, pitch || 1); return mon0.apply(this, arguments); };
    G.sfx.monsterDie = function (pos, kind) { if (kind === 'bookswarm') return SND.fall(pos, 9); return die0.apply(this, arguments); };
  }

  // ---------------------------------------------------------------- what comes off them, on every screen
  const FX = () => G.fx, _w = V();
  const scraps = (p, n, v) => { for (let i = 0; i < n; i++) FX().norm.spawn(p.x + R(-0.15, 0.15), p.y + R(-0.15, 0.15), p.z + R(-0.15, 0.15), R(-v, v), R(0, v), R(-v, v), R(0.7, 1.4), R(0.03, 0.06), 0.03, 0.66, 0.6, 0.45, 0.95, 1.6, 2.6); };
  const inkDrops = (p, d, n, v) => { for (let i = 0; i < n; i++) FX().drops.spawn(p.x + R(-0.08, 0.08), p.y + R(-0.08, 0.08), p.z + R(-0.08, 0.08), (d ? d.x : 0) + R(-v, v), (d ? d.y : 0) + R(0, v), (d ? d.z : 0) + R(-v, v), R(0.35, 0.7), R(0.01, 0.022), 0.01, 0.01, 0.016, 9.8, 0.3, 0.035); };
  const AMB = {
    swarm(e, dt, near) {
      const b = e.model.nl, hp = e.hp + (e.shield || 0); if (b.hp0 !== undefined && hp < b.hp0 - 0.5 && G.game.time - (b.scT || 0) > 0.05) { b.scT = G.game.time; scraps(e.centerPos(), 5, 2.4); } b.hp0 = hp;
      if (near && (b.fT = (b.fT || R(0, 0.5)) - dt) <= 0) { b.fT = R(0.42, 0.62); SND.flutter(e.centerPos(), 0.6 + 0.4 * c01(b.v / 6)); }
      if (near && Math.random() < dt * 0.5) scraps(e.centerPos(), 1, 0.7);
    },
    scribe(e, dt, near) {
      const b = e.model.nl, s = Math.floor(b.ph / PI + 0.35); if (s !== b.st0) { if (b.st0 !== undefined && near && b.v > 0.5 && camD(e.pos) < 18) SND.step(e.pos, 0.8); b.st0 = s; }
      if (!near) return; if (b.m < 0.2 && (b.wT = (b.wT || 1) - dt) <= 0) { b.wT = R(0.9, 1.8); if ((b.up || 0) < 0.4) SND.scratch(e.centerPos()); }
      if (Math.random() < dt * 1.3) { e.model.pen.localToWorld(_w.set(0, 0, 0.2)); inkDrops(_w, null, 1, 0.05); } if (Math.random() < dt * 0.8) { e.model.J.head.localToWorld(_w.set(R(-0.02, 0.02), 0.06, 0.09)); inkDrops(_w, null, 1, 0.03); }
    },
  };
  const DFX = {
    swarm(e, T0, T) { const c = e.centerPos(); if (T0 <= 0 && T > 0) { scraps(c, 26, 3.2); FX().dust(c, UP, 0x9a8c6c, 5); } if (T0 < 0.75 && T >= 0.75) FX().dust(_w.copy(e.pos), UP, 0x8a7c60, 6); },
    scribe(e, T0, T) { if (T0 < 0.36 && T >= 0.36) SND.fall(e.pos.clone(), 1); if (T0 < 0.78 && T >= 0.78) { SND.fall(e.pos.clone(), 3); const y = H.floor(e.pos.x, e.pos.y, e.pos.z); if (y != null) { _w.set(e.pos.x + cos(e.yaw) * -0.6, y + 0.02, e.pos.z + sin(e.yaw) * 0.6); FX().decal(_w, UP, 'splat', R(0.9, 1.2), true, 0x07070c); inkDrops(_w.clone().setY(y + 0.2), null, 12, 1.6); } } },
  };
  const EP = E.Enemy.prototype, an0 = EP.animate, ud0 = EP.updateDeath;
  EP.animate = function (dt) {
    const m = this.model, b = m && m.nl; if (b && this._sunk && !(this.attackState && typeof this.attackState.low === 'number')) { this._sunk = false; this.alt = R(2.6, 3.6); }
    if (b) { const k0 = b.rT > 0 ? b.rise : 0; feed(this, b, dt); if (this.state === 'spawn' && k0 <= 0.02 && b.rise > 0.02 && camD(this.pos) < 40) { if (this.def.nl === 'swarm') { SND.cry(this.centerPos(), 0.8, 1); scraps(this.centerPos(), 12, 2); } else { inkDrops(V(this.pos.x, this.pos.y + 0.2, this.pos.z), V(0, 1.5, 0), 14, 1.2); mk(this.pos.clone(), 0.4, 0.5, (k) => wet(k, k.t, 0.8)); } } }
    const r = an0.call(this, dt);
    if (b && dt > 0 && this.alive && !this.dying && this.state !== 'spawn') { const d = camD(this.pos); if (d < 40) AMB[this.def.nl](this, dt, d < 26); }
    return r;
  };
  EP.updateDeath = function (dt) { const T0 = this.deathT, r = ud0.call(this, dt), f = this.model && this.model.nl && DFX[this.def.nl]; if (f && !this.removed && camD(this.pos) < 40) f(this, T0, this.deathT); return r; };

  // ---------------------------------------------------------------- pictures the blows use again and again: made once each, a few of each
  const SHOWN = [];
  const pool = (n, make) => { const L = []; let i = 0; return () => { let s = L.find((o) => !o.on); if (!s && L.length < n) { s = make(); L.push(s); SHOWN.push(s); } if (!s) { s = L[i++ % n]; } s.id = (s.id || 0) + 1; s.on = true; s.g.visible = true; if (s.g.parent !== G.scene) G.scene.add(s.g); return s; }; };
  // run(s, T, fn): fn(t, dt) on the foes' clock for T seconds, then it is put away (unless it has been taken for another by then)
  const run = (s, T, fn) => { const id = s.id; let t = 0; const off = () => { if (s.id === id) { s.on = false; s.g.visible = false; } }; fn(0, 0); MV.goOn(T, (dt) => { if (s.id !== id) return; t += dt; if (t >= T - 0.034) return off(); fn(t, dt); }); };
  const clear0 = E.clear; E.clear = function () { const r = clear0.apply(this, arguments); for (const s of SHOWN) { s.id = (s.id || 0) + 1; s.on = false; s.g.visible = false; if (s.g.parent) s.g.parent.remove(s.g); } return r; };
  // whoever stands in it on this page is slowed (no harm in it: each page looks after its own player)
  const mired = (inside) => { const Q = G.player; if (!Q || Q.dead || !Q.pos) return; const p = MV.at(); if (p && inside(p)) Q.st.slow = Math.max(Q.st.slow || 0, 0.35); };

  // the pool: laid on the floor as it lies, drawn in where the floor ends or a wall stands
  const PU = 28, PR = 4, PUD = { r: 1.25, T: 4.5 };
  const puddle = pool(8, () => { const g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((PU * PR + 1) * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((PU * PR + 1) * 3), 3)); for (let i = 0; i < PU; i++) { const n = (i + 1) % PU; idx.push(0, 1 + i, 1 + n); for (let j = 0; j < PR - 1; j++) { const a = 1 + j * PU + i, b = 1 + j * PU + n; idx.push(a, a + PU, b, b, a + PU, b + PU); } } g.setIndex(idx); const m = new THREE.Mesh(g, inkMat()); m.frustumCulled = false; m.receiveShadow = true; return { g: m }; });
  function layPuddle(c, r, seed) {
    const s = puddle(), P = s.g.geometry.attributes.position, N = s.g.geometry.attributes.normal, D = [];
    for (let i = 0; i < PU; i++) {
      const a = i / PU * TAU, sp = hsh(seed + i * 1.7), d = V(sin(a), 0, cos(a)); let l = r * (0.72 + 0.16 * sin(a * 3 + seed) + 0.1 * sin(a * 7 + seed * 2) + (sp > 0.8 ? 0.3 * (sp - 0.6) : 0)); l = Math.min(l, E.clearTo(c, d, l + 0.1, 0.35) - 0.05);
      for (let q = 0; q < 6 && l > 0.1; q++) { const y = H.floor(c.x + d.x * l, c.y, c.z + d.z * l); if (y != null && Math.abs(y - c.y) < 0.12) break; l *= 0.75; } D.push(Math.max(0.06, l));
    }
    // (its rim stands up a little, as a pool's does)
    const RK = [0.45, 0.84, 0.96, 1], RH = [0.02, 0.018, 0.012, 0.002], RN = [0, 0.12, 0.7, 1.4]; N.setXYZ(0, 0, 1, 0);
    for (let j = 0; j < PR; j++) for (let i = 0; i < PU; i++) { const a = i / PU * TAU, t = RN[j]; N.setXYZ(1 + j * PU + i, sin(a) * sin(t), cos(t), cos(a) * sin(t)); } N.needsUpdate = true; s.g.position.set(c.x, c.y, c.z);
    run(s, PUD.T + 0.6, (t) => {
      const k = seg(t, -0.02, 0.16) * (1 - 0.95 * seg(t, PUD.T, PUD.T + 0.55)), h = 0.014 + 0.5 * k * 0.02; P.setXYZ(0, 0, h + 0.008, 0); for (let j = 0; j < PR; j++) for (let i = 0; i < PU; i++) { const a = i / PU * TAU, l = D[i] * RK[j] * k; P.setXYZ(1 + j * PU + i, sin(a) * l, 0.008 + RH[j] * k, cos(a) * l); } P.needsUpdate = true;
      if (k > 0.5) mired((p) => { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); return p.y - c.y < 0.3 && p.y - c.y > -0.4 && d < D[((Math.round(Math.atan2(dx, dz) / TAU * PU) % PU) + PU) % PU] * k + 0.15; });
    });
  }

  // ================================================================ the blows
  const lvl = (toT, h) => Math.abs(toT.y) < h, dirTo = (v) => H.flat(v.x, v.z), side = (f) => V(f.z, 0, -f.x), along = (t, p, f) => (t.x - p.x) * f.x + (t.z - p.z) * f.z, off = (t, p, f) => Math.abs((t.x - p.x) * f.z - (t.z - p.z) * f.x);
  const lane = (A, p, f, L, w, dur) => { let y = p.y; for (let s = 1; s <= L; s += 1) { const h = H.floor(p.x + f.x * s, p.y + 0.5, p.z + f.z * s); if (h != null && h > y) y = Math.min(h, p.y + 0.4); } const a = V(p.x, y, p.z); return H.lane(A, a, a.clone().addScaledVector(f, L), w, dur, WARN); };
  const strike = (id, o) => (e, J, q) => { const f = e.model.strike; if (f) f(id, q, o && o(e)); };
  // the flock brought down to the height y for the frame (low: on a field of one floor. Where floors lie over one another enemies.js goes by
  // the height it keeps over the host, alt). Its own is given back once no blow holds it (EP.animate)
  const sink = (e, A, y) => { A.low = y; e.alt = y - G.player.pos.y; e.climb = 0; e._sunk = true; };
  const STILL = { x: 0, z: 0, speed: 0, fly: true };

  // ------------------------------------------------ the flock
  // ram: it comes down to the height of your breast, strung out in a line, and goes through where you stood
  const RAM = { wind: 0.95, v: 13.5, hw: 0.5, L: 13, low: 0.42 };
  MV.S.bookGather = (pos) => mk(pos, 1, 0.8, (k) => { for (let i = 0; i < 15; i++) flap(k, k.t + 0.9 * Math.pow(i / 15, 0.8), 0.3 + 0.035 * i); rustle(k, k.t, 0.85, 0.24); });
  MV.S.bookRam = (pos) => mk(pos, 0.9, 1, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 380, 0.9, 1300, 0.35]], g: 0.9, a: 0.08, d: 0.5 }); for (let i = 0; i < 16; i++) flap(k, k.t + i * 0.036, 0.7); });
  const clearFly = (p, f, y, L) => { let l = L; for (const s of [-0.45, 0.45]) for (const h of [0.35, 1.05]) l = Math.min(l, E.clearTo(V(p.x + f.z * s, y, p.z - f.x * s), f, L, h)); for (let q = 0.5; q < l; q += 0.5) if (!E.airOk(p.x + f.x * q, p.z + f.z * q)) return q - 0.5; return l; };
  const ram = {
    id: 'ram', k: 'n', lockYaw: true,
    can(e, t, toT, d) { if (d < 3.5 || d > 11.5) return null; const y = H.floor(t.pos.x, t.pos.y, t.pos.z); if (y == null || t.pos.y - y > 1.6) return null; return clearFly(e.pos, dirTo(toT), y + RAM.low, d) > d - 0.4 ? RAM.wind : null; },
    begin(e, A, t, toT, d) {
      A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); A.y = H.floor(t.pos.x, t.pos.y, t.pos.z); if (A.y == null) A.y = t.pos.y; sink(e, A, A.y + RAM.low); A.p = V(e.pos.x, A.y, e.pos.z);
      A.L = Math.max(1, Math.min(d + 3.2, clearFly(e.pos, A.f, A.low, RAM.L) - 0.7)); lane(A, A.p, A.f, A.L + 0.9, RAM.hw * 2, A.wind + 0.1); MV.sound('bookGather', e.centerPos());
    },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.over) sink(e, A, A.y + RAM.low); if (!A.on) return STILL; if (!A.gone) { A.gone = true; MV.sound('bookRam', e.centerPos()); }
      const s = along(e.pos, A.p, A.f), T = A.L / RAM.v; if (!A.over) MV.each(tgt, (t) => { const u = along(t.pos, A.p, A.f), y = t.pos.y - e.pos.y; if (u > s - 1.5 && u < s + 1.5 && off(t.pos, A.p, A.f) < RAM.hw + 0.28 && y < 1.15 && y > -1.75 && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1.15, { src: 'melee', dir: A.f, knock: 5, shake: 0.4 }); });
      if (s >= A.L - 0.1 || A.s > T + 0.35 || (A.s > 0.1 && e.hitWallFlag)) A.over = true;
      if (A.over) { A.low = undefined; MV.end(e); return STILL; }
      return { x: A.f.x, z: A.f.z, speed: Math.min(RAM.v, (A.L - s) / Math.max(dt, 1e-3)), fly: true };
    },
    pose: strike('ram'),
  };
  // pages: the books laid open at you, their leaves running; five leaves are torn out of them and come flat and edge on, in a fan
  const PG = { n: 5, gap: 0.17, v: 13, L: 19, wind: 0.85, hw: 0.2 };
  MV.S.pageRun = (pos) => mk(pos, 0.95, 0.8, (k) => { rustle(k, k.t, 0.8, 0.6); k.nz({ t: k.t, f: [['bandpass', 2200, 1.4, 4800, 0.8]], g: 0.24, a: 0.7, d: 0.1 }); });
  MV.S.pageCut = (pos) => mk(pos, 0.5, 0.9, (k) => { for (let i = 0; i < 5; i++) k.nz({ t: k.t + i * 0.018, f: [['bandpass', k.vr(3600, 0.2), 1.6, 1500, 0.2]], g: 0.6, a: 0.004, d: 0.16 }); flap(k, k.t, 1); });
  const pagesP = pool(4, () => { const m = new THREE.InstancedMesh(leafGeo(), gk('nl_paperm', () => paperMat(null)), PG.n * 2); m.frustumCulled = false; m.castShadow = true; return { g: m }; });
  // (from p, turned yaw, raised pitch; L: how far each goes before a wall. There it is crumpled and falls)
  MV.V.pageFan = (p, yaw, pitch, L) => {
    const s = pagesP(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), o = V(), sc = V();
    run(s, 2.6, (t) => {
      for (let i = 0; i < PG.n * 2; i++) {
        const j = i % PG.n, tr = i >= PG.n, a = yaw + (j - (PG.n - 1) / 2) * PG.gap + (tr ? 0.03 * (hsh(i) - 0.5) : 0), d = PG.v * t - (tr ? 0.55 + 0.4 * hsh(i + 3) : 0), l = L[j] - 0.12, u = Math.min(d, l), c = cos(pitch), late = Math.max(0, (d - l) / PG.v), k = tr ? 0.6 : 1.12;
        o.set(p.x + sin(a) * c * u, p.y + sin(pitch) * u, p.z + cos(a) * c * u); let vis = d > 0 ? 1 : 0; if (late > 0) { o.x += 0.3 * sin(late * 7 + i) * late - sin(a) * 0.25 * Math.min(1, late * 3); o.y -= 1.7 * late * late + 0.3 * late; o.z += 0.3 * cos(late * 6 + i) * late - cos(a) * 0.25 * Math.min(1, late * 3); vis = 1 - seg(late, 0.5, 0.85); }
        // (edge on: flat to the floor, rolling as it goes)
        eu.set(-PI / 2 - pitch + (late ? late * 5 : 0.12 * sin(t * 30 + i)), a, late ? late * 6 + i : (tr ? t * 14 + i : 0.35 * sin(t * 22 + i * 2))); m4.compose(o, q.setFromEuler(eu), sc.setScalar(Math.max(1e-4, k * vis))); s.g.setMatrixAt(i, m4);
      }
      s.g.instanceMatrix.needsUpdate = true; if (t < 0.6) { const j = (Math.random() * PG.n) | 0, a = yaw + (j - 2) * PG.gap, u = PG.v * t; if (u < L[j]) scraps(o.set(p.x + sin(a) * u, p.y + sin(pitch) * u, p.z + cos(a) * u), 1, 0.4); }
    });
  };
  const pages = {
    id: 'pages', k: 'n', away: (A) => !!A.gone,
    can: (e, t, toT, d) => (d > 1.2 && d < 17 && Math.abs(toT.y) < 9 ? PG.wind : null),
    begin(e) { MV.sound('pageRun', e.centerPos()); },
    update(e, A, dt, tgt) {
      if (!A.on) return STILL;
      if (!A.gone) {
        A.gone = true; const c = e.centerPos(), q = tgt.eye.clone(); q.y = tgt.pos.y + (tgt.eye.y - tgt.pos.y) * 0.72; const f = H.flat(q.x - c.x, q.z - c.z); A.o = c.clone().addScaledVector(f, 0.45); if (!G.world.los(c, A.o)) A.o = c; const yaw = Math.atan2(q.x - A.o.x, q.z - A.o.z), pt = Math.atan2(q.y - A.o.y, Math.max(0.5, Math.hypot(q.x - A.o.x, q.z - A.o.z)));
        A.d = []; A.l = []; for (let i = 0; i < PG.n; i++) { const a = yaw + (i - (PG.n - 1) / 2) * PG.gap, d = V(sin(a) * cos(pt), sin(pt), cos(a) * cos(pt)); A.d.push(d); A.l.push(Math.round(E.clearTo(A.o, d, PG.L, 1e-6) * 100) / 100); }
        A.u = 0; MV.show('pageFan', A.o.clone(), yaw, pt, A.l); MV.sound('pageCut', A.o.clone());
      }
      if (!A.over) {
        // (each leaf's place now and a frame ago, against the height of whoever stands there)
        const u1 = PG.v * A.s, u0 = A.u; A.u = u1; let left = false; const MC = G.world.movers;   // (a case that has come into its way since it was thrown stops it: the picture reads the same lengths)
        for (let i = 0; i < PG.n; i++) { if (u0 > A.l[i]) continue; left = true; const d = A.d[i]; if (MC) { const x = A.o.x + d.x * u0, y = A.o.y + d.y * u0, z = A.o.z + d.z * u0; if (MC.some(({ col: c }) => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && y < c.y1)) { A.l[i] = u0; continue; } } const hz = Math.hypot(d.x, d.z) || 1; MV.each(tgt, (t) => { const x = t.pos.x - A.o.x, z = t.pos.z - A.o.z, s = (x * d.x + z * d.z) / hz / hz, r = Math.abs(x * d.z - z * d.x) / hz; if (s < u0 - 0.35 || s > Math.min(u1, A.l[i]) + 0.3 || r > PG.hw + 0.27) return; const y = A.o.y + d.y * s; if (y > t.pos.y - 0.05 && y < t.eye.y + 0.2 && MV.once(A, t)) H.hit(e, t, 0.95, { src: 'ranged', dir: V(d.x, 0, d.z), knock: 1.5, shake: 0.2 }); }); }
        if (!left) A.over = true;
      }
      if (A.s > 0.5 && e.attackState === A) A.rest = true; if (A.over || A.s > 1.7) MV.end(e);
      return STILL;
    },
    pose: strike('pages'),
  };
  // rain: it rises over the place where you stand, draws together, and lets itself fall there, book by book; it lies a moment before it is up again
  MV.S.bookFall = (pos) => mk(pos, 0.9, 1, (k) => { for (let i = 0; i < NB; i++) thud(k, k.t + rainAt(i).T, 0.7 + 0.3 * hsh(i)); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 1400, 1, 500, 0.3]], g: 0.5, a: 0.12, d: 0.2 }); rustle(k, k.t + 0.3, 0.4, 0.3); });
  MV.V.bookFall = (c) => { for (let i = 0; i < NB; i += 2) { const D = rainAt(i); G.vfx.after(() => { _w.set(c.x + sin(D.a) * D.r, c.y + 0.05, c.z + cos(D.a) * D.r); FX().dust(_w, V(0, 0.3, 0), 0x9a8c6c, 2); scraps(_w.setY(c.y + 0.2), 2, 1.4); }, D.T * 1000, true); } };
  const room = (c, h) => { const w = G.world, r = w.raycast(V(c.x, c.y + 0.4, c.z), UP, h); return !r; };
  const rain = {
    id: 'rain', k: 'b',
    can(e, t, toT, d) { if (d > 13) return null; const y = H.floor(t.pos.x, t.pos.y, t.pos.z); if (y == null || t.pos.y - y > 1.6 || !H.walk(t.pos.x, t.pos.z, y) || !E.airOk(t.pos.x, t.pos.z)) return null; const c = V(t.pos.x, y, t.pos.z), l = Math.min(1.9, RAIN.wind + d / 16); return room(c, RAIN.up + 1.3) && clearFly(e.pos, dirTo(toT), Math.max(e.pos.y, y + 1.4), d) > d - 0.5 ? l : null; },
    begin(e, A, t) { A.c = H.onFloor(t.pos); H.ring(A, A.c, RAIN.r, A.wind + 0.25, WARN); MV.sound('bookGather', e.centerPos()); },
    update(e, A, dt, tgt) {
      sink(e, A, A.c.y + RAIN.up); if (!A.on) { const x = A.c.x - e.pos.x, z = A.c.z - e.pos.z, l = Math.hypot(x, z); return l > 0.05 ? { x: x / l, z: z / l, speed: Math.min(15, l / Math.max(dt, 0.04)), fly: true } : STILL; }
      if (!A.gone) { A.gone = true; const fy = G.world.floorBelow(e.pos.x, e.pos.y + 0.2, e.pos.z); A.at = V(e.pos.x, fy > -50 ? fy : A.c.y, e.pos.z); A.shut = A.at.y > A.c.y + 1.5; if (Math.hypot(A.at.x - A.c.x, A.at.z - A.c.z) > 0.6) { MV.wipe(A.marks, true); A.miss = true; } MV.show('bookFall', A.at.clone()); MV.sound('bookFall', A.at.clone()); }
      // (its books come down between 0.2 and 0.42: whoever is still under them)
      if (!A.shut && A.s > 0.2 && A.s < RAIN.T + 0.05) MV.each(tgt, (t) => { if ((H.inRing(t, A.at, RAIN.r - 0.1, 1.9) || E.inFall(t.pos, A.at, RAIN.r + 0.2, { up: 1.9, top: RAIN.up + 0.8 })) && E.openAt(A.at, t) && MV.once(A, t)) H.hit(e, t, 1.45, { src: 'aoe', from: A.at, knock: 2, shake: 0.6 }); });
      if (A.s > RAIN.lie + 0.35) { A.low = undefined; MV.end(e); }
      return STILL;
    },
    pose: strike('rain'),
  };
  MV.set('ff_bookswarm', [ram, pages, rain]);

  // ------------------------------------------------ the scribe
  // inkthrow: a penful of it flung in a bow; where it comes down it bursts and lies there, and slows whoever is in it
  const TH = { wind: 0.95, T: 0.62, r: 1.5, max: 16 };
  MV.S.inkDip = (pos) => mk(pos, 0.9, 0.7, (k) => { k.nz({ t: k.t + 0.12, f: [['bandpass', 3400, 5]], g: 0.4, a: 0.001, d: 0.02 }); k.nz({ t: k.t + 0.3, f: [['bandpass', 3900, 5]], g: 0.4, a: 0.001, d: 0.02 }); wet(k, k.t + 0.16, 0.35); k.nz({ t: k.t + 0.5, buf: 'pink', f: [['bandpass', 600, 1.2, 1100, 0.3]], g: 0.3, a: 0.2, d: 0.15 }); });
  MV.S.inkFling = (pos) => mk(pos, 0.4, 0.8, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 700, 1, 2100, 0.14]], g: 0.9, a: 0.04, d: 0.12 }); wet(k, k.t + 0.05, 0.4); });
  MV.S.inkBurst = (pos) => mk(pos, 0.6, 1, (k) => { wet(k, k.t, 1); k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 380]], g: 0.8, a: 0.001, d: 0.1 }); for (let i = 0; i < 7; i++) wet(k, k.t + 0.05 + 0.2 * Math.random(), 0.12); });
  const blobGeo = () => gk('nl_blob', () => { const g = new THREE.SphereGeometry(0.15, 14, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.16 * sin(x * 30 + 1) * sin(y * 26) + 0.1 * sin(z * 40), t = z < 0 ? 1 - z * -1.5 : 1; p.setXYZ(i, x * k * t, y * k * t, z * k * (z < 0 ? 2.1 : 1)); } g.computeVertexNormals(); return g; });
  const blobP = pool(6, () => { const m = new THREE.Mesh(blobGeo(), inkMat()); m.castShadow = true; m.frustumCulled = false; return { g: m }; });
  const bow = (a, c, k, out) => { const h = 0.9 + 0.09 * Math.hypot(c.x - a.x, c.z - a.z); return out.set(lerp(a.x, c.x, k), lerp(a.y, c.y, k) + 4 * h * k * (1 - k), lerp(a.z, c.z, k)); };
  MV.V.inkBlob = (a, c, T, sd) => { const s = blobP(), p = V(), q = V(); run(s, T + 0.04, (t) => { const k = Math.min(1, t / T); bow(a, c, k, p); bow(a, c, Math.min(1.02, k + 0.02), q); s.g.position.copy(p); s.g.lookAt(q); s.g.rotateZ(t * 9); s.g.scale.setScalar(0.75 + 0.3 * Math.min(1, t * 5)); inkDrops(p, V((c.x - a.x) / T * 0.3, 0, (c.z - a.z) / T * 0.3), 2, 0.5); }); };
  MV.V.inkPool = (c, r, sd) => { layPuddle(c, r, sd); inkDrops(V(c.x, c.y + 0.15, c.z), V(0, 2.2, 0), 26, 2.8); for (let i = 0; i < 5; i++) { const a = i * 1.3 + sd, x = c.x + sin(a) * r * R(0.9, 1.25), z = c.z + cos(a) * r * R(0.9, 1.25), y = H.floor(x, c.y, z); if (y != null && Math.abs(y - c.y) < 0.15 && E.clearTo(c, V(sin(a), 0, cos(a)), r * 1.3, 0.3) > r * 1.25) FX().decal(V(x, y, z), UP, 'splat', R(0.2, 0.42), true, 0x07070c); } };
  // (the way from his pen to the place: nothing in it, by three pieces of the bow)
  const bowClear = (a, c) => { const w = G.world, p = a.clone(), q = V(); for (let i = 1; i <= 4; i++) { bow(a, V(c.x, c.y + 0.25, c.z), i / 4, q); if (!w.los(p, q)) return false; p.copy(q); } return true; };
  const inkthrow = {
    id: 'inkthrow', k: 'n', away: (A) => !!A.gone,
    can(e, t, toT, d) { if (d < 3 || d > TH.max || Math.abs(toT.y) > 5) return null; const y = H.floor(t.pos.x, t.pos.y, t.pos.z); if (y == null || t.pos.y - y > 2) return null; return bowClear(V(e.pos.x, e.pos.y + 1.7, e.pos.z), V(t.pos.x, y, t.pos.z)) ? TH.wind : null; },
    begin(e, A) { MV.sound('inkDip', e.centerPos()); },
    update(e, A, dt, tgt) {
      // (where you are as his arm goes back: the ring is there from then on)
      if (!A.c && A.t > A.wind - 0.42) { A.c = H.onFloor(tgt.pos); H.ring(A, A.c, TH.r, A.wind - A.t + TH.T, WARN); }
      if (A.c && !A.gone) { const f = H.flat(A.c.x - e.pos.x, A.c.z - e.pos.z); A.yaw = Math.atan2(f.x, f.z); e.yaw += U.wrapAngle(A.yaw - e.yaw) * Math.min(1, dt * 10); } if (!A.on) return MV.STAND;
      if (!A.gone && A.s > 0.05) {
        A.gone = true; A.t1 = A.s; A.a = H.at(e.model.pen, 0, 0, 0.16); const b0 = V(e.pos.x, A.a.y, e.pos.z); if (!G.world.los(b0, A.a)) A.a = b0; A.sd = Math.round(R(0, 90)); MV.sound('inkFling', A.a.clone());
        // (a shelf come into its way since: it bursts there)
        const p = A.a.clone(), q = V(); A.k = 1; for (let i = 1; i <= 8; i++) { bow(A.a, A.c, i / 8 * 0.985, q); if (!G.world.los(p, q)) { A.k = (i - 1) / 8; A.stop = p.clone(); break; } p.copy(q); }
        const end = A.stop || A.c; MV.show('inkBlob', A.a.clone(), end.clone(), TH.T * Math.max(0.2, A.k), A.sd); if (A.stop) MV.wipe(A.marks, true);
      }
      const on = (t) => H.hit(e, t, 1.0, { src: 'aoe', from: A.c, slow: 2.5, shake: 0.3 });
      if (A.gone && !A.over) { const u = (A.s - A.t1) / TH.T; if (u > 0.5 && u < (A.stop ? A.k : 1)) { const p = bow(A.a, A.c, u, V()), y = p.y; E.downOn(e, tgt, A, p.setY(A.c.y), 0.7, y, { up: 1.5, arc: true, each: MV.each }, on); } }
      if (A.gone && !A.over && A.s - A.t1 >= TH.T * Math.max(0.2, A.k)) {
        A.over = true; if (A.stop) MV.sound('inkBurst', A.stop.clone()); else { MV.show('inkPool', A.c.clone(), PUD.r, A.sd); MV.sound('inkBurst', A.c.clone()); MV.each(tgt, (t) => { if (H.inRing(t, A.c, TH.r - 0.1, 1.5) && E.openAt(A.c, t) && MV.once(A, t)) on(t); }); }
      }
      if (A.over && A.s > 0.85) MV.end(e);
      return MV.STAND;
    },
    pose: strike('inkthrow'),
    fx(e, q) { if (q.ph || q.w < 0.35) return; if (Math.random() < q.dt * 22) inkDrops(H.at(e.model.pen, 0, 0, 0.18), null, 1, 0.2); },
  };
  // penlash: wound right round, and the pen drawn across before him, the ink off it with it
  const PL = { r: 2.5, half: 1.05, wind: 0.68 };
  MV.S.penUp = (pos) => mk(pos, 0.7, 0.6, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 500, 1.2, 1000, 0.5]], g: 0.45, a: 0.35, d: 0.2 }); });
  MV.S.penCut = (pos) => mk(pos, 0.5, 0.95, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 800, 1.1, 2600, 0.14]], g: 1, a: 0.05, d: 0.14 }); wet(k, k.t + 0.1, 0.6); });
  MV.V.penCut = (p, yaw) => { for (let i = 0; i < 9; i++) { const a = yaw + lerp(PL.half, -PL.half, i / 8) * 0.95, d = V(sin(a), 0, cos(a)); G.vfx.after(() => { inkDrops(V(p.x + d.x * 0.9, p.y + 0.95, p.z + d.z * 0.9), V(d.x * 5, 0.3, d.z * 5), 6, 0.9); const l = R(1.5, 2.4), y = H.floor(p.x + d.x * l, p.y, p.z + d.z * l); if (i % 2 === 0 && y != null && E.clearTo(p, d, l + 0.3, 0.5) > l + 0.2) FX().decal(V(p.x + d.x * l, y, p.z + d.z * l), UP, 'splat', R(0.3, 0.6), true, 0x07070c); }, i * 17, true); } };
  const penlash = {
    id: 'penlash', k: 'n', melee: true, lockYaw: true, w: 9,
    can: (e, t, toT, d) => (d < PL.r - 0.15 && lvl(toT, 1.4) ? PL.wind : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); H.fan(A, A.p, A.yaw, PL.r, PL.half, A.wind, WARN); MV.sound('penUp', e.centerPos()); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.show('penCut', A.p.clone(), A.yaw); MV.sound('penCut', e.centerPos()); }
      if (A.s > 0.03 && A.s < 0.2) { const hi = lerp(PL.half, -PL.half, c01((A.s - 0.02) / 0.15)); MV.each(tgt, (t) => { if (!H.inFan(t, A.p, A.yaw, PL.r - 0.15, PL.half + 0.12, 1.6)) return; const x = t.pos.x - A.p.x, z = t.pos.z - A.p.z, a = U.wrapAngle(Math.atan2(x, z) - A.yaw); if ((a >= hi - 0.25 || Math.hypot(x, z) < 0.7) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1.0, { src: 'melee', from: A.p, slow: 1.5, knock: 4, shake: 0.3 }); }); }
      if (A.s > 0.9) MV.end(e);
      return MV.STAND;
    },
    pose: strike('penlash'),
  };
  // inkline: the pen up in both hands, driven down on the floor: a stroke runs out along it as broad as a brush, points of ink standing up out
  // of it as it goes by. The stroke lies there wet for a while, and slows who treads in it
  const IL = { v: 15, hw: 0.5, L: 13, wind: 1.05, x0: 0.8, T: 4 }, LS = 80, NP = 34;
  MV.S.inkRise = (pos) => mk(pos, 1.1, 0.8, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 300, 1.6, 900, 1]], g: 0.5, a: 0.9, d: 0.12 }); k.tn({ t: k.t, type: 'sawtooth', lp: 500, f0: 62, f1: 98, g: 0.2, a: 0.9, d: 0.12 }); for (let i = 0; i < 5; i++) wet(k, k.t + 0.2 + 0.16 * i, 0.1); });
  MV.S.inkLine = (pos) => mk(pos, 1.2, 1, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 500]], g: 1, a: 0.001, d: 0.1 }); k.nz({ t: k.t, f: [['bandpass', 3000, 2]], g: 0.4, a: 0.001, d: 0.05 }); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 420, 1, 1200, 0.8]], g: 0.8, a: 0.08, d: 0.8 }); for (let i = 0; i < 10; i++) wet(k, k.t + i * 0.08, 0.28); });
  const thornGeo = () => gk('nl_thorn', () => { const g = new THREE.ConeGeometry(0.075, 1, 7, 5), p = g.attributes.position; g.translate(0, 0.5, 0); for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = Math.pow(1 - y, 0.5) + 0.3 * Math.exp(-y * 14); p.setX(i, p.getX(i) * k * 0.9 + 0.22 * y * y); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); return g; });
  const lineP = pool(4, () => { const g = new THREE.BufferGeometry(), n = (LS + 1) * 5, idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); for (let j = 0; j < LS; j++) for (let i = 0; i < 4; i++) { const a = j * 5 + i, b = a + 5; idx.push(a, b, a + 1, a + 1, b, b + 1); } g.setIndex(idx); const o = new THREE.Group(), m = new THREE.Mesh(g, inkMat()), t = new THREE.InstancedMesh(thornGeo(), inkMat(), NP); m.frustumCulled = t.frustumCulled = false; m.receiveShadow = true; t.castShadow = true; o.add(m, t); return { g: o, m, t }; });
  MV.V.inkLine = (p, f, L, sd) => {
    const s = lineP(), r = side(f), P = s.m.geometry.attributes.position, N = s.m.geometry.attributes.normal, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), o = V(), sc = V(), Y = [], HT = [0.002, 0.009, 0.01, 0.009, 0.002], XX = [-1, -0.72, 0, 0.72, 1], NX = [-0.3, -0.06, 0, 0.06, 0.3]; let fr0 = 0;
    for (let j = 0; j <= LS; j++) { const u = j / LS * L, y = H.floor(p.x + f.x * u, p.y, p.z + f.z * u); Y.push(y == null || Math.abs(y - p.y) > 1 ? (Y[j - 1] ?? p.y) : y); }
    for (let j = 0; j <= LS; j++) for (let i = 0; i < 5; i++) { const nx = NX[i], ny = Math.sqrt(1 - nx * nx); N.setXYZ(j * 5 + i, r.x * nx, ny, r.z * nx); } N.needsUpdate = true;
    // (broad where the pen came down, thinner as it runs dry, its sides ragged)
    const wd = (u, i) => IL.hw * (0.94 - 0.3 * Math.pow(u, 3)) * (0.5 + 0.44 * vn(u * 14 + sd, i > 2 ? 3 : 8, 1) + 0.36 * vn(u * 46 + sd, i > 2 ? 5 : 9, 2)) * Math.pow(c01((1.02 - u) * 14), 0.5) * Math.pow(c01(u * 24 + 0.35), 0.5);
    run(s, L / IL.v + IL.T + 0.6, (t) => {
      const fr = Math.min(1, IL.v * t / L), dry = 1 - 0.97 * seg(t, L / IL.v + IL.T, L / IL.v + IL.T + 0.55);
      for (let j = 0; j <= LS; j++) { const u = Math.min(j / LS, fr), y = Y[Math.min(LS, Math.round(u * LS))]; for (let i = 0; i < 5; i++) { const w = wd(u, i) * XX[i] * dry; P.setXYZ(j * 5 + i, p.x + f.x * u * L + r.x * w, y + 0.008 + HT[i] * dry, p.z + f.z * u * L + r.z * w); } } P.needsUpdate = true;
      for (let i = 0; i < NP; i++) { const u = (i + 0.5) / NP, a = t - u * L / IL.v, k = a < 0 ? 0 : a < 0.06 ? a / 0.06 : 1 - seg(a, 0.12, 0.42), h = (0.3 + 0.22 * hsh(i + sd)) * k, x = (hsh(i * 3 + sd) - 0.5) * 1.6 * IL.hw; o.set(p.x + f.x * u * L + r.x * x, Y[Math.min(LS, Math.round(u * LS))] - 0.01, p.z + f.z * u * L + r.z * x); eu.set(0.25 * (hsh(i + 5) - 0.5), Math.atan2(-f.z, f.x) + 0.8 * (hsh(i) - 0.5), 0); m4.compose(o, q.setFromEuler(eu), sc.set(k > 0 ? 0.8 + 0.5 * k : 1e-4, Math.max(1e-4, h), k > 0 ? 0.8 + 0.5 * k : 1e-4)); s.t.setMatrixAt(i, m4); } s.t.instanceMatrix.needsUpdate = true; s.t.visible = t < L / IL.v + 0.5;
      if (fr < 1 && fr > fr0) { fr0 = fr; o.set(p.x + f.x * fr * L, Y[Math.round(fr * LS)] + 0.2, p.z + f.z * fr * L); inkDrops(o, V(f.x * 2, 2, f.z * 2), 3, 1.3); }
      if (dry > 0.5) mired((v) => { const u = along(v, p, f); if (u < -0.1 || u > fr * L) return false; const dy = v.y - Y[Math.min(LS, Math.max(0, Math.round(u / L * LS)))]; return dy < 0.3 && dy > -0.4 && off(v, p, f) < IL.hw + 0.05; });
    });
  };
  const inkline = {
    id: 'inkline', k: 'b', lockYaw: true, away: (A) => !!A.gone,
    can(e, t, toT, d) { if (d < 2.5 || d > IL.L - 0.6 || !lvl(toT, 1.3)) return null; return H.run(H.onFloor(e.pos), dirTo(toT), d) > d - 0.8 ? IL.wind : null; },
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); A.L = H.run(A.p, A.f, IL.L); lane(A, A.p, A.f, A.L, IL.hw * 2, A.wind + 0.05); MV.sound('inkRise', e.centerPos()); },
    update(e, A, dt, tgt) {
      if (!A.gone || e.attackState === A) e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone && A.s > 0.07) { A.gone = true; A.t1 = A.s; const p = A.p.clone().addScaledVector(A.f, IL.x0); MV.show('inkLine', p, A.f.clone(), Math.max(0.6, A.L - IL.x0), Math.round(R(0, 90))); MV.sound('inkLine', p.clone().addScaledVector(A.f, Math.min(3, A.L / 2))); }
      if (A.gone && !A.over) {
        const s1 = Math.min(A.L + 0.2, IL.x0 + IL.v * (A.s - A.t1)), s0 = Math.max(0.3, (A.s1 || 0.4) - 1.0); A.s1 = s1;
        MV.each(tgt, (t) => { const u = along(t.pos, A.p, A.f), y = H.floor(t.pos.x, t.pos.y, t.pos.z), dy = t.pos.y - A.p.y; if (u > s0 && u <= s1 && off(t.pos, A.p, A.f) < IL.hw + 0.22 && dy < 1.3 && dy > -1.5 && !H.over(t, y == null ? A.p.y : y) && E.openAt(A.p, t) && MV.once(A, t)) H.hit(e, t, 1.3, { src: 'aoe', dir: A.f, knock: 1.5, slow: 2.5, shake: 0.4 }); });
        if (IL.x0 + IL.v * (A.s - A.t1) > A.L + 1.2) A.over = true;
      }
      if (A.s > 1.05) MV.end(e);
      return MV.STAND;
    },
    pose: strike('inkline'),
    fx(e, q) { if (q.ph || q.w < 0.3) return; if (Math.random() < q.dt * 30) inkDrops(H.at(e.model.pen, 0, 0, 0.18), null, 1, 0.3); },
  };
  MV.set('ff_scribe', [inkthrow, penlash, inkline]);

  // (what the blows show, one of each, for the warm-up before an area)
  MV.WARM.push(() => { const g = new THREE.Group(), l = new THREE.InstancedMesh(leafGeo(), gk('nl_paperm', () => paperMat(null)), 1), t = new THREE.InstancedMesh(thornGeo(), inkMat(), 1), I = new THREE.Matrix4(); l.setMatrixAt(0, I); t.setMatrixAt(0, I); g.add(new THREE.Mesh(blobGeo(), inkMat()), l, t); return g; });
  // the names of what they do, and the skills one of them may be given: put in once the tables are read (blame.js, foeskill.js)
  const names = () => { if (G.Blame && G.Blame.FOE) { G.Blame.FOE.ff_bookswarm = { ram: '本の突進', pages: 'ページの刃', rain: '降り注ぐ本' }; G.Blame.FOE.ff_scribe = { inkthrow: 'インク飛ばし', penlash: '羽根ペンの払い', inkline: '床を走る筆線', airink: 'インク投げ' }; } if (G.FoeSkill && G.FoeSkill.TABLE) { G.FoeSkill.TABLE.ff_bookswarm = ['gravity']; G.FoeSkill.TABLE.ff_scribe = ['grasp', 'sk_acid']; } };
  if (document.readyState === 'loading' && document.addEventListener) document.addEventListener('DOMContentLoaded', names); else names();
})();
