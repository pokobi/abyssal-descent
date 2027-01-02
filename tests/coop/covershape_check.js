'use strict';
// What is seen of the cover in the fights between players against what stops you (js/coop/cover.js), piece by piece: every field's make of
// every kind (18 fields, C M W P B L U), each thrown a few times. Lines are sent at it from all round - from a standing eye (1.62), a
// crouching one (1.02) and from above (a jump, a ledge, a flyer) - and each is asked what it meets first, a drawn face or a box.
//   how far off   where the line met the first of the two, the shortest way from there to the other: a box standing out of the stone, or
//                 stone standing out of its box. (Not the way along the line: on a face met at a glance a hair would count as a hand)
//   what counts   a line that meets one of the two only, the other more than 5 cm away: a shot that goes by what is seen, or is stopped by
//                 nothing. No more than 0.5 % of a piece's lines (OVER: the ones that may have more, and why). Lines that meet both, one more
//                 than 5 cm behind the other, are told beside it: a hole on the wrong side of a chamfer, no more
//   left out      what a shot rightly passes (TRIM below says what and why): it is not asked to have a box; a box behind it is still asked
//                 to have something drawn at its face
//   and           no more boxes than twice what it had before they were measured (WAS; six where it had three or fewer); none that stops a body
//                 more than 17 cm out of the room the piece was given (HALF); the same boxes on a page of low quality and wherever the piece
//                 lies (they are one number's doing on every page); what stands in the middle of a room (C, M) the same turned about; no slit
//                 between two boxes; and nobody who slides along a piece, his shoulder to it, is caught on what stands out less than a hand
// No browser; three.js is read from this machine (THREE_CJS, or any node_modules beside the projects).
//   node tests/coop/covershape_check.js [fields|all] [kinds] [rays] [throws]      WHY=8: the worst parts of each, with their lines in cover.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.env.ROOT || path.join(__dirname, '..', '..'), COVER = process.env.COVER || path.join(ROOT, 'js', 'coop', 'cover.js'), WHY = +(process.env.WHY || 0), RAW = !!process.env.RAW;
const EPS = 0.05, MOST = 0.5, PAST = 0.17, HAND = 0.12;
// (the boxes each piece had while they were set by eye: C M W P B L U)
const WAS = { grave: '22 7 6 8 6 3 6', hamlet: '26 7 9 9 6 5 2', dusk: '15 7 8 3 6 4 3', gate: '16 7 8 2 6 5 2', castle: '16 7 8 2 6 5 3', void: '16 7 8 2 6 5 3', catacombs: '19 7 6 5 6 4 4', halls: '18 9 6 3 7 6 3', flooded: '16 7 2 2 6 5 5',
  frozen: '11 3 10 3 6 1 1', foundry: '12 5 11 3 6 1 14', sanctum: '15 7 8 3 6 2 3', mine: '9 3 2 1 6 1 3', battlefield: '26 12 7 8 7 9 2', shaft: '9 3 17 1 6 5 1', pillars: '9 3 1 1 6 1 1', plant: '10 3 3 8 6 2 6', backroom: '9 3 2 1 6 1 10', jukai: '17 7 7 5 10 1 5', neon: '9 5 2 3 5 1 2', mall: '9 3 1 1 4 1 8', twister: '9 3 1 1 4 1 1' };
WAS.fightpit = '16 7 8 2 6 5 2';
// (more than MOST where boxes that all stand square, no more of them than that, cannot do better. What is left is nearly all 5 - 10 cm off, at an
// outline: a pier is so thin that its worn arrises weigh as much as its faces; the tops of a fallen wall, of basalt columns and of pointed logs
// each end at a height of their own; what stands in the middle has the same boxes to either side of it, its broken top not; crags, blocks of ice, a leaning stone, a cart and its load have no side that is square at all)
const OVER = { grave: 'P1', hamlet: 'C1.4 B1.9', dusk: 'P1.3', gate: 'C.9 B1 U1.2', castle: 'C1.1 W1 P1.2 B.9', void: 'C1.3', catacombs: 'C1 P1.3 B1.1 U.9', halls: 'C1.4 P1', flooded: 'P1.3 B1', frozen: 'C1.7 M1.3 P2.1 B1.3 L1.6 U2.3', foundry: 'M1.1 P.8 U.9',
  sanctum: 'C1.2 M.8 P1.1', mine: 'C1.4 M1.3 P1.2 B1.7 L1.1 U2.5', battlefield: 'C1.4 M2.8 W1.8 P3.3 B1.8 L.9 U1.3', shaft: 'C2.1 M2.7 W1.7 P1.5 B3 L1.1 U1.8', pillars: 'C1.2 M2.7 B1.4 L.9 U1.2', plant: 'P.9 B1.1 L1.5' };
WAS.library = '9 3 1 1 6 1 1';
const most = (f, k) => { const m = new RegExp(k + '([.\\d]+)').exec(OVER[f] || ''); return m ? +m[1] : MOST; }, boxes = (f, k) => { const n = WAS[f] ? +WAS[f].split(' ')['CMWPBLU'.indexOf(k)] : 9; return n < 4 ? 6 : n * 2; };

// ---------------------------------------------------------------- the game's files, on a page that draws nothing
function findThree() {
  const at = [process.env.THREE_CJS, path.join(ROOT, 'node_modules', 'three', 'build', 'three.cjs')], up = 'C:/dev';
  try { for (const d of fs.readdirSync(up)) at.push(path.join(up, d, 'node_modules', 'three', 'build', 'three.cjs')); } catch (e) { /* no such place */ }
  return at.find((f) => f && fs.existsSync(f));
}
const three = findThree();
if (!three) { console.log('FAIL three.js is not on this machine: say where with THREE_CJS=<...>/three/build/three.cjs'); process.exit(1); }
const nothing = () => { const f = function () {}; return new Proxy(f, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'prototype' ? {} : k === 'length' ? 0 : k in t && k !== 'name' ? t[k] : nothing()), set: (t, k, v) => { try { t[k] = v; } catch (e) { /* its own */ } return true; }, apply: () => nothing(), construct: () => nothing() }); };
function page(low) {
  const T = Object.assign({}, require(three));
  for (const k of ['WebGLRenderer', 'WebGLRenderTarget', 'TextureLoader', 'PMREMGenerator', 'WebGLCubeRenderTarget', 'CubeCamera', 'Audio', 'AudioListener']) T[k] = function () { return nothing(); };
  const store = { getItem: () => null, setItem() {}, removeItem() {} }, N = () => function () { return nothing(); };
  const doc = new Proxy(nothing(), { get: (t, k) => (k === 'getElementById' ? () => null : k === 'hidden' ? false : k === 'readyState' ? 'loading' : k === 'addEventListener' ? () => {} : t[k]) });
  const said = [], ctx = { THREE: T, document: doc, console: { log() {}, info() {}, warn() {}, error: (...a) => said.push(a.map((e) => (e && e.stack) || e).join(' ').slice(0, 300)) }, TextEncoder, TextDecoder, URLSearchParams, URL, Intl,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame() {}, performance: { now: () => 0 }, queueMicrotask() {}, atob: (s) => Buffer.from(s, 'base64').toString('binary'), btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    localStorage: store, sessionStorage: store, navigator: { userAgent: '', getGamepads: () => [] }, location: { search: '', href: '', hostname: 'localhost' }, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }), getComputedStyle: nothing, fetch: () => new Promise(() => {}), addEventListener() {}, removeEventListener() {},
    devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720, Image: function () {}, AudioContext: N(), ImageData: function (w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; }, OffscreenCanvas: N(), Worker: N(), Blob: function () {}, MutationObserver: N(), ResizeObserver: N(), history: nothing(), screen: nothing(), CSS: nothing(), HTMLElement: function () {}, Node: function () {}, Event: function () {}, FontFace: N(), Path2D: N() };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx; vm.createContext(ctx); vm.runInContext('{ let s = 1; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }', ctx);
  // (all of them up to cover.js: what it stands on is spread over a dozen, and they take a second)
  const L = [...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script src="(js\/[^"]+)"/g)].map((m) => m[1]);
  for (const f of L) { try { vm.runInContext(fs.readFileSync(f === 'js/coop/cover.js' ? COVER : path.join(ROOT, f), 'utf8'), ctx, { filename: f }); } catch (e) { said.push(f + ': ' + String(e.message).slice(0, 200)); } if (f === 'js/coop/cover.js') break; }
  const G = ctx.G; G.Tex.tex = G.Tex.tex || nothing(); G.Tex.spr = G.Tex.spr || nothing();
  try { G.Props.init(); } catch (e) { said.push('props: ' + e.message); }
  if (low) G.save = Object.assign(G.save || {}, { data: { settings: { quality: 'low' } } });
  return { G, THREE: T, said };
}

// ---------------------------------------------------------------- a piece made, its triangles by the part they are of, and its boxes
const { G, said } = page(), CV = G.Coop.Cover, HERE = { G, CV };
Error.stackTraceLimit = 40;
const SRC = fs.readFileSync(COVER, 'utf8').split('\n'), B0 = SRC.findIndex((l) => l.includes('function brush(')) + 1, B1 = SRC.findIndex((l, i) => i > B0 && /^ {4}return q;/.test(l)) + 1;
// (the lines of cover.js that asked for it, the nearest first, without the brush's own)
const where = () => { if (!WHY) return ''; const L = []; for (const m of new Error().stack.matchAll(/cover\.js:(\d+):/g)) { const n = +m[1]; if (n >= B0 && n <= B1) continue; if (/const put = /.test(SRC[n - 1])) break; if (L[L.length - 1] !== n) L.push(n); } return L.slice(0, 4).join('<'); };
function make(field, k, s, r, x, z, on) {
  const { G, CV } = on || HERE;
  const m = { biome: { outdoor: true } }, M = G.LevelGen.mason({ mats: m, deferred: [], footOut: [], _mason: null }), W0 = (M.w = {}), parts = [], cols = [], lines = [], push0 = cols.push;
  for (const nm of ['hexa', 'geo', 'quad', 'quads']) {
    const f = M[nm]; M[nm] = (mk, a, b, c, d, e) => {
      const i0 = M.g[mk] ? M.g[mk].i.length : 0; f(mk, a, b, c, d, e); let dim = [9, 9, 9];
      if (nm === 'hexa') dim = [1, 2, 4].map((q) => { let l = 0; for (let i = 0; i < 8; i++) if (!(i & q)) l = Math.max(l, Math.hypot(a[i][0] - a[i | q][0], a[i][1] - a[i | q][1], a[i][2] - a[i | q][2])); return l; });
      else if (nm === 'geo') { if (!a.boundingBox) a.computeBoundingBox(); const q = a.boundingBox, v = b.elements; dim = [[q.max.x - q.min.x, 0], [q.max.y - q.min.y, 4], [q.max.z - q.min.z, 8]].map(([l, i]) => l * Math.hypot(v[i], v[i + 1], v[i + 2])); }
      parts.push({ mk, loose: nm === 'geo', ring: nm === 'geo' && a.type === 'TorusGeometry' && a.parameters.tube > 0.088, i0, i1: M.g[mk].i.length, dim: dim.sort((p, q) => p - q), line: where() });
    };
  }
  const own = () => { for (const mk in M.g) { const g = M.g[mk], S = parts.filter((p) => p.mk === mk).sort((a, b) => a.i0 - b.i0); let at = 0; for (const s of [...S, { i0: g.i.length, i1: g.i.length }]) { for (; at < s.i0; at += 3) parts.push({ mk, i0: at, i1: at + 3, dim: [0, 1, 1], line: 'own' }); at = Math.max(at, s.i1); } } };
  cols.push = function (c) { lines.push(where()); return push0.call(cols, c); };
  let err = null; try { CV._piece(CV.MAKE[field], M, cols, { k, x, z, r, s, mid: k === 'C' || k === 'M' }, 0); } catch (e) { err = e; }
  own(); let n = 0; for (const p of parts) n += (p.i1 - p.i0) / 3;
  const P = new Float64Array(n * 9), of = new Int32Array(n), C = [1, 0, -1, 0][r], S = [0, 1, 0, -1][r]; let t = 0;
  // (told in the piece's own measures again: a along it, b across)
  parts.forEach((p, i) => {
    const g = M.g[p.mk]; p.y0 = 9; p.y1 = -9;
    for (let j = p.i0; j < p.i1; j++) { const v = g.i[j] * 3, wx = g.p[v] - x, y = g.p[v + 1], wz = g.p[v + 2] - z, e = t * 9 + ((j - p.i0) % 3) * 3; P[e] = wx * C + wz * S; P[e + 1] = y; P[e + 2] = -wx * S + wz * C; if (y < p.y0) p.y0 = y; if (y > p.y1) p.y1 = y; if ((j - p.i0) % 3 === 2) of[t++] = i; }
  });
  const box = cols.map((c, i) => { const X = [c[0] - x, c[3] - x], Z = [c[2] - z, c[5] - z], a = [X[0] * C + Z[0] * S, X[1] * C + Z[1] * S], b = [-X[0] * S + Z[0] * C, -X[1] * S + Z[1] * C]; return { lo: [Math.min(...a), c[1], Math.min(...b)], hi: [Math.max(...a), c[4], Math.max(...b)], surf: c[6], shot: !!c[7], line: lines[i] }; });
  return { P, of, n, parts, box, err };
}
// what a shot passes, and need not have a box:
//   thin   a bar, a chain, a cable, a branch, a tuft, a broken-off lath: the second of its three measures under 9 cm; a ring of such a bar
//          (a hand wheel, a cart's wheel between its spokes). A box for each would stop the shots that pass between them, and there would be dozens
//   cloth  what hangs or grows: rags, flags, moss
//   foot   what has come down round its foot, its top under 0.3 m (a loose round stone's 0.36): walked over (a step is 0.5), a box for it would jolt whoever runs by
const TRIM = (p) => (RAW ? '' : p.dim[p.ring ? 0 : 1] < 0.09 || p.mk === 'brSteel' ? 'thin' : /^(cloth|moss|leaf|grass)/.test(p.mk) ? 'cloth' : p.y1 < (p.line === 'own' ? 0.06 : p.loose ? 0.36 : 0.3) ? 'foot' : '');

// ---------------------------------------------------------------- triangles in a tree of boxes: the first met by a line, the nearest to a point
function tree(P, idx) {
  const n = idx.length, node = [], C = new Float64Array(P.length / 3); for (const t of idx) for (let q = 0; q < 3; q++) C[t * 3 + q] = (P[t * 9 + q] + P[t * 9 + 3 + q] + P[t * 9 + 6 + q]) / 3;
  const build = (a, b) => {
    const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (let i = a; i < b; i++) for (let j = 0; j < 9; j++) { const v = P[idx[i] * 9 + j], q = j % 3; if (v < lo[q]) lo[q] = v; if (v > hi[q]) hi[q] = v; }
    const at = node.length; node.push({ lo, hi, a, b, l: -1, r: -1 }); if (b - a <= 6) return at;
    let ax = 0; for (let q = 1; q < 3; q++) if (hi[q] - lo[q] > hi[ax] - lo[ax]) ax = q;
    const part = Array.from(idx.subarray(a, b)).sort((p, q) => C[p * 3 + ax] - C[q * 3 + ax]); idx.set(part, a);
    const m = (a + b) >> 1; node[at].l = build(a, m); node[at].r = build(m, b); return at;
  };
  if (n) build(0, n); return { P, idx, node };
}
const slab = (lo, hi, o, d, most) => { let a = 0, b = most; for (let q = 0; q < 3; q++) { if (Math.abs(d[q]) < 1e-12) { if (o[q] < lo[q] || o[q] > hi[q]) return -1; continue; } let u = (lo[q] - o[q]) / d[q], v = (hi[q] - o[q]) / d[q]; if (u > v) { const t = u; u = v; v = t; } if (u > a) a = u; if (v < b) b = v; if (a > b) return -1; } return a; };
const HIT = { t: 0, i: -1 };
function first(T, o, d, most) {
  const { P, idx, node } = T; let best = most, bi = -1; const st = node.length ? [0] : [];
  while (st.length) {
    const q = node[st.pop()]; if (slab(q.lo, q.hi, o, d, best) < 0) continue; if (q.l >= 0) { st.push(q.l, q.r); continue; }
    for (let i = q.a; i < q.b; i++) {
      const j = idx[i] * 9, e1x = P[j + 3] - P[j], e1y = P[j + 4] - P[j + 1], e1z = P[j + 5] - P[j + 2], e2x = P[j + 6] - P[j], e2y = P[j + 7] - P[j + 1], e2z = P[j + 8] - P[j + 2];
      const hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x, a = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(a) < 1e-12) continue;
      const iv = 1 / a, sx = o[0] - P[j], sy = o[1] - P[j + 1], sz = o[2] - P[j + 2], u = iv * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = iv * (d[0] * qx + d[1] * qy + d[2] * qz); if (v < 0 || u + v > 1) continue;
      const t = iv * (e2x * qx + e2y * qy + e2z * qz); if (t > 0 && t < best) { best = t; bi = idx[i]; }
    }
  }
  HIT.t = best; HIT.i = bi; return bi >= 0;
}
// (Ericson's: the nearest point of a triangle)
function far2(P, j, p) {
  const ax = P[j], ay = P[j + 1], az = P[j + 2], bx = P[j + 3] - ax, by = P[j + 4] - ay, bz = P[j + 5] - az, cx = P[j + 6] - ax, cy = P[j + 7] - ay, cz = P[j + 8] - az, px = p[0] - ax, py = p[1] - ay, pz = p[2] - az;
  const d1 = bx * px + by * py + bz * pz, d2 = cx * px + cy * py + cz * pz, L = (u, v) => { const x = px - bx * u - cx * v, y = py - by * u - cy * v, z = pz - bz * u - cz * v; return x * x + y * y + z * z; };
  if (d1 <= 0 && d2 <= 0) return L(0, 0); const bb = bx * bx + by * by + bz * bz, bc = bx * cx + by * cy + bz * cz, cc = cx * cx + cy * cy + cz * cz, d3 = d1 - bb, d4 = d2 - bc; if (d3 >= 0 && d4 <= d3) return L(1, 0);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return L(d1 / (d1 - d3), 0); const d5 = d1 - bc, d6 = d2 - cc; if (d6 >= 0 && d5 <= d6) return L(0, 1);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return L(0, d2 / (d2 - d6)); const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return L(1 - w, w); }
  const k = 1 / (va + vb + vc); return L(vb * k, vc * k);
}
function near(T, p, most) {
  const { P, idx, node } = T; let best = most * most; const st = node.length ? [0] : [];
  while (st.length) { const q = node[st.pop()]; let e = 0; for (let k = 0; k < 3; k++) { const v = p[k] < q.lo[k] ? q.lo[k] - p[k] : p[k] > q.hi[k] ? p[k] - q.hi[k] : 0; e += v * v; } if (e >= best) continue; if (q.l >= 0) { st.push(q.l, q.r); continue; } for (let i = q.a; i < q.b; i++) { const l = far2(P, idx[i] * 9, p); if (l < best) best = l; } }
  return Math.sqrt(best);
}
const nearBox = (B, p) => { let m = 9; for (const c of B) { let e = 0; for (let q = 0; q < 3; q++) { const v = p[q] < c.lo[q] ? c.lo[q] - p[q] : p[q] > c.hi[q] ? p[q] - c.hi[q] : 0; e += v * v; } if (e < m) m = e; } return Math.sqrt(m); };

// (which way it is off: over the top, past an end, out of a face)
const side = (c, p, B) => { let m = 9, s = ''; if (c) { for (let q = 0; q < 6; q++) { const e = Math.abs((q < 3 ? c.lo : c.hi)[q % 3] - p[q % 3]); if (e < m) { m = e; s = ' ' + ['end', 'under', 'face', 'end', 'top', 'face'][q]; } } return s; }
  for (const b of B) { const v = [0, 1, 2].map((q) => (p[q] < b.lo[q] ? b.lo[q] - p[q] : p[q] > b.hi[q] ? p[q] - b.hi[q] : 0)), l = Math.hypot(...v); if (l < m) { m = l; s = ' ' + ['end', 'top', 'face'][v.indexOf(Math.max(...v))]; } } return s; };

// ---------------------------------------------------------------- the lines
let sd = 9; const seed = (s) => { sd = 9; for (const c of s) sd = Math.imul(sd ^ c.charCodeAt(0), 16777619) | 1; }, rnd = () => { sd = Math.imul(sd ^ (sd >>> 15), 1 | sd); sd = (sd + Math.imul(sd ^ (sd >>> 7), 61 | sd)) ^ sd; return ((sd ^ (sd >>> 14)) >>> 0) / 4294967296; };
function weigh(m, k, N, R) {
  const H = CV.HALF[k], solid = [], all = []; let top = 0;
  for (let t = 0; t < m.n; t++) { const p = m.parts[m.of[t]]; all.push(t); if (!TRIM(p)) { solid.push(t); if (p.y1 > top) top = p.y1; } } for (const c of m.box) top = Math.max(top, c.hi[1]);
  const TS = tree(m.P, Int32Array.from(solid)), TA = tree(m.P, Int32Array.from(all)), o = [0, 0, 0], d = [0, 0, 0], p = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    const an = rnd() * Math.PI * 2, u = rnd(), tx = (rnd() * 2 - 1) * (H[0] + 0.05), tz = (rnd() * 2 - 1) * (H[1] + 0.05), ca = Math.cos(an), sa = Math.sin(an);
    // (from outside the room it takes, 0.4 m off it and farther)
    const out = Math.min(ca ? (Math.sign(ca) * (H[0] + 0.4) - tx) / ca : 99, sa ? (Math.sign(sa) * (H[1] + 0.4) - tz) / sa : 99), kind = u < 0.45 ? 'stand' : u < 0.7 ? 'crouch' : 'above', w = out + (kind === 'above' ? rnd() * 7 : rnd() * rnd() * 20);
    o[0] = tx + ca * w; o[2] = tz + sa * w; o[1] = kind === 'stand' ? 1.62 : kind === 'crouch' ? 1.02 : 2.4 + rnd() * 4.6;
    d[0] = tx - o[0]; d[1] = 0.02 + rnd() * (top + 0.06) - o[1]; d[2] = tz - o[2]; const l = Math.hypot(d[0], d[1], d[2]); d[0] /= l; d[1] /= l; d[2] /= l;
    const most = d[1] < -1e-6 ? -o[1] / d[1] : 60; let tc = 1e9, bi = -1; for (let q = 0; q < m.box.length; q++) { const t = slab(m.box[q].lo, m.box[q].hi, o, d, most); if (t >= 0 && t < tc) { tc = t; bi = q; } }
    const sv = first(TS, o, d, most), tv = sv ? HIT.t : 1e9, ti = HIT.i; if (!sv && bi < 0) continue;
    R.n++; let off = 0, box = false;
    if (tc <= tv) { box = true; if (tv - tc > EPS) { for (let q = 0; q < 3; q++) p[q] = o[q] + d[q] * tc; off = near(TA, p, 1.5); } } else if (tc - tv > EPS) { for (let q = 0; q < 3; q++) p[q] = o[q] + d[q] * tv; off = nearBox(m.box, p); }
    const one = !sv || bi < 0;
    if (off > EPS) { R.bad++; if (one) { R.one++; if (!sv) R.air++; else R.pass++; if (off > R.most1) R.most1 = off; } if (off > 0.1) R.bad10++; if (off > R.most) R.most = off; R[kind]++; R[box ? 'out' : 'in']++; if (WHY) { const key = (one ? 'ONE ' : 'both ') + (box ? 'box ' + m.box[bi].line + side(m.box[bi], p) : 'stone ' + m.parts[m.of[ti]].line + side(null, p, m.box)), e = R.by[key] || (R.by[key] = { n: 0, sum: 0, most: 0, ex: '' }); e.n++; e.sum += off; if (off > e.most) { e.most = off; e.ex = p.map((v) => v.toFixed(2)).join(',') + (box ? '' : ' ' + m.parts[m.of[ti]].mk + ' ' + m.parts[m.of[ti]].dim.map((v) => v.toFixed(2)).join('x')) + ' s' + R.s; } } }
  }
}

// ---------------------------------------------------------------- one who slides along it
// (a body is 0.7 m wide and steps over what is under half a metre. Along each of its four sides, both ways: where the side he leans on comes
// out towards him by less than a hand there is nothing to see that would have held him)
function slides(m) {
  const S = m.box.filter((c) => !c.shot && c.hi[1] > 0.5 && c.lo[1] < 1.8), out = [];
  for (const ax of [0, 2]) for (const f of [-1, 1]) {
    const o = 2 - ax, at = new Set(); for (const c of S) at.add(c.lo[ax] - 0.35 + 1e-3).add(c.hi[ax] + 0.35 + 1e-3); const X = [...at].sort((a, b) => a - b), F = X.map((p) => { let b = -9; for (const c of S) if (c.lo[ax] < p + 0.35 && c.hi[ax] > p - 0.35) b = Math.max(b, f > 0 ? c.hi[o] : -c.lo[o]); return b; });
    for (let i = 1; i < X.length; i++) { const e = Math.abs(F[i] - F[i - 1]); if (F[i] > -9 && F[i - 1] > -9 && e > 0.012 && e < HAND) out.push(`${ax ? 'b' : 'a'} ${X[i].toFixed(2)} by ${(e * 100).toFixed(1)} cm`); }
  }
  return out;
}

// ---------------------------------------------------------------- slits
// (level lines right across it, a centimetre apart: none may pass where those a hand above and below are stopped. The eye of one who crouches is
// at 1.02: a joint left open there and he is seen through a wall. And what is low hides who crouches behind the middle of it, not who stands)
function slits(m, k) {
  const out = [], hit = (y, a) => m.box.some((c) => c.lo[0] <= a && c.hi[0] >= a && c.lo[1] <= y && c.hi[1] >= y);
  for (const u of [-0.7, -0.4, 0, 0.4, 0.7]) { const a = u * CV.HALF[k][0]; let last = -1; for (let i = 5; i < 400; i++) if (hit(i / 100 + 0.0013, a)) { if (last > 0 && i - last > 1 && i - last < 9) out.push(`${((last + 1) / 100).toFixed(2)} to ${(i / 100).toFixed(2)} at ${a.toFixed(2)}`); last = i; } }
  if ((k === 'L' || k === 'U') && !hit(1.02, 0)) out.push('who crouches behind it is seen'); if ((k === 'L' || k === 'U') && hit(1.62, 0)) out.push('who stands behind it cannot shoot over');
  return out;
}

// ---------------------------------------------------------------- all of them
const A = process.argv.slice(2), FIELDS = !A[0] || A[0] === 'all' ? Object.keys(CV.MAKE) : A[0].split(','), KINDS = (A[1] || 'CMWPBLU').split(''), N = +(A[2] || 700), THROWS = +(A[3] || 4);
const fails = [], ROWS = [], t0 = Date.now();
const LOW = A[4] === 'one' ? null : (() => { const p = page(true); return { G: p.G, CV: p.G.Coop.Cover }; })();
for (const f of FIELDS) for (const k of KINDS) {
  seed(f + k); const R = { past: 0, held: 0, holds: [], f, k, n: 0, bad: 0, bad10: 0, one: 0, most: 0, most1: 0, air: 0, pass: 0, out: 0, in: 0, stand: 0, crouch: 0, above: 0, boxes: 0, by: {} };
  for (let i = 0; i < THROWS; i++) {
    R.s = i; const m = make(f, k, 4321 + i * 977 + k.charCodeAt(0), i & 3, 20.5 + i * 7, 31 + i * 3); if (m.err) { fails.push(f + ' ' + k + ' threw: ' + m.err.message); continue; }
    R.boxes = Math.max(R.boxes, m.box.length); weigh(m, k, N, R); const H = CV.HALF[k], e = slides(m); R.held += e.length; R.holds.push(...e);
    for (const c of m.box) if (!c.shot) R.past = Math.max(R.past, c.hi[0] - H[0], -c.lo[0] - H[0], c.hi[2] - H[1], -c.lo[2] - H[1]);
    for (const w of slits(m, k)) fails.push(`${f} ${k}: a slit, ${w}`);
    if ((k === 'C' || k === 'M') && !m.box.every((c) => m.box.some((e) => e.shot === c.shot && Math.abs(e.hi[1] - c.hi[1]) < 0.02 && [0, 2].every((x) => Math.abs(e.lo[x] + c.hi[x]) < 0.02 && Math.abs(e.hi[x] + c.lo[x]) < 0.02)))) fails.push(f + ' ' + k + ': not the same from either side');
    if (LOW && i < 2) { const l = make(f, k, 4321 + i * 977 + k.charCodeAt(0), i + 1 & 3, 40.5, 12, LOW), same = l.box.length === m.box.length && m.box.every((c, q) => { const e = l.box[q]; return c.surf === e.surf && c.shot === e.shot && [0, 1, 2].every((x) => Math.abs(c.lo[x] - e.lo[x]) < 1e-3 && Math.abs(c.hi[x] - e.hi[x]) < 1e-3); }); if (l.err || !same) fails.push(f + ' ' + k + ': other boxes on a page of low quality, or laid another way'); }
  }
  ROWS.push(R);
}
const pc = (a, n) => ((a / (n || 1)) * 100).toFixed(2);
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(ROWS.map((R) => ({ f: R.f, k: R.k, n: R.n, one: +pc(R.one, R.n), air: +pc(R.air, R.n), pass: +pc(R.pass, R.n), most1: +R.most1.toFixed(3), bad: +pc(R.bad, R.n), bad10: +pc(R.bad10, R.n), most: +R.most.toFixed(3), boxes: R.boxes, by: R.by }))));
if (WHY) for (const R of ROWS.slice().sort((a, b) => b.one / b.n - a.one / a.n)) {
  console.log(`${R.f.padEnd(12)} ${R.k}  one ${pc(R.one, R.n)} % (only a box ${pc(R.air, R.n)}, only stone ${pc(R.pass, R.n)}; most ${(R.most1 * 100).toFixed(0)} cm)  all >5cm ${pc(R.bad, R.n)} % >10cm ${pc(R.bad10, R.n)} % most ${(R.most * 100).toFixed(0)} cm (box out ${R.out}, stone out ${R.in}, of ${R.n})  boxes ${R.boxes}`);
  for (const [key, e] of Object.entries(R.by).sort((a, b) => (b[0][0] === 'O') - (a[0][0] === 'O') || b[1].n - a[1].n).filter((e, i, L) => i < WHY || (L.length > WHY && e[0][0] === 'b' && i < WHY * 2)).slice(0, WHY * 2)) console.log(`      ${pc(e.n, R.n).padStart(5)} %  ${key}  mean ${(e.sum / e.n * 100).toFixed(0)} most ${(e.most * 100).toFixed(0)} cm at ${e.ex}`);
}
const table = (t, g) => { console.log(t.padEnd(14) + KINDS.map((k) => k.padStart(7)).join('')); for (const f of FIELDS) console.log(f.padEnd(14) + KINDS.map((k) => String(g(ROWS.find((R) => R.f === f && R.k === k))).padStart(7)).join('')); };
table('one only %', (R) => pc(R.one, R.n)); table('all >5 cm %', (R) => pc(R.bad, R.n)); table('all >10 cm %', (R) => pc(R.bad10, R.n)); table('boxes', (R) => R.boxes);
table('held', (R) => R.held); table('past cm', (R) => (R.past * 100).toFixed(1));
for (const R of ROWS) {
  const at = R.f + ' ' + R.k + ': ', o = (R.one / (R.n || 1)) * 100;
  if (!R.n) fails.push(at + 'nothing met'); if (o > most(R.f, R.k)) fails.push(at + o.toFixed(2) + ' % of the lines meet only what is seen or only a box (' + most(R.f, R.k) + ' at the most; WHY=8 tells where)');
  if (R.boxes > boxes(R.f, R.k)) fails.push(at + R.boxes + ' boxes, ' + boxes(R.f, R.k) + ' at the most'); if (R.past > PAST) fails.push(at + 'a box ' + (R.past * 100).toFixed(0) + ' cm out of the room it was given');
  if (R.held > 10 * THROWS) fails.push(at + 'who slides along it is held ' + R.held + ' times in ' + THROWS + ' of them: ' + [...new Set(R.holds)].slice(0, 4).join('; '));
}
for (const f of fails) console.log('FAIL ' + f);
console.log((Date.now() - t0) / 1000 + ' s', said.length ? said.slice(0, 5) : '');
console.log(fails.length ? `${fails.length} FAILED` : `ok: ${ROWS.length} pieces, ${THROWS} of each`);
process.exitCode = fails.length ? 1 : 0;
