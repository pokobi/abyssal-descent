'use strict';
// What the chests are made of (props.js P.chest sets them down): the carving on their metalwork, the surfaces they wear, their shapes.
//  * RELIEF: scrolls, leaves, flowers, a lock's plate, drawn once by sums as a picture of heights (red) and of where the metal is (green).
//  * SHEETS: surfaces cut into bands, one sheet to a family of chests, baked on the GPU with the rest (gfx.js X.tex): a band runs along a
//    piece for as long as it is, or is laid on it once. The shapes pick their bands, so a chest of six materials is drawn with one or two.
//  * the shapes: mouldings, frames, boards, straps, each face told which band it wears; then the shade that gathers in the hollows, worked
//    out for every corner from what stands round it.
(function () {
  const L = G.ChestLook = { ms: {} }, PI = Math.PI, TAU = PI * 2;

  // ---------------- the carving ----------------
  // pictures of heights, one sheet of them, w x h (a pixel of the sheet they go to). Every stroke is laid over the rest where it stands
  // higher. Where each picture lies on it: x, y, width, height
  const RAT = L.RAT = { w: 512, h: 456, pan: [0, 0, 210, 230], esc: [214, 0, 96, 300], rose: [314, 0, 100, 100], scroll: [0, 304, 256, 88], tongue: [0, 396, 256, 60] };
  function relief() {
    const RW = RAT.w, RH = RAT.h, hh = new Float32Array(RW * RH), mm = new Float32Array(RW * RH), q0 = new Float32Array(RW * RH), r0 = new Float32Array(RW * RH), z0 = new Float32Array(RW * RH); let R = null, wrap = false, FINE = 1;   // (FINE: how thin the strokes are drawn)
    const put = (o, h, m) => { if (h > hh[o]) hh[o] = h; if (m > mm[o]) mm[o] = m; };
    const px = (x, y, h, m) => { if (x < 0 || y < 0 || x >= R[2] || y >= R[3]) return; put((R[1] + y) * RW + R[0] + x, h, m); };
    // the section of a stroke at q (0 its middle, 1 its edge): round; a leaf, its rib cut in; flat with a soft edge; a petal, hollowed
    const round = (q) => Math.sqrt(1 - q * q), SEC = [round, (q) => round(q) * (0.5 + 0.5 * Math.min(1, q * 3)), (q) => Math.min(1, (1 - q) * 3), (q) => (q > 0.6 ? round(Math.min(1, Math.abs(q - 0.78) / 0.22)) : 0.3 + 0.4 * q)];
    // a stroke along pts [x, y, half width, height]: every point of it takes its place across from the nearest stretch
    const stroke = (pts, sec) => {
      if (FINE !== 1) pts = pts.map((p) => [p[0], p[1], Math.max(0.5, p[2] * FINE), p[3]]);
      const f = SEC[sec || 0], W = R[2], H2 = R[3], O = R[1] * RW + R[0]; let X0 = 1e9, X1 = -1e9, Y0 = 1e9, Y1 = -1e9;
      for (const p of pts) { X0 = Math.min(X0, p[0] - p[2]); X1 = Math.max(X1, p[0] + p[2]); Y0 = Math.min(Y0, p[1] - p[2]); Y1 = Math.max(Y1, p[1] + p[2]); }
      X0 = Math.floor(X0 - 1); X1 = Math.ceil(X1 + 1); Y0 = Math.max(0, Math.floor(Y0 - 1)); Y1 = Math.min(H2 - 1, Math.ceil(Y1 + 1)); if (!wrap) { X0 = Math.max(0, X0); X1 = Math.min(W - 1, X1); }
      const at = (x, y) => O + y * RW + (wrap ? ((x % W) + W) % W : x);
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], w = Math.max(a[2], b[2]) + 1, dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-9, x0 = Math.max(X0, Math.floor(Math.min(a[0], b[0]) - w)), x1 = Math.min(X1, Math.ceil(Math.max(a[0], b[0]) + w)), y0 = Math.max(Y0, Math.floor(Math.min(a[1], b[1]) - w)), y1 = Math.min(Y1, Math.ceil(Math.max(a[1], b[1]) + w));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const qx = x + 0.5 - a[0], qy = y + 0.5 - a[1]; let t = (qx * dx + qy * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = qx - dx * t, ey = qy - dy * t, r = a[2] + (b[2] - a[2]) * t, d = Math.sqrt(ex * ex + ey * ey); if (d > r + 0.6) continue;
          const o = at(x, y), k = 2 - d / (r + 0.6); if (k > q0[o]) { q0[o] = k; r0[o] = r; z0[o] = a[3] + (b[3] - a[3]) * t; }
        }
      }
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const o = at(x, y), k = q0[o]; if (!k) continue; const r = r0[o], d = (2 - k) * (r + 0.6); put(o, d < r ? z0[o] * f(d / r) : 0, Math.min(1, r + 0.6 - d)); q0[o] = 0; }
    };
    // a leaf from (x, y) going the way a, len long, w half wide, bending by b on its way, h high; lob: small ones off its sides
    const leaf = (x, y, a, len, w, b, h, lob) => {
      const p = [], n = 6; let cx = x, cy = y; for (let i = 0; i <= n; i++) { const t = i / n, an = a + b * t * t; p.push([cx, cy, Math.max(0.45, w * Math.pow(Math.sin(PI * Math.min(1, t * 0.92 + 0.08)), 0.75)), h * (0.6 + 0.4 * Math.sin(PI * Math.min(1, t * 0.8 + 0.2)))]); if (lob && i && i < n - 1) for (const s of [-1, 1]) leaf(cx, cy, an + s * 0.75, len * 0.36 * (1 - t * 0.55), w * 0.62 * (1 - t * 0.4), -s * 0.7, h * 0.85); cx += Math.cos(an) * len / n; cy += Math.sin(an) * len / n; }
      stroke(p, 1);
    };
    const flower = (x, y, r, n, h, a0) => { for (let i = 0; i < n; i++) { const a = (a0 || 0.3) + i / n * TAU, c = Math.cos(a), s = Math.sin(a); stroke([[x + c * r * 0.25, y + s * r * 0.25, r * 0.16, h * 0.6], [x + c * r * 0.68, y + s * r * 0.68, r * 0.34, h]], 3); } stroke([[x, y, r * 0.3, h * 1.08], [x + 0.1, y, r * 0.3, h * 1.08]], 0); };
    // a stem from (x, y) going the way a, len long, that bends ever more tightly (from k0 to k1, a radian a pixel) and so winds itself up;
    // from w0 thin to w1. o: nl leaves up each side of it, ll long, lw wide, ls how far they stand off; end: a flower of that size at its
    // heart. Gives where it is at t (x, y, its way there)
    const stem = (x, y, a, len, k0, k1, w0, w1, h, o) => {
      o = o || {}; const n = Math.max(14, Math.round(len / 5)), pw = o.p || 3, P = []; let cx = x, cy = y, an = a; const ds = len / n;
      for (let i = 0; i <= n; i++) { const t = i / n; P.push([cx, cy, w0 + (w1 - w0) * t, h, an]); an += (k0 + (k1 - k0) * Math.pow(t + 0.5 / n, pw)) * ds; cx += Math.cos(an) * ds; cy += Math.sin(an) * ds; }
      const at = (t) => P[Math.min(n, Math.max(0, Math.round(t * n)))], out = Math.sign(k1) || 1;
      const nl = o.nl || 0, t0 = o.t0 === undefined ? 0.12 : o.t0, t1 = o.t1 || 0.8; for (let i = 0; i < nl; i++) { const t = t0 + (t1 - t0) * i / Math.max(1, nl - 1), q = at(t), k = 1 - 0.62 * t; leaf(q[0], q[1], q[4] - out * (o.ls || 0.5), o.ll * k, o.lw * k, out * 1.15, h * 0.92, o.lob && i < 3); if (o.both && i % 2 === 0 && t < 0.62) leaf(q[0], q[1], q[4] + out * 0.6, o.ll * k * 0.6, o.lw * k * 0.8, -out * 0.9, h * 0.8); }
      stroke(P, 0); const e = P[n]; if (o.end) flower(e[0], e[1], o.end, o.en || 5, h * 1.05, an); else stroke([[e[0], e[1], w1 * 2, h], [e[0] + 0.1, e[1], w1 * 2, h]], 0);
      return at;
    };
    const line = (pts, w, h, sec) => stroke(pts.map((p) => [p[0], p[1], w, h]), sec === undefined ? 2 : sec);
    const arcP = (cx, cy, r, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; };

    // ---- a running scroll: a wave of stem, in each of its bays a scroll with a flower at its heart ----
    FINE = 0.62; R = RAT.scroll; wrap = true;
    { const wy = (x) => 44 + 25 * Math.sin(x / 256 * TAU), wa = (x) => Math.atan(25 * TAU / 256 * Math.cos(x / 256 * TAU)), p = []; for (let i = 0; i <= 40; i++) { const x = i / 40 * 256; p.push([x, wy(x), 2.8, 0.72]); } stroke(p, 0);
      for (const s of [1, -1]) {
        const x0 = s > 0 ? 34 : 162; stem(x0, wy(x0), wa(x0) + s * 0.12, 214, -s * 0.0235, -s * 0.12, 2.8, 1.6, 0.82, { p: 2.6, nl: 9, ll: 25, lw: 4.6, ls: 0.62, end: 9, t0: 0.1, t1: 0.78, both: true });
        const x1 = s > 0 ? 112 : 240; stem(x1, wy(x1), wa(x1) + s * 0.5, 62, s * 0.004, s * 0.2, 2, 1.3, 0.7, { p: 2, nl: 4, ll: 15, lw: 3.2, ls: 0.6, end: 0 });
        leaf(x0 - 14, wy(x0 - 14), wa(x0 - 14) + s * 0.75, 27, 4.6, -s * 0.9, 0.72, true); leaf(x0 + 60, wy(x0 + 60), wa(x0 + 60) + s * 0.6, 20, 3.8, s * 0.8, 0.66);
      } }
    wrap = false; FINE = 1;

    // ---- half of a lock's plate (its middle line at the left): sheet cut to an outline, a raised edge, scrolls on it, a round left plain for
    // the key ----
    R = RAT.esc;
    { const K = [[0, 0], [10, 7], [16, 20], [12, 32], [22, 40], [38, 44], [50, 58], [48, 74], [58, 84], [74, 92], [82, 110], [76, 128], [62, 138], [64, 152], [80, 164], [88, 184], [80, 204], [64, 212], [56, 226], [60, 240], [50, 254], [34, 258], [22, 268], [24, 280], [12, 292], [0, 298]];
      const at = (y) => { for (let i = 0; i + 1 < K.length; i++) if (y >= K[i][1] && y <= K[i + 1][1]) { const p0 = K[Math.max(0, i - 1)], a = K[i], b = K[i + 1], p3 = K[Math.min(K.length - 1, i + 2)], t = (y - a[1]) / (b[1] - a[1] || 1); return 0.5 * (2 * a[0] + (b[0] - p0[0]) * t + (2 * p0[0] - 5 * a[0] + 4 * b[0] - p3[0]) * t * t + (3 * a[0] - p0[0] - 3 * b[0] + p3[0]) * t * t * t); } return 0; };
      for (let y = 0; y < 299; y++) { const w = at(y + 0.5); for (let x = 0; x < Math.min(R[2], w + 1); x++) px(x, y, 0.22 * Math.min(1, Math.max(0, w - x) / 2), Math.min(1, Math.max(0, w - x))); }
      const rim = []; for (let y = 2; y <= 297; y += 3) rim.push([Math.max(0, at(y) - 3), y, 2.4, 0.72]); stroke(rim, 0);
      line(arcP(0, 150, 38, -PI / 2, PI / 2, 20), 2.2, 0.75, 0); line(arcP(0, 150, 31, -PI / 2, PI / 2, 18), 1.1, 0.5, 0);
      stem(14, 104, -0.1, 118, 0.012, 0.16, 2.6, 1.5, 0.8, { p: 1.8, nl: 6, ll: 20, lw: 4.2, ls: 0.6, end: 7, t0: 0.08 }); stem(14, 196, 0.1, 124, -0.011, -0.155, 2.6, 1.5, 0.8, { p: 1.8, nl: 6, ll: 21, lw: 4.4, ls: 0.6, end: 7.5, t0: 0.08 });
      stem(10, 84, -0.7, 74, 0.01, 0.2, 2, 1.3, 0.72, { p: 2, nl: 4, ll: 14, lw: 3.2 }); stem(10, 216, 0.8, 78, -0.01, -0.2, 2, 1.3, 0.72, { p: 2, nl: 4, ll: 15, lw: 3.4 });
      leaf(3, 108, -PI / 2, 44, 8, 0, 0.88, true); leaf(3, 58, -PI / 2, 40, 6, 0, 0.78, true); leaf(3, 192, PI / 2, 50, 8.5, 0, 0.88, true); leaf(3, 238, PI / 2, 46, 6, 0, 0.78, true);
    }

    // ---- a round flower of eight petals, for a mount under a handle or a boss ----
    R = RAT.rose;
    { for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) { const d = 48 - Math.sqrt((x - 49.5) * (x - 49.5) + (y - 49.5) * (y - 49.5)); if (d > -0.5) px(x, y, 0.16, Math.min(1, d + 0.5)); }
      line(arcP(50, 50, 44.5, 0, TAU, 40), 2.8, 0.72, 0); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + PI / 8; leaf(50 + Math.cos(a) * 14, 50 + Math.sin(a) * 14, a, 25, 5, 0, 0.6); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; leaf(50 + Math.cos(a) * 9, 50 + Math.sin(a) * 9, a, 31, 8, 0, 0.92); } flower(50, 50, 12, 6, 1); }

    // ---- a row of tongues of leaf, for a cove (repeats four times across) ----
    R = RAT.tongue; wrap = true;
    for (let i = 0; i < 4; i++) { const x = 32 + i * 64; leaf(x, 4, PI / 2, 52, 11, 0, 0.95, true); leaf(x + 32, 6, PI / 2, 42, 5.5, 0, 0.62); line([[x + 32, 51], [x + 32.1, 51]], 3.6, 0.72, 0); }
    wrap = false;

    // ---- a quarter of a field: thin lines laid into the steel ----
    R = RAT.pan; FINE = 0.62;
    { const W = R[2], H2 = R[3]; line([[0, H2 - 6], [W - 6, H2 - 6], [W - 6, 0]], 1.5, 0.5); line([[0, H2 - 12], [W - 12, H2 - 12], [W - 12, 0]], 0.7, 0.45); flower(0, 0, 20, 8, 0.6, PI / 8); line(arcP(0, 0, 25, 0, PI / 2, 12), 1, 0.5);
      const A = stem(24, 10, 0.3, 330, 0.0022, 0.12, 1.7, 1, 0.55, { p: 2.5, nl: 10, ll: 26, lw: 3.4, ls: 0.55, end: 8, both: true, t0: 0.08 }), B = stem(9, 26, 1.28, 340, -0.0018, -0.12, 1.7, 1, 0.55, { p: 2.5, nl: 10, ll: 26, lw: 3.4, ls: 0.55, end: 8, both: true, t0: 0.08 }); let q = A(0.36); stem(q[0], q[1], q[4] - 0.4, 190, -0.004, -0.15, 1.5, 0.9, 0.55, { p: 2.3, nl: 7, ll: 20, lw: 2.9, end: 6, both: true }); q = B(0.34); stem(q[0], q[1], q[4] + 0.4, 180, 0.004, 0.15, 1.5, 0.9, 0.55, { p: 2.3, nl: 7, ll: 20, lw: 2.9, end: 6, both: true });
      q = A(0.18); stem(q[0], q[1], q[4] + 0.75, 150, 0.003, -0.15, 1.4, 0.9, 0.55, { p: 2, nl: 6, ll: 18, lw: 2.8, end: 5 }); stem(196, 214, PI * 1.2, 130, 0.006, 0.17, 1.4, 0.9, 0.55, { p: 2, nl: 6, ll: 18, lw: 2.8, end: 5 }); stem(192, 20, PI * 0.6, 80, 0.004, 0.2, 1.3, 0.9, 0.5, { p: 2, nl: 4, ll: 14, lw: 2.4 }); stem(26, 118, 0.5, 150, -0.006, -0.16, 1.4, 0.9, 0.55, { p: 2, nl: 6, ll: 18, lw: 2.8, end: 5, both: true }); stem(120, 24, 0.7, 140, 0.004, 0.16, 1.4, 0.9, 0.55, { p: 2, nl: 6, ll: 18, lw: 2.8, end: 5, both: true }); stem(130, 192, -0.7, 130, 0.004, 0.17, 1.4, 0.9, 0.55, { p: 2, nl: 6, ll: 18, lw: 2.8, end: 5, both: true }); stem(24, 206, -0.2, 80, -0.006, -0.2, 1.3, 0.9, 0.5, { p: 2, nl: 4, ll: 14, lw: 2.4 }); }


    const b = new Uint8Array(RW * RH * 4); for (let i = 0; i < RW * RH; i++) { b[i * 4] = Math.min(255, hh[i] * 230); b[i * 4 + 1] = Math.min(255, mm[i] * 255); b[i * 4 + 3] = 255; }
    return b;
  }
  L.relief = relief;

  // ---------------- the sheets ----------------
  // Bands from the foot of a sheet up, [name, how many of its 1024 pixels high]; um: how many metres one repeat along it is (the bands are
  // drawn to the same scale up and across: um / 1024 to a pixel). Between two bands a gap, coloured as its nearest band
  const bands = (list, um) => { const B = { um, px: 1024 }; let y = 2; for (const [n, h, g] of list) { y += g || 0; B[n] = { y0: y, y1: y + h, v0: y / 1024, v1: (y + h) / 1024, w: h / 1024 * um, um }; y += h + 4; } if (y > 1026) throw new Error('chest sheet too full: ' + y); return B; };
  const fl = (v) => (Math.round(v * 1e4) / 1e4).toFixed(4), V4 = (a) => 'vec4(' + a.map(fl).join(', ') + ')';
  const SH = L.SHEETS = {};
  // the pictures, looked up; the metal's colours from its hollows to where it is rubbed
  const RAMP = 'vec3 ramp(vec3 a, vec3 b, vec3 c, float e){ return mix(mix(a, b, smoothstep(.06, .55, e)), c, smoothstep(.62, .97, e)); }\n';
  const HEAD = `uniform sampler2D tR;
vec3 car(vec2 p, vec4 r){ return texture2D(tR, (r.xy + clamp(p, vec2(.5), r.zw - vec2(.5))) / vec2(${fl(RAT.w)}, ${fl(RAT.h)})).xyz; }
` + RAMP;
  const top = (b) => fl(b.y1 + 2), low = (b) => fl(b.y0 - 2), tt = (b) => `clamp((y - ${fl(b.y0)}) / ${fl(b.y1 - b.y0)}, 0., 1.)`, inn = (b) => `(y > ${low(b)} && y < ${top(b)})`;
  // the pictures laid on once, side by side in the band 'row' (from x, so high up in it): where each is, and the lines that look one up
  const laid = (sh, at) => { const r = SH[sh].row; for (const k in at) { const q = at[k].length > 2 ? [0, 0, at[k][2], at[k][3]] : RAT[k]; SH[sh][k] = { u0: at[k][0] / 1024, u1: (at[k][0] + q[2]) / 1024, v0: (r.y0 + at[k][1]) / 1024, v1: (r.y0 + at[k][1] + q[3]) / 1024 }; } };
  const NS = 'float n1 = fbm3(uv, 6., 1.), n2 = fbm3(uv, 36., 2.), n3 = vnoise(uv * 256., 256., 3.), n4 = vnoise(uv * 512., 512., 4.);';

  const EX = G.GFX.EXSRC;
  // the ornate one's: polished wood, metal, velvet, a millimetre to a pixel - the metal drawn twice as fine (a band given with 2):
  // mahogany and old brass
  SH.orn = bands([['w1', 168], ['w2', 168], ['w3', 148], ['wE', 12], ['strap', 96], ['plate', 164], ['edge', 12], ['cord', 24], ['cloth', 168]], 1.024);
  const V3 = (a) => 'vec3(' + a.map(fl).join(', ') + ')';
  const ORN = (B, K) => RAMP + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 p = uv * 1024.; float y = p.y; ${NS} float n5 = fbm3(uv, 14., 21.);
  float sc = smoothstep(.93, .985, vnA(vec2(p.x * .05 + p.y * .5, p.y * .03 - p.x * .02), vec2(9999.), 11.)) + smoothstep(.95, .99, vnA(vec2(p.x * .27 - p.y * .42, p.y * .035 + p.x * .026), vec2(9999.), 12.)); sc = min(1., sc);
  if (y < ${top(B.wE)}) {
    // the wood: the rings of its growth faint, the grain lying now this way now that in long ribbons, a ripple across it in places; pores
    // filled and rubbed down, the polish deep where nothing touched it, dull and brown by the joints and where hands have been
    float o1 = step(y, ${top(B.w1)}), o2 = step(y, ${top(B.w2)}) * (1. - o1), ed = step(${low(B.wE)}, y), hb = o1 + o2 > .5 ? 168. : 148., q = y - (o1 > .5 ? ${fl(B.w1.y0)} : o2 > .5 ? ${fl(B.w2.y0)} : ${fl(B.w3.y0)}), v = clamp(q / hb, 0., 1.), sd = 3. + o1 * 5. + o2 * 11.;
    float dy = v - (o1 > .5 ? .52 : o2 > .5 ? 1.35 : -.4) + (n1 - .5) * .16, f = sqrt(dy * dy * 46. + .14) * 3.3 + cos((uv.x + sd * .137) * 6.2831853) * (o1 > .5 ? 2. : .8) + (fbm3(uv, 3., sd) - .5) * 1.7 + (n5 - .5) * .35, r = fract(f), sp = smoothstep(0., .3, r) * smoothstep(1., .5, r);
    float rb = vnA(vec2(uv.x * 3. + (n5 - .5) * .4, q * .1 + (n1 - .5) * 1.6), vec2(3., 9999.), 31. + sd), fb = vnA(vec2(uv.x * 74. + (n5 - .5) * 3. + rb * 2., q * .02), vec2(74., 9999.), 41. + sd), fi = vnA(vec2(uv.x * 24., y * .7), vec2(24., 9999.), 5. + sd), po = smoothstep(.7, .88, vnA(vec2(uv.x * 84., y), vec2(84., 9999.), 7.));
    float fg = clamp(.5 + (rb - .5) * .62 + (fb - .5) * .55 * smoothstep(.38, .62, n1) - sp * .3 + (fi - .5) * .42 + (n5 - .5) * .3, 0., 1.);
    vec3 a = mix(${V3(K.W[0])}, ${V3(K.W[1])}, smoothstep(.04, .6, fg)); a = mix(a, ${V3(K.W[2])}, smoothstep(.52, 1., fg) * .8); a *= 1. - po * .4;
    float e = min(q, hb - q), jt = smoothstep(15., 0., e + (n2 - .5) * 14.), gr = smoothstep(.45, .74, n1 + (n5 - .5) * .4); vec3 dt = voro(uv, 22., 14.); float dn = smoothstep(.13, .02, dt.x) * step(.88, dt.z);
    a *= (1. - jt * .5) * (1. - gr * .32) * (1. - dn * .3); a = mix(a, ${V3(K.W[3])}, sc * .26);
    rough = ${fl(K.wr)} + gr * .14 + (n2 - .5) * .12 + jt * .22 + sc * .12 + po * .12 - rb * .06; metal = ${fl(K.wm)};
    h = .5 - po * .006 + (fi - .5) * .006 + (n1 - .5) * .1 - dn * .04 - sc * .01 - smoothstep(3.5, 0., e) * .15 * (1. - ed);
    if (ed > .5) { float w = smoothstep(.4, .66, n5 + (n2 - .5) * .45); a = mix(${V3(K.W[1])} * .7, ${V3(K.W[3])}, w * w * .4) * (.62 + fi * .24); rough = .78; metal = .08; h = .5 + (n2 - .5) * .12; }
    col = S(a); return;
  }
  if (y > ${low(B.cloth)}) {
    // velvet, plain: its pile pressed this way and that, worn thin in places
    float cr = fbm3(uv, 8., 31.), ps = vnA(vec2(uv.x * 11. + n1 * 4., y * .035 + n5 * 1.5), vec2(11., 9999.), 33.), wn = smoothstep(.6, .8, n5 * .7 + n2 * .3); vec3 a = mix(${V3(K.C[0])}, ${V3(K.C[1])}, clamp(.42 + (cr - .5) * .9 + (ps - .5) * .7, 0., 1.)); a = mix(a, ${V3(K.C[2])}, wn * .22) * (.86 + n4 * .28);
    col = S(a); rough = 1. - wn * .1; metal = .82; h = .45 + (n4 - .5) * .07 + (cr - .5) * .2; return;
  }
  // the metal: flattened with a smooth hammer and polished once, dark now in every hollow, bright where it is rubbed. A strap is raised along
  // its middle, a line cut either side; a cord of twisted wire
  vec3 hm = voro(uv + (n2 - .5) * .006, 34., 3.); float pn = smoothstep(.0, .8, hm.x), hi = .5, s = 0., t = 0., pt = smoothstep(.46, .72, n5 * .6 + n1 * .4), ed = 0.;
  if (y < ${top(B.strap)}) { t = ${tt(B.strap)}; float e = min(t, 1. - t) * 96., li = min(1., smoothstep(1.7, .6, abs(e - 9.)) + .8 * smoothstep(1.4, .5, abs(e - 13.5))), rz = smoothstep(18., 27., e), sh = smoothstep(13., 18., e) * smoothstep(26., 19., e); ed = smoothstep(5., 1., e); s = rz * .2 - li * .13 - ed * .1 + pn * .03; hi = .5 + rz * .1 + smoothstep(23., 26., e) * smoothstep(32., 28., e) * .24 - sh * .34 - li * .55 + ed * .2; }
  else if (y < ${top(B.plate)}) { s = pn * .06; hi = .52 + (pn - .5) * .12; }
  else if (y < ${top(B.edge)}) { hi = .82; ed = 1.; }
  else { t = ${tt(B.cord)}; float w = abs(sin((uv.x * 116. + t * 1.1) * 3.1415927)); hi = sin(t * 3.1415927) * (.2 + .8 * sqrt(w)); s = hi * .3; }
  float ec = clamp(hi + (n2 - .5) * .42 + (n1 - .5) * .34 - pt * .2, 0., 1.); vec3 a = ramp(${V3(K.M[0])}, ${V3(K.M[1])}, ${V3(K.M[2])}, ec); a *= 1. + (n3 - .5) * .1 + sc * .22;
  float vg = smoothstep(.45, .1, ec) * smoothstep(.45, .7, n5) * ${fl(K.vg)}; a = mix(a, vec3(.13, .165, .125), vg); vec3 pv = voro(uv, 150., 33.); float pi = smoothstep(.24, .08, pv.x) * step(.9, pv.z) * pt; a *= 1. - pi * .35;
  col = S(a); rough = mix(.66, ${fl(K.mr)}, smoothstep(.15, .85, ec)) + (n2 - .5) * .16 + (n3 - .5) * .05 + vg * .25 - sc * .04; metal = 1. - vg * .6;
  h = .5 + s + (n2 - .5) * .03 + (n3 - .5) * .01 - sc * .012 - pi * .03;
}`;
  EX.chOrn = [1024, 0.65, ORN(SH.orn, { W: [[.13, .056, .036], [.225, .1, .058], [.325, .165, .096], [.42, .265, .17]], wr: .68, wm: .08, M: [[.095, .074, .044], [.335, .27, .165], [.64, .55, .37]], mr: .3, vg: .7, C: [[.05, .145, .102], [.078, .205, .146], [.14, .26, .19]] })];

  // ---------------- the stones ----------------
  // An old cut: a smooth dome, dark, with the light that goes in at its top gathered low down behind it, and clouds hung inside that slide
  // against its face as you move. What it shows is as much as falls on it, never quite nothing. (uv: where on the stone, -1..1 from its middle; color: the way it
  // faces - the longer, the more of the light a stone lets out again: a small one, too small for its depths to be seen, is all its colour.
  // deep, mid, hot: its colours from the dark to where the light comes through)
  const STONE = { gem: [0x010503, 0x0b6640, 0x7fe0a0], gemG: [0x01030a, 0x163c9c, 0x7ab0ff] };
  const stone = (c) => {
    const m = new THREE.MeshStandardMaterial({ color: c[0], roughness: 0.07, metalness: 0 }); m.envMapIntensity = 1.5; m.defines = Object.assign(m.defines || {}, { USE_UV: '' });
    const u = { gMid: { value: new THREE.Color(c[1]) }, gHot: { value: new THREE.Color(c[2]) } };
    m.onBeforeCompile = (q) => {
      Object.assign(q.uniforms, u);
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 color; varying vec3 vGA, vGB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGA = normalMatrix * color; vGB = normalMatrix * vec3(0., 1., 0.);');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 gMid, gHot; varying vec3 vGA, vGB;\nfloat gH(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5453); }\nfloat gN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gH(i), gH(i + vec2(1., 0.)), f.x), mix(gH(i + vec2(0., 1.)), gH(i + vec2(1., 1.)), f.x), f.y); }')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ float gK = length(vGA), gS = 1. - (gK - 1.) * .65; reflectedLight.directSpecular *= gS; reflectedLight.indirectSpecular *= gS; vec3 gA = vGA / gK, gB = normalize(vGB - gA * dot(vGB, gA)), gT = cross(gB, gA), gR = refract(-normalize(vViewPosition), normal, .58); vec2 q = vUv * 2. - 1., d = vec2(dot(gR, gT), dot(gR, gB)) / max(.25, -dot(gR, gA)), b = q + d * .95;
float l = length(b), lo = smoothstep(.2, 1.3, dot(b, vec2(.3, -.95))) * (1. - smoothstep(1.2, 2., l)), cl = gN((q + d * .5) * 2.4 + 7.) * .62 + gN((q + d * .8) * 5.5 + 3.) * .38, vl = 1. - smoothstep(0., .14, abs(cl - .55)), rim = smoothstep(.6, 1., length(q));
float g = lo * (.35 + cl * .9) + vl * (.012 + lo * .3);
totalEmissiveRadiance = emissive * (gMid * (.06 + (gK - 1.) * .45 + g * 2.2 * gK) + gHot * pow(clamp(g, 0., 1.), 2.6) * .9) * (1. - rim * .75 / gK) * (.3 + .7 * (1. - exp(-.5 * dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(1.)) / max(1e-5, dot(material.diffuseColor, vec3(1.)))))); }`);
    };
    m.customProgramCacheKey = () => 'chestStone';
    // (every chest put down wears copies of its materials, inventory.js makeLook, and a plain copy leaves all this behind)
    m.clone = function () { const q = new THREE.MeshStandardMaterial().copy(this); q.defines = Object.assign({}, this.defines); q.onBeforeCompile = this.onBeforeCompile; q.customProgramCacheKey = this.customProgramCacheKey; q.clone = this.clone; return q; };
    m.emissive.setRGB(1, 1, 1); return m;
  };

  // the guardian's: steel burnt black, gold hammered into it in thin lines; a cable of gold; stone for its step, wax, paper
  // (the cloth is laid strip by strip: its pattern goes on for a way on either side of its band, or the pale bands next to it show from afar
  // as a line at every seam)
  SH.hoar = bands([['field', 176], ['steel', 110], ['steelE', 12], ['cable', 26], ['goldE', 8], ['scroll', 44], ['tongue', 30], ['stone', 150], ['stoneE', 10], ['cloth', 72, 7], ['paper', 36, 7], ['wax', 20], ['row', 260, 2]], 1.024);
  laid('hoar', { pan: [0, 0], esc: [214, 0, 96, 260], rose: [314, 0] });
  const HOAR = (B, R) => HEAD + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 p = uv * 1024.; float y = p.y, t = 0., use = 0., s = 0., hi = .5, gd = 0., br = 0.; vec2 lp = vec2(0.); vec4 rc = vec4(0., 0., 1., 1.); ${NS} metal = 1.;
  if (y > ${low(B.row)}) { lp = vec2(p.x > 1000. ? 0. : p.x, y - ${fl(B.row.y0)}); use = 1.; if (lp.x < 212.) rc = ${V4(R.pan)}; else if (lp.x < 312.) { rc = ${V4(R.esc)}; lp.x -= 214.; lp.y *= ${fl(R.esc[3] / 260)}; use = 2.; } else { rc = ${V4(R.rose)}; lp.x -= 314.; use = 2.; } }
  else if (y < ${top(B.field)}) { use = 1.; rc = ${V4(R.scroll)}; float q = y - ${fl(B.field.y0)}, r = step(88., q); lp = vec2(mod(p.x + r * 64., 256.), q - r * 88.); }
  else if ${inn(B.scroll)} { use = 1.; rc = ${V4(R.scroll)}; lp = vec2(mod(p.x * 2., 256.), (y - ${fl(B.scroll.y0)}) * 2.); }
  else if ${inn(B.tongue)} { use = 2.; rc = ${V4(R.tongue)}; lp = vec2(mod(p.x * 2., 256.), (y - ${fl(B.tongue.y0)}) * 2.); }
  vec3 c = car(lp, rc) * step(.5, use); float in1 = smoothstep(.35, .65, c.y);
  if (use > 1.5) { gd = in1; hi = .1 + c.x * 1.1; s = c.x * .28 * in1; } else if (use > .5) { gd = in1; hi = .3 + (c.x - .5) * .6; s = in1 * .03; }
  else if ${inn(B.cable)} { t = ${tt(B.cable)}; float w = abs(sin((uv.x * 60. + t * 1.1) * 3.1415927)), e = min(t, 1. - t) * 26.; gd = smoothstep(2.5, 3.5, e) * smoothstep(.12, .3, w); hi = sin(t * 3.1415927) * (.25 + .75 * sqrt(w)); s = hi * .2 * step(3., e); }
  else if ${inn(B.goldE)} { gd = 1.; hi = .66 + (n1 - .5) * .6; }
  else if ${inn(B.steelE)} br = .25 + smoothstep(.42, .62, n1 + (n2 - .5) * .3) * .55;
  else if (y > ${low(B.stone)} && y < ${top(B.stoneE)}) {
    float wr = step(${fl(B.stoneE.y0 - 2)}, y); vec3 dv = voro(uv, 60., 15.); float pk = smoothstep(.3, .08, dv.x) * step(.6, dv.z), st = smoothstep(.45, .75, fbm3(uv, 9., 27.)), ti = vnA(vec2(p.x * .06 + p.y * .04, p.y * .4 - p.x * .3), vec2(9999.), 13.); vec3 a = mix(vec3(.23, .225, .22), vec3(.34, .33, .315), n1 * .6 + n3 * .4); a *= .82 + ti * .36; a = mix(a, vec3(.15, .14, .12), st * .5); a = mix(a, vec3(.46, .45, .43), wr * smoothstep(.4, .65, n1 + (n2 - .5) * .3) * .7); a *= 1. - pk * .4;
    col = S(a); rough = .86 + (n2 - .5) * .14; metal = 0.; h = .45 + (ti - .5) * .12 - pk * .14 + (n2 - .5) * .1; return; }
  else if (y > ${fl(B.cloth.y0 - 9)} && y < ${fl(B.cloth.y1 + 9)}) { t = fract((y - ${fl(B.cloth.y0)}) / ${fl(B.cloth.y1 - B.cloth.y0)}); vec2 q = vec2(fract(uv.x * 14.) - .5, t - .5); float w = .25 + .2 * cos(q.y * 6.2831853), a1 = atan(q.y, q.x), f = max(smoothstep(.04, .0, abs(abs(q.x) - w) - .022), smoothstep(.02, -.01, length(q) - (.13 + .05 * cos(a1 * 6.)))), wp = vnA(p * vec2(.5, .05), vec2(512., 9999.), 8.), wf = vnA(p * vec2(.05, .5), vec2(51., 9999.), 9.);
    col = S(mix(vec3(.17, .028, .036), vec3(.26, .078, .056), f) * (.75 + (wp + wf) * .28) * (.75 + n1 * .5)); rough = 1. - f * .15; metal = .82; h = .4 + f * .05 + (wp - .5) * .04; return; }
  else if ${inn(B.paper)} { t = ${tt(B.paper)}; float wl = smoothstep(.28, .12, abs(fract(t * 6.) - .5)) * step(.42, vnA(vec2(uv.x * 170., floor(t * 6.)), vec2(170., 9999.), 6.)) * step(.1, t) * step(t, .9), fb = vnA(vec2(uv.x * 50., y * .6), vec2(50., 9999.), 7.); vec3 a = mix(vec3(.26, .21, .145), vec3(.36, .3, .21), fb * .5 + n1 * .5); a *= .75 + n2 * .4; a = mix(a, vec3(.16, .11, .08), wl * .6); col = S(a); rough = .95; metal = 0.; h = .4 + (fb - .5) * .05; return; }
  else if ${inn(B.wax)} { col = S(mix(vec3(.12, .016, .016), vec3(.2, .036, .03), n2)); rough = .38 + n2 * .3; metal = 0.; h = .4 + (n2 - .5) * .25; return; }
  // the steel: the skin of the fire on it, blue to brown black, under the marks of the hammer; bright only at a rubbed edge
  vec3 hm = voro(uv + (n2 - .5) * .006, 30., 3.); float pn = smoothstep(.0, .75, hm.x), rg = smoothstep(.14, .0, hm.y - hm.x), pl = step(use, .5), sc = smoothstep(.87, .96, vnA(vec2(p.x * .035 + p.y * .42, p.y * .02 - p.x * .014), vec2(9999.), 11.)) * .5, n5 = fbm3(uv, 15., 21.);
  vec3 a = mix(vec3(.066, .076, .106), vec3(.105, .106, .118), smoothstep(.35, .7, n1)); a *= .9 + pn * .2; br = max(br, rg * smoothstep(.45, .7, n5) * .14 * pl); a = mix(a, vec3(.46, .45, .44), clamp(br + sc * .4, 0., 1.)); float r = mix(.46, .32, br) + (n2 - .5) * .2 + (n3 - .5) * .06; float ru = smoothstep(.72, .95, n5 + (n2 - .5) * .3) * (1. - br) * pl; a = mix(a, vec3(.13, .095, .08), ru * .35); r = mix(r, .7, ru * .5); metal = .92 - ru * .15;
  float e = clamp(hi + (n2 - .5) * .5 + (n1 - .5) * .35, 0., 1.), thn = step(.5, use) * step(use, 1.5), lo = smoothstep(.78 - thn * .2, .86 - thn * .1, fbm3(uv, 40., 61.) * .7 + n1 * .3); gd *= (1. - lo) * (1. - thn * .22); vec3 gc = ramp(vec3(.17, .12, .065), vec3(.5, .375, .19), vec3(.82, .68, .42), e); gc *= (1. + (n3 - .5) * .12) * (1. - thn * .4);
  a *= 1. - step(.5, use) * (c.y * (1. - in1)) * .5; col = S(mix(a, gc, gd)); rough = mix(r, mix(.62, .3, smoothstep(.1, .8, e)) + (n2 - .5) * .14, gd); metal = mix(metal, 1., gd);
  h = .4 + s + pn * .07 * (1. - gd) * (.35 + .65 * pl) + (n2 - .5) * .03 + (n3 - .5) * .012 - sc * .012;
}`;
  EX.chHoar = [1024, 0.65, HOAR(SH.hoar, RAT), () => { const t0 = performance.now(), t = new THREE.DataTexture(relief(), RAT.w, RAT.h, THREE.RGBAFormat, THREE.UnsignedByteType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; L.ms.relief = +(performance.now() - t0).toFixed(1); return t; }];

  // oak and grey boards: a millimetre to a pixel. Rings cut along the board (arches where it was sawn flat, straight lines where it was
  // sawn to the heart), the open pores of each spring's growth, flecks, a knot; the end of a board; an edge rubbed pale; linen
  SH.wood = bands([['oak1', 168], ['oak2', 168], ['oak3', 168], ['end', 62], ['oakE', 12], ['old1', 150], ['old2', 150], ['linen', 96]], 1.024);
  const WOOD = (B) => `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 p = uv * 1024.; float y = p.y; metal = 0.;
  float n1 = fbm3(uv, 5., 1.), n2 = fbm3(uv, 40., 2.), n3 = vnoise(uv * 512., 512., 3.), n5 = fbm3(uv, 14., 21.);
  float o1 = step(y, ${top(B.oak1)}), o2 = step(y, ${top(B.oak2)}) * (1. - o1), o3 = step(y, ${top(B.oak3)}) * (1. - o1 - o2);
  if (o1 + o2 + o3 > .5) {
    float yb = o1 > .5 ? ${fl(B.oak1.y0)} : o2 > .5 ? ${fl(B.oak2.y0)} : ${fl(B.oak3.y0)}, q = y - yb, v = clamp(q / 168., 0., 1.);
    float dy = v - (o1 > .5 ? .42 : o2 > .5 ? 1.45 : .66) + (n1 - .5) * .2, sd = o1 * 3. + o2 * 7. + o3 * 13.;
    float f = sqrt(dy * dy * 60. + .2) * (o2 > .5 ? 4.2 : 3.7) + cos((uv.x + sd * .137) * 6.2831853) * (o2 > .5 ? .7 : 2.7) + (fbm3(uv, 3., sd) - .5) * 2.2 + (n5 - .5) * .5;
    vec2 kd = vec2((uv.x - .64) * 1024., q - 118.); float kr = length(kd * vec2(.75, 1.)) * o3 + (1. - o3) * 900.; f += 3.2 * exp(-kr * kr / 900.);
    float r = fract(f), sp = smoothstep(0., .05, r) * smoothstep(.6, .06, r);
    float fi = vnA(vec2(uv.x * 26., y * .62), vec2(26., 9999.), 5. + sd), fj = vnA(vec2(uv.x * 9., y * .23), vec2(9., 9999.), 6.);
    float pore = smoothstep(.6, .8, vnA(vec2(uv.x * 92., y), vec2(92., 9999.), 7.) * .72 + sp * .34);
    float ray = o2 * smoothstep(.66, .8, vnA(vec2(uv.x * 34. + (n2 - .5) * 2.5, y / 6.5 + (n5 - .5) * 3.), vec2(34., 9999.), 8.)) * smoothstep(.35, .6, n5);
    float ck = 1. - abs(vnA(vec2(uv.x * 3., y * .05 + (n2 - .5) * .1), vec2(3., 9999.), 9.) * 2. - 1.); ck = smoothstep(.965, .995, ck) * smoothstep(.5, .62, n1);
    float lw = .45 + .55 * smoothstep(.35, .65, vnA(vec2(uv.x * 5., f * .31), vec2(5., 9999.), 18.)); vec3 a = mix(vec3(.222, .164, .112), vec3(.145, .104, .07), clamp(sp * .62 * lw + (fi - .5) * .55, 0., 1.)); a *= .8 + fj * .4; a = mix(a, vec3(.4, .325, .235), ray * .4); a *= 1. - pore * .32;
    float kn = smoothstep(13., 9., kr); a = mix(a, vec3(.14, .1, .07) * (.8 + .5 * fract(kr * .33)), kn * .9);
    // years: a dark grease about the middle and by the joints, paler where it is rubbed, knocks and scratches
    float e = min(q, 168. - q), jt = smoothstep(16., 0., e + (n2 - .5) * 16.); a *= 1. - jt * .42; float gr = smoothstep(.42, .72, n1 + (n5 - .5) * .35); a = mix(a, a * vec3(.52, .48, .45), gr * .85); float wn = smoothstep(.52, .3, n1) * smoothstep(.4, .7, n5); a = mix(a, a * 1.26 + vec3(.022, .017, .011), wn * .7);
    float s1 = smoothstep(.93, .985, vnA(vec2(p.x * .055 + p.y * .5, p.y * .03 - p.x * .02), vec2(9999.), 11.)) + smoothstep(.945, .99, vnA(vec2(p.x * .3 - p.y * .42, p.y * .035 + p.x * .026), vec2(9999.), 12.)); a = mix(a, vec3(.38, .31, .225), min(1., s1) * .35);
    vec3 dt = voro(uv, 26., 14.); float dn = smoothstep(.2, .02, dt.x) * step(.72, dt.z); a *= 1. - dn * .35;
    col = S(a * (.96 + n3 * .08)); rough = .72 + pore * .16 + sp * .06 - wn * .17 - gr * .14 + (n2 - .5) * .16; rough = mix(rough, .5, kn * .5);
    h = .5 - pore * .035 - sp * .018 + (fi - .5) * .032 - ck * .3 - min(1., s1) * .04 - dn * .1 + (n2 - .5) * .05 + kn * .05 - smoothstep(3., 0., e) * .14; if (ck > .01) col *= 1. - ck * .8;
  } else if (y < ${top(B.end)}) {
    vec2 q = vec2((fract(uv.x * 6.) - .5) * 170.6667, y - ${fl(B.end.y0)} + 74.); float r = fract(length(q) / 5.6 + (n5 - .5) * 1.4), a1 = atan(q.x, q.y), ry = smoothstep(.78, .95, vnA(vec2(a1 * 60. + 300., length(q) * .02), vec2(9999.), 15.)), sp = smoothstep(0., .1, r) * smoothstep(.55, .1, r);
    vec3 a = mix(vec3(.21, .155, .105), vec3(.13, .092, .062), sp); a = mix(a, vec3(.26, .2, .14), ry * .3); a *= .75 + n1 * .5; float ck = smoothstep(.93, .99, vnA(vec2(a1 * 16. + 90., length(q) * .012), vec2(9999.), 16.)); a *= 1. - ck * .7; col = S(a); rough = .84 + (n2 - .5) * .1; h = .5 - sp * .07 - ck * .3 + (n3 - .5) * .05;
  } else if (y < ${top(B.oakE)}) {
    float fi = vnA(vec2(uv.x * 26., y * .8), vec2(26., 9999.), 17.), w = smoothstep(.36, .62, n5 + (n2 - .5) * .4); vec3 a = mix(vec3(.165, .122, .084), vec3(.33, .258, .178), w); a *= .86 + fi * .28; col = S(a); rough = .7 - w * .18 + (n2 - .5) * .14; h = .5 + (n2 - .5) * .12 + (fi - .5) * .05;
  } else if (y < ${top(B.old2)}) {
    // boards left to the weather for years and then to the dark: grey, dull, the soft of the grain a little gone from between the hard;
    // splits that run with it, a beetle's holes where it had got in, a stain that dried
    float w1 = step(y, ${top(B.old1)}), q = y - (w1 > .5 ? ${fl(B.old1.y0)} : ${fl(B.old2.y0)}), v = clamp(q / 150., 0., 1.), dy = v - (w1 > .5 ? .55 : -.4) + (n1 - .5) * .22, sd = 17. + w1 * 6.;
    float f = sqrt(dy * dy * 40. + .16) * 1.9 + cos((uv.x + sd * .211) * 6.2831853) * (w1 > .5 ? 2.2 : .6) + (fbm3(uv, 3., sd) - .5) * 1.8 + (n5 - .5) * .4, r = fract(f), sp = smoothstep(0., .12, r) * smoothstep(.85, .1, r) * (.25 + .75 * smoothstep(.3, .7, vnA(vec2(uv.x * 4., f * .37), vec2(4., 9999.), 28.)));
    float fi = vnA(vec2(uv.x * 22., y * .55), vec2(22., 9999.), 5. + sd), fj = vnA(vec2(uv.x * 9., y * .16), vec2(9., 9999.), 19.), fk = vnA(vec2(uv.x * 60., y), vec2(60., 9999.), 23.);
    float rw = floor(q / 25.), h1 = fract(sin(rw * 12.9898 + sd * 7.) * 43758.5453), h2 = fract(sin(rw * 78.233 + sd * 3.) * 24634.6345), h3 = fract(sin(rw * 37.719 + sd) * 13758.5453), xd = abs(fract(uv.x - h1 + .5) - .5) * 1024., ln = 50. + 210. * h2, cw = 1.9 * sqrt(max(0., 1. - xd * xd / (ln * ln))) * step(.46, h3), ck = smoothstep(cw + .5, cw - .5, abs(q - (rw + .5 + (h2 - .5) * .5) * 25. + (n5 - .5) * 9. + (n2 - .5) * 3.)) * step(.2, cw);
    vec3 wv = voro(uv, 58., 22.); float wh = smoothstep(.12, .07, wv.x) * step(.82, wv.z) * smoothstep(.56, .64, n1);
    vec3 a = mix(vec3(.236, .218, .19), vec3(.135, .12, .102), clamp(sp * .42 + (fi - .5) * .6 + (fk - .5) * .42 + .2, 0., 1.)); a *= .7 + fj * .6; a = mix(a, vec3(.205, .16, .115), smoothstep(.45, .75, n1) * .55); a = mix(a, a * vec3(.55, .54, .56), smoothstep(.55, .7, n5 * .6 + n1 * .4) * .7);
    float e = min(q, 150. - q); a *= 1. - smoothstep(18., 0., e + (n2 - .5) * 22.) * .42; float wn = smoothstep(.5, .3, n1) * smoothstep(.45, .7, n5 + (fk - .5) * .3); a = mix(a, vec3(.33, .31, .275), wn * .4); a *= (1. - ck * .88) * (1. - wh * .85);
    col = S(a * (.95 + n3 * .1)); rough = .92 + (n2 - .5) * .1; h = .5 - sp * .04 + (fi - .5) * .05 + (fk - .5) * .035 - ck * .45 - wh * .35 + (n2 - .5) * .05 - smoothstep(4., 0., e) * .16;
  } else {
    // linen: threads that thicken and thin, going over and under
    vec2 q = p * .25, c = floor(q), g = fract(q) - .5; float ch = mod(c.x + c.y, 2.), t1 = vnA(vec2(c.x, uv.y * 40.), vec2(256., 9999.), 23.), t2 = vnA(vec2(uv.x * 40., c.y), vec2(40., 9999.), 24.);
    float a1 = sqrt(max(0., 1. - g.x * g.x * 4.)) * (ch > .5 ? 1. : .55), a2 = sqrt(max(0., 1. - g.y * g.y * 4.)) * (ch > .5 ? .55 : 1.), z = max(a1, a2); vec3 a = vec3(.27, .235, .18) * (.62 + z * .42) * (.8 + (a1 > a2 ? t1 : t2) * .4); a *= .72 + n1 * .5; a = mix(a, vec3(.22, .165, .11), smoothstep(.58, .75, n1) * .5); col = S(a); rough = .95; h = .4 + z * .12;
  }
}`;
  EX.chWood = [1024, 0.8, WOOD(SH.wood)];

  // iron and what goes with it: half a millimetre to a pixel. Plate under the hammer, black from the fire, a strap with a line cut along
  // either edge, an edge rubbed bright, steel, rust; leather with a seam, rope
  SH.iron = bands([['plate', 232], ['strap', 76], ['edge', 10], ['steel', 40], ['leather', 58], ['rope', 44], ['rust', 220], ['strapR', 76]], 0.512);
  const IRON = (B) => `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 p = uv * 1024.; float y = p.y;
  float n1 = fbm3(uv, 6., 1.), n2 = fbm3(uv, 36., 2.), n3 = vnoise(uv * 512., 512., 3.), n5 = fbm3(uv, 16., 21.);
  if (y > ${fl(B.leather.y0 - 2)} && y < ${top(B.leather)}) {
    float t = clamp((y - ${fl(B.leather.y0)}) / 58., 0., 1.), e = min(t, 1. - t) * 58.; vec3 g = voro(uv, 190., 4.); float cr = smoothstep(.0, .22, g.y - g.x), st = smoothstep(1.7, .8, abs(e - 8.)), th = st * smoothstep(.16, .3, fract(uv.x * 88.)) * smoothstep(.96, .82, fract(uv.x * 88.));
    float ck = smoothstep(.9, .98, 1. - abs(vnA(vec2(uv.x * 120., y * .1), vec2(120., 9999.), 6.) * 2. - 1.)) * smoothstep(.45, .65, n5), wn = smoothstep(.45, .75, n5 * .6 + (.5 - abs(t - .5)) * .7);
    vec3 a = mix(vec3(.17, .115, .078), vec3(.32, .225, .145), wn); a *= .8 + cr * .2; a *= 1. - ck * .45; a *= 1. - (st - th) * .4; a = mix(a, vec3(.42, .35, .25), th * .8); a *= .85 + n1 * .3;
    col = S(a); rough = .66 - wn * .14 + (n2 - .5) * .14; metal = 0.; h = .5 + cr * .025 - (st - th) * .07 + th * .06 - ck * .06 - smoothstep(4., 0., e) * .1; return;
  }
  if (y > ${fl(B.rope.y0 - 2)} && y < ${top(B.rope)}) {
    float t = clamp((y - ${fl(B.rope.y0)}) / 44., 0., 1.), z = fract(uv.x * 22. + t * .9), b = sqrt(max(0., 1. - pow(abs(z - .5) * 2., 2.))), fb = vnA(vec2((uv.x * 22. + t * .9) * 9., (t - uv.x * 6.) * 26.), vec2(9999.), 8.), fz = smoothstep(.8, .95, vnoise(uv * 256., 256., 9.));
    vec3 a = vec3(.4, .325, .225) * (.35 + b * .7) * (.72 + fb * .56) * (.8 + n1 * .4); a = mix(a, vec3(.52, .45, .34), fz * .3 * b); col = S(a); rough = .96; metal = 0.; h = .3 + b * .32 + (fb - .5) * .1; return;
  }
  float ru = 0., s = 0., br = 0., e = 99., li = 0., st = 0.;
  vec3 hm = voro(uv + (n2 - .5) * .006, 38., 3.), h2 = voro(uv, 22., 13.); float pn = smoothstep(.0, .75, hm.x), rg = smoothstep(.16, .0, hm.y - hm.x);
  if (y > ${fl(B.rust.y0 - 2)}) ru = 1.;
  if (y < ${top(B.plate)} || (y > ${fl(B.rust.y0 - 2)} && y < ${top(B.rust)})) { s = pn * .13 + (h2.x - .5) * .05; br = rg * smoothstep(.42, .66, n5) * .2; }
  else if (y < ${top(B.edge)} && y > ${fl(B.edge.y0 - 2)}) { br = .16 + smoothstep(.42, .64, n5 + (n2 - .5) * .3) * .6; s = (n2 - .5) * .08; }
  else if (y < ${top(B.steel)} && y > ${fl(B.edge.y0 - 2)}) { br = .85; st = 1.; s = (n2 - .5) * .03; }
  else { float b0 = ru > .5 ? ${fl(B.strapR.y0)} : ${fl(B.strap.y0)}, t = clamp((y - b0) / 76., 0., 1.); e = min(t, 1. - t) * 76.; li = smoothstep(1.9, .7, abs(e - 11.5)); s = pn * .09 + (vnA(vec2(uv.x * 46., t * 2.), vec2(46., 9999.), 5.) - .5) * .09 - li * .11 - smoothstep(4., 0., e) * .1; br = max(rg * smoothstep(.42, .66, n5) * .16, smoothstep(5., 1.5, e + (n2 - .5) * 5.) * (.45 + .55 * smoothstep(.35, .6, n5))) * (1. - li); }
  float sc = smoothstep(.88, .96, vnA(vec2(p.x * .035 + p.y * .42, p.y * .02 - p.x * .014), vec2(9999.), 11.)) * .45;
  vec3 a = mix(vec3(.175, .175, .182), vec3(.29, .287, .285), smoothstep(.3, .75, n1 * .6 + n5 * .4)); a *= .9 + pn * .2; a = mix(a, vec3(.105, .1, .098), li * .6); a = mix(a, vec3(.6, .585, .555), clamp(br + sc * .6, 0., 1.));
  float r = mix(.6, .36, br) + (n2 - .5) * .22 + (n3 - .5) * .06 - sc * .06; metal = .92;
  // rust: a breath of it in the hollows of the sound iron, a crust over the other
  float m = ru > .5 ? smoothstep(.3, .52, n5 * .5 + n1 * .5 + (n2 - .5) * .35) : (smoothstep(.66, .86, n5 + (n2 - .5) * .3) * .4 + li * .25) * (1. - br) * (1. - st);
  vec3 rc = mix(vec3(.2, .115, .072), vec3(.36, .215, .125), smoothstep(.35, .75, n2 + (n3 - .5) * .3)); if (ru > .5) rc = mix(vec3(.095, .068, .052), vec3(.225, .145, .095), smoothstep(.35, .75, n2 * .6 + n5 * .4 + (n3 - .5) * .3)); if (ru > .5) rc = mix(vec3(.095, .068, .052), vec3(.225, .145, .095), smoothstep(.35, .75, n2 * .6 + n5 * .4 + (n3 - .5) * .3)); rc = mix(rc, vec3(.12, .08, .06), smoothstep(.55, .75, vnoise(uv * 90., 90., 31.)) * .6);
  a = mix(a, rc, m); r = mix(r, .92, m); metal *= 1. - m * .9; vec3 pt = voro(uv, 120., 33.); float pi = smoothstep(.34, .1, pt.x) * step(.55, pt.z) * m; a *= 1. - pi * .5;
  col = S(a); rough = r; h = .5 + s + (n2 - .5) * .035 + (n3 - .5) * .012 - sc * .015 + m * (n3 - .5) * .1 * (.4 + ru) - pi * .16 * ru;
}`;
  EX.chIron = [1024, 0.6, IRON(SH.iron)];

  // ---------------- the shapes ----------------
  const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  // the planes things are laid out on: where, which way is along, up and out
  const AT = { front: (o) => ({ o, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }), back: (o) => ({ o, x: [-1, 0, 0], y: [0, 1, 0], z: [0, 0, -1] }), right: (o) => ({ o, x: [0, 0, -1], y: [0, 1, 0], z: [1, 0, 0] }), left: (o) => ({ o, x: [0, 0, 1], y: [0, 1, 0], z: [-1, 0, 0] }), up: (o) => ({ o, x: [1, 0, 0], y: [0, 0, -1], z: [0, 1, 0] }), down: (o) => ({ o, x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] }) };
  const on = (M, x, y, z) => { let p = add(M.o, M.x, x); p = add(p, M.y, y); return z ? add(p, M.z, z) : p; }, way = (M, x, y, z) => unit([M.x[0] * x + M.y[0] * y + M.z[0] * z, M.x[1] * x + M.y[1] * y + M.z[1] * z, M.x[2] * x + M.y[2] * y + M.z[2] * z]);
  const tilt = (M, a, b) => { const M2 = { o: M.o }, r = (v) => { let q = [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)]; if (b) q = [q[0] * Math.cos(b) - q[1] * Math.sin(b), q[0] * Math.sin(b) + q[1] * Math.cos(b), q[2]]; return way(M, q[0], q[1], q[2]); }; M2.x = r([1, 0, 0]); M2.y = r([0, 1, 0]); M2.z = r([0, 0, 1]); return M2; };
  // curves of a moulding's section from one point to another in n steps: a quarter hollow, a quarter round, an S
  const CURVE = { hollow: (t) => [1 - Math.cos(t * PI / 2), Math.sin(t * PI / 2)], round: (t) => [Math.sin(t * PI / 2), 1 - Math.cos(t * PI / 2)], ogee: (t) => [t - Math.sin(t * TAU) / TAU * 0.85, t + Math.sin(t * TAU) / TAU * 0.85] };
  const curve = (kind, a, b, n) => { const o = []; for (let i = 0; i <= n; i++) { const q = CURVE[kind](i / n); o.push([a[0] + (b[0] - a[0]) * q[0], a[1] + (b[1] - a[1]) * q[1], i > 0 && i < n]); } return o; };

  function kit(seed) {
    const S = {}; let sd = seed; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const bag = (part, sh) => { const p = S[part] || (S[part] = {}); return p[sh] || (p[sh] = { P: [], N: [], U: [], T: [] }); };
    const tri = (B, a, b, c, na, nb, nc, ua, ub, uc, k) => {
      const e1 = add(b, a, -1), e2 = add(c, a, -1), n = cross(e1, e2); if (n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-16) return;
      if (n[0] * (na[0] + nb[0] + nc[0]) + n[1] * (na[1] + nb[1] + nc[1]) + n[2] * (na[2] + nb[2] + nc[2]) < 0) { let q = b; b = c; c = q; q = nb; nb = nc; nc = q; q = ub; ub = uc; uc = q; if (k && k.length) k = [k[0], k[2], k[1]]; }
      B.P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); B.N.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]); B.U.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]); if (k && k.length) B.T.push(k[0], k[1], k[2]); else B.T.push(k, k, k);
    };
    const quad = (B, q, n, u, k) => { k = k === undefined ? 1 : k; const v = k.length; tri(B, q[0], q[1], q[2], n[0], n[1], n[2], u[0], u[1], u[2], v ? [k[0], k[1], k[2]] : k); tri(B, q[0], q[2], q[3], n[0], n[2], n[3], u[0], u[2], u[3], v ? [k[0], k[2], k[3]] : k); };
    // where along a band's height t (0..1) lies; a band may be given as [name, from, to, how many times finer]
    const band = (sh, b) => { const a = Array.isArray(b) ? b : [b], q = SH[sh][a[0]]; if (!q) throw new Error('no band ' + sh + ' ' + a[0]); const t0 = a[1] || 0, t1 = a[2] === undefined ? 1 : a[2]; return { v0: q.v0 + (q.v1 - q.v0) * t0, v1: q.v0 + (q.v1 - q.v0) * t1, w: q.w * Math.abs(t1 - t0) / (a[3] || 1), um: q.um / (a[3] || 1) }; };
    const CUT = [0, 0.09, 0.32, 0.68, 0.91, 1];
    // a flat w x h on the plane M about its middle, covered with a band running along x (turn: along y), laid side by side, every other one
    // turned over, as often as it takes; cut finer near its edges, where the shade gathers. o: { turn, k tint, cut, one: the band once over it }
    const rect = (part, sh, M, w, h, b, o) => {
      o = o || {}; const B = bag(part, sh), q = band(sh, b), len = o.turn ? h : w, ac = o.turn ? w : h, n = o.one ? 1 : Math.max(1, Math.ceil(ac / q.w - 0.02)), u0 = o.u0 === undefined ? rnd() : o.u0, C = o.cut || CUT, N1 = [M.z, M.z, M.z, M.z];
      const A = [...new Set([...C.map((t) => t * n), ...Array.from({ length: n + 1 }, (_, i) => i)])].sort((x, y) => x - y).filter((t, i, a) => !i || t - a[i - 1] > 0.02 || t === n || Math.abs(t - Math.round(t)) < 1e-6);
      const part1 = o.one ? 1 : Math.min(1, ac / n / q.w), at = (s, t) => (o.turn ? on(M, (t / n - 0.5) * w, (s - 0.5) * h) : on(M, (s - 0.5) * w, (t / n - 0.5) * h)), uv = (s, t, i) => { let f = t - i; if (i % 2) f = 1 - f; return [u0 + s * len / q.um, q.v0 + (q.v1 - q.v0) * f * part1]; };
      for (let j = 0; j + 1 < A.length; j++) { const i = Math.min(n - 1, Math.floor((A[j] + A[j + 1]) / 2)); for (let m = 0; m + 1 < C.length; m++) quad(B, [at(C[m], A[j]), at(C[m + 1], A[j]), at(C[m + 1], A[j + 1]), at(C[m], A[j + 1])], N1, [uv(C[m], A[j], i), uv(C[m + 1], A[j], i), uv(C[m + 1], A[j + 1], i), uv(C[m], A[j + 1], i)], o.k); }
    };
    // one of the pictures laid on once, from corner to corner of w x h; fx, fy: turned over
    const pic = (part, sh, M, w, h, name, fx, fy, o) => { const B = bag(part, sh), q = SH[sh][name], C = (o && o.cut) || [0, 0.5, 1], at = (s, t) => on(M, (s - 0.5) * w, (t - 0.5) * h), uv = (s, t) => [q.u0 + (q.u1 - q.u0) * (fx ? 1 - s : s), q.v0 + (q.v1 - q.v0) * (fy ? 1 - t : t)], N1 = [M.z, M.z, M.z, M.z]; for (let j = 0; j + 1 < C.length; j++) for (let i = 0; i + 1 < C.length; i++) quad(B, [at(C[i], C[j]), at(C[i + 1], C[j]), at(C[i + 1], C[j + 1]), at(C[i], C[j + 1])], N1, [uv(C[i], C[j]), uv(C[i + 1], C[j]), uv(C[i + 1], C[j + 1]), uv(C[i], C[j + 1])], o && o.k); };
    // a picture that is a quarter of the whole, or its right half, laid out whole
    const four = (part, sh, M, w, h, name, o) => { for (const sx of [-1, 1]) for (const sy of [-1, 1]) pic(part, sh, Object.assign({}, M, { o: on(M, sx * w / 4, sy * h / 4) }), w / 2, h / 2, name, sx < 0, sy < 0, o); };
    const two = (part, sh, M, w, h, name, o) => { for (const sx of [-1, 1]) pic(part, sh, Object.assign({}, M, { o: on(M, sx * w / 4, 0) }), w / 2, h, name, sx < 0, false, o); };
    // a moulding run round the rectangle 2a x 2b on the plane M, mitred at its corners. prof: its section, [out from the rectangle, up off
    // the plane, bent smoothly here], from the outside up and in; segs: what each stretch of it wears (one for all, or one each)
    const mould = (part, sh, M, a, b, prof, segs, o) => {
      o = o || {}; const B = bag(part, sh), n = prof.length - 1, nr = []; for (let i = 0; i < n; i++) { const d = prof[i + 1][0] - prof[i][0], e = prof[i + 1][1] - prof[i][1], l = Math.sqrt(d * d + e * e) || 1; nr.push([e / l, -d / l]); }
      const vn = (i, j) => { const p = prof[j]; if (!p[2]) return nr[i]; const q = nr[Math.max(0, j - 1)], r = nr[Math.min(n - 1, j)], x = q[0] + r[0], y = q[1] + r[1], l = Math.sqrt(x * x + y * y) || 1; return [x / l, y / l]; };
      const C = o.cut || [0, 0.06, 0.5, 0.94, 1], SD = [[1, 0], [0, 1], [-1, 0], [0, -1]];
      for (let s = 0; s < 4; s++) {
        if (o.sides && !o.sides[s]) continue; const [cx, cy] = SD[s], hl = cx ? b : a, u0 = rnd();
        // (along the side: the ends at the mitre, the cuts between them where they are on the rectangle itself)
        const at = (j, t) => { const d = prof[j][0], q = (t * 2 - 1) * (hl + d); return cx ? on(M, cx * (a + d), q * cx, prof[j][1]) : on(M, -q * cy, cy * (b + d), prof[j][1]); };
        for (let i = 0; i < n; i++) {
          const sg = Array.isArray(segs) ? segs[i] : segs; if (!sg) continue; const q = band(sh, sg), N0 = vn(i, i), N1 = vn(i, i + 1), w0 = way(M, cx * N0[0], cy * N0[0], N0[1]), w1 = way(M, cx * N1[0], cy * N1[0], N1[1]);
          for (let m = 0; m + 1 < C.length; m++) { const u = (j, t) => [u0 + (t - 0.5) * 2 * (hl + prof[j][0]) / q.um, j === i ? q.v0 : q.v1]; quad(B, [at(i, C[m]), at(i, C[m + 1]), at(i + 1, C[m + 1]), at(i + 1, C[m])], [w0, w0, w1, w1], [u(i, C[m]), u(i, C[m + 1]), u(i + 1, C[m + 1]), u(i + 1, C[m])], o.k); }
        }
      }
    };
    // a stretch of section worn by one band from end to end (a curve of many steps): the segs for it
    const spread = (name, n, t0, t1, k) => Array.from({ length: n }, (_, i) => { t0 = t0 || 0; t1 = t1 === undefined ? 1 : t1; return [name, t0 + (t1 - t0) * i / n, t0 + (t1 - t0) * (i + 1) / n, k]; });
    // a block on the plane M about its middle, w x h x d (d out along z), its edges cut off by r and worn: b its faces' band, e its edges'.
    // o: whole (a band goes once over a face), n (cut so often along it, for the shade), end (what its two ends wear), flat (no back), k tint,
    // at (its front cut at these places along it, [metres from its middle, how dark there]: the stain iron leaves on oak about a strap)
    const block = (part, sh, M, w, h, d, b, e, r, o) => {
      o = o || {}; const B = bag(part, sh), D = [w / 2, h / 2, d / 2], q = band(sh, b), qe = band(sh, e || b), X = [M.x, M.y, M.z], u0 = rnd(), pt = (c) => on(M, c[0], c[1], c[2]);
      r = Math.min(r === undefined ? 0.0015 : r, D[0] * 0.8, D[1] * 0.8, D[2] * 0.8);
      const V = (ax, s) => s.map((v, k) => (k === ax ? v * D[k] : v * (D[k] - r))), LG = D[0] >= D[1] && D[0] >= D[2] ? 0 : D[1] >= D[2] ? 1 : 2, SG = o.n || 1, qn = o.end ? band(sh, o.end) : q, K0 = o.k === undefined ? 1 : o.k, EV = Array.from({ length: SG + 1 }, (_, i) => [i / SG * 2 - 1, K0]), ON = o.at && [[-1, K0]].concat(o.at.map(([x, t]) => [Math.max(-1, Math.min(1, x / (D[LG] - r))), t * K0]), [[1, K0]]);
      for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
        if (ax === 2 && s < 0 && o.flat) continue;
        const a = (ax + 1) % 3, c = (ax + 2) % 3, L1 = D[a] >= D[c] ? a : c, L2 = L1 === a ? c : a, n = X[ax].map((v) => v * s), q1 = ax === LG ? qn : q, k = o.whole && L2 !== 2 ? 1 : Math.min(1, D[L2] * 2 / q1.w), f0 = (1 - k) * rnd(), g = L1 !== LG ? [[-1, K0], [1, K0]] : ON && ax === 2 && s > 0 ? ON : EV;
        for (let m = 0; m + 1 < g.length; m++) { const cs = [[g[m][0], -1], [g[m + 1][0], -1], [g[m + 1][0], 1], [g[m][0], 1]].map(([i, j]) => { const z = [0, 0, 0]; z[ax] = s; z[L1] = i; z[L2] = j; return z; }); quad(B, cs.map((z) => pt(V(ax, z))), [n, n, n, n], cs.map((z) => [u0 + z[L1] * D[L1] / q1.um, q1.v0 + (q1.v1 - q1.v0) * (f0 + (z[L2] * 0.5 + 0.5) * k)]), [g[m][1], g[m + 1][1], g[m + 1][1], g[m][1]]); }
      }
      for (let a = 0; a < 3; a++) { const b1 = (a + 1) % 3, c = (a + 2) % 3; for (const sa of [-1, 1]) for (const sb of [-1, 1]) { if (o.flat && ((a === 2 && sa < 0) || (b1 === 2 && sb < 0))) continue; const na = X[a].map((v) => v * sa), nb = X[b1].map((v) => v * sb), z = (sc) => { const y = [0, 0, 0]; y[a] = sa; y[b1] = sb; y[c] = sc; return y; }, u = (sc) => u0 + sc * D[c] / qe.um; const g = c !== LG ? [[-1, K0], [1, K0]] : ON && ((a === 2 && sa > 0) || (b1 === 2 && sb > 0)) ? ON : EV; for (let m = 0; m + 1 < g.length; m++) { const s0 = g[m][0], s1 = g[m + 1][0]; quad(B, [pt(V(a, z(s0))), pt(V(a, z(s1))), pt(V(b1, z(s1))), pt(V(b1, z(s0)))], [na, na, nb, nb], [[u(s0), qe.v0], [u(s1), qe.v0], [u(s1), qe.v1], [u(s0), qe.v1]], [g[m][1], g[m + 1][1], g[m + 1][1], g[m][1]]); } } }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { if (o.flat && sz < 0) continue; const z = [sx, sy, sz], v = (qe.v0 + qe.v1) / 2; tri(B, pt(V(0, z)), pt(V(1, z)), pt(V(2, z)), X[0].map((x) => x * sx), X[1].map((x) => x * sy), X[2].map((x) => x * sz), [u0, v], [u0 + 0.002, v], [u0, v], o.k === undefined ? 1 : o.k); }
    };
    // the head of a nail or a boss on the plane M at (x, y), r across, h high: m sides, its crown wearing the band e
    const stud = (part, sh, M, x, y, r, h, m, b, e) => {
      const B = bag(part, sh), q = band(sh, b), qe = band(sh, e || b), u0 = rnd(), R = [[1, 0, 0.35], [0.86, 0.55, 0.75], [0.45, 0.93, 0.95], [0, 1, 1]]; m = m || 6;
      const at = (i, j) => { const a = i / m * TAU; return on(M, x + Math.cos(a) * r * R[j][0], y + Math.sin(a) * r * R[j][0], h * R[j][1]); }, nn = (i, j) => { const a = i / m * TAU, c = R[j][2], s = Math.sqrt(1 - c * c); return way(M, Math.cos(a) * s, Math.sin(a) * s, c); };
      for (let j = 0; j < 3; j++) { const w = j ? qe : q, v = (w.v0 + w.v1) / 2, u = (i) => u0 + i / m * TAU * r / w.um; for (let i = 0; i < m; i++) quad(B, [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], [nn(i, j), nn(i + 1, j), nn(i + 1, j + 1), nn(i, j + 1)], [[u(i), v], [u(i + 1), v], [u(i + 1), v], [u(i), v]]); }
    };
    // a bar through pts [x, y, z, its half width there], m sided; flat: how much thinner it is one way; shut: its ends meet
    const bar = (part, sh, pts, r, m, b, o) => {
      o = o || {}; const B = bag(part, sh), q = band(sh, b), n = pts.length, rows = []; let run = rnd() * q.um, prev = null; const f = o.flat || 1;
      for (let i = 0; i < n; i++) {
        const p = pts[i], a = o.shut ? pts[(i + n - 2) % (n - 1)] : pts[Math.max(0, i - 1)], c = o.shut ? pts[(i + 1) % (n - 1)] : pts[Math.min(n - 1, i + 1)], t = unit(add(c, a, -1)); let s = o.side ? unit(add(o.side, t, -(o.side[0] * t[0] + o.side[1] * t[1] + o.side[2] * t[2]))) : unit(cross(t, Math.abs(t[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0])); if (prev && !o.side && s[0] * prev[0] + s[1] * prev[1] + s[2] * prev[2] < 0) s = s.map((v) => -v); prev = s; const w = cross(t, s), rr = p[3] || r;
        if (i) { const d = add(p, pts[i - 1], -1); run += Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]); }
        const tw = o.twist ? run / o.twist * TAU : 0; rows.push({ V: Array.from({ length: m + 1 }, (_, j) => { const g = (j + 0.5) / m * TAU + tw, c1 = Math.cos(g), s1 = Math.sin(g); return [add(add(p, s, c1 * rr), w, s1 * rr * f), unit(add(s.map((v) => v * c1 * f), w, s1))]; }), u: run / q.um, t });
      }
      const v = (j) => { const g = j / m * 2; return q.v0 + (q.v1 - q.v0) * (g > 1 ? 2 - g : g); };
      for (let i = 0; i + 1 < n; i++) for (let j = 0; j < m; j++) { const a = rows[i], c = rows[i + 1]; quad(B, [a.V[j][0], a.V[j + 1][0], c.V[j + 1][0], c.V[j][0]], [a.V[j][1], a.V[j + 1][1], c.V[j + 1][1], c.V[j][1]], [[a.u, v(j)], [a.u, v(j + 1)], [c.u, v(j + 1)], [c.u, v(j)]], o.k); }
      if (!o.shut) for (const [e, s] of [[rows[0], -1], [rows[n - 1], 1]]) { const nn = e.t.map((x) => x * s); for (let j = 1; j + 1 < m; j++) tri(B, e.V[0][0], e.V[j][0], e.V[j + 1][0], nn, nn, nn, [e.u, q.v0], [e.u, q.v1], [e.u, q.v0], o.k === undefined ? 1 : o.k); }
    };
    const ring = (part, sh, M, R, r, m, n, b, o) => bar(part, sh, Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU; return on(M, Math.cos(a) * R, Math.sin(a) * R, 0); }), r, m, b, Object.assign({ shut: true, side: M.z }, o));
    // a piece of sheet cut to an outline on the plane M (pts x, y, going round to the left), th thick from the plane out; e its edge's band
    const cut = (part, sh, M, pts, th, b, e, o) => {
      o = o || {}; const B = bag(part, sh), q = band(sh, b), qe = band(sh, e || b), u0 = rnd(), V2 = pts.map((p) => new THREE.Vector2(p[0], p[1])), way2 = THREE.ShapeUtils.area(V2) > 0 ? 1 : -1; let y0 = 1e9, y1 = -1e9; for (const p of pts) { y0 = Math.min(y0, p[o.turn ? 0 : 1]); y1 = Math.max(y1, p[o.turn ? 0 : 1]); }
      const k = Math.min(1, (y1 - y0) / q.w), uv = (p) => (o.turn ? [u0 + p[1] / q.um, q.v0 + (q.v1 - q.v0) * (p[0] - y0) / (y1 - y0) * k] : [u0 + p[0] / q.um, q.v0 + (q.v1 - q.v0) * (p[1] - y0) / (y1 - y0) * k]);
      for (const f of THREE.ShapeUtils.triangulateShape(V2, [])) { const p = f.map((i) => pts[i]); tri(B, on(M, p[0][0], p[0][1], th), on(M, p[1][0], p[1][1], th), on(M, p[2][0], p[2][1], th), M.z, M.z, M.z, uv(p[0]), uv(p[1]), uv(p[2]), o.k === undefined ? 1 : o.k); if (o.both) { const n = M.z.map((v) => -v); tri(B, on(M, p[0][0], p[0][1], 0), on(M, p[1][0], p[1][1], 0), on(M, p[2][0], p[2][1], 0), n, n, n, uv(p[0]), uv(p[1]), uv(p[2]), o.k === undefined ? 1 : o.k); } }
      let run = u0 * qe.um; for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.sqrt(dx * dx + dy * dy), n = way(M, dy * way2, -dx * way2, 0.45), r1 = run + l; quad(B, [on(M, a[0], a[1], 0), on(M, c[0], c[1], 0), on(M, c[0], c[1], th), on(M, a[0], a[1], th)], [n, n, n, n], [[run / qe.um, qe.v0], [r1 / qe.um, qe.v0], [r1 / qe.um, qe.v1], [run / qe.um, qe.v1]], o.k); run = r1; }
    };
    // a round of sheet at (x, y) on the plane M, th thick, wearing the middle of a picture
    const disc = (part, sh, M, x, y, r, th, m, name, e) => {
      const B = bag(part, sh), q = SH[sh][name], qe = band(sh, e), uc = (q.u0 + q.u1) / 2, vc = (q.v0 + q.v1) / 2, ur = (q.u1 - q.u0) * 0.47, vr = (q.v1 - q.v0) * 0.47, p = (i, k, z) => { const a = i / m * TAU; return on(M, x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, z); }, uv = (i, k) => { const a = i / m * TAU; return [uc + Math.cos(a) * ur * k, vc + Math.sin(a) * vr * k]; }, n = (i) => { const a = i / m * TAU; return way(M, Math.cos(a), Math.sin(a), 0.5); }, c = on(M, x, y, th);
      for (let i = 0; i < m; i++) { tri(B, c, p(i, 1, th), p(i + 1, 1, th), M.z, M.z, M.z, [uc, vc], uv(i, 1), uv(i + 1, 1), 1); quad(B, [p(i, 1.02, 0), p(i + 1, 1.02, 0), p(i + 1, 1, th), p(i, 1, th)], [n(i), n(i + 1), n(i + 1), n(i)], [[i * 0.01, qe.v0], [i * 0.01 + 0.01, qe.v0], [i * 0.01 + 0.01, qe.v1], [i * 0.01, qe.v1]]); }
    };
    // a flat bar bent along pts [z, y, width there] at x, th thick, its edges taken off and worn (e)
    const strap = (part, sh, x, pts, th, b, e, o) => {
      o = o || {}; const B = bag(part, sh), n = pts.length, q = band(sh, b), qe = band(sh, e || b), c = o.c === undefined ? Math.min(0.0014, th * 0.45) : o.c, sn = []; for (let i = 0; i + 1 < n; i++) { const dz = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.sqrt(dz * dz + dy * dy) || 1; sn.push(o.up ? [dy / l, -dz / l] : [-dy / l, dz / l]); }
      const vn = pts.map((_, i) => { const a = sn[Math.max(0, i - 1)], d = sn[Math.min(n - 2, i)], z = a[0] + d[0], y = a[1] + d[1], l = Math.sqrt(z * z + y * y) || 1; return [z / l, y / l, 1 / Math.max(0.5, (z * a[0] + y * a[1]) / l)]; });
      const pt = (i, s, h) => [x + s, pts[i][1] + vn[i][1] * vn[i][2] * h, pts[i][0] + vn[i][0] * vn[i][2] * h]; let run = rnd() * q.um;
      for (let i = 0; i + 1 < n; i++) {
        const w0 = pts[i][2] / 2, w1 = pts[i + 1][2] / 2, l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]), u0 = run / q.um, u1 = (run + l) / q.um, e0 = run / qe.um, e1 = (run + l) / qe.um, f0 = o.soft && i ? vn[i] : sn[i], f1 = o.soft && i + 2 < n ? vn[i + 1] : sn[i], a = [0, f0[1], f0[0]], d = [0, f1[1], f1[0]], k0 = Math.min(1, w0 * 2 / q.w), k1 = Math.min(1, w1 * 2 / q.w), vv = (k, s) => q.v0 + (q.v1 - q.v0) * (0.5 + 0.5 * k * s); run += l;
        quad(B, [pt(i, -w0 + c, th), pt(i, w0 - c, th), pt(i + 1, w1 - c, th), pt(i + 1, -w1 + c, th)], [a, a, d, d], [[u0, vv(k0, -1)], [u0, vv(k0, 1)], [u1, vv(k1, 1)], [u1, vv(k1, -1)]]);
        for (const s of [-1, 1]) { const sd = [s, 0, 0]; quad(B, [pt(i, s * (w0 - c), th), pt(i, s * w0, th - c), pt(i + 1, s * w1, th - c), pt(i + 1, s * (w1 - c), th)], [a, sd, sd, d], [[e0, qe.v1], [e0, qe.v0], [e1, qe.v0], [e1, qe.v1]]); quad(B, [pt(i, s * w0, th - c), pt(i, s * w0, -0.002), pt(i + 1, s * w1, -0.002), pt(i + 1, s * w1, th - c)], [sd, sd, sd, sd], [[u0, q.v0], [u0, q.v0 + (q.v1 - q.v0) * 0.1], [u1, q.v0 + (q.v1 - q.v0) * 0.1], [u1, q.v0]]); if (o.both) quad(B, [pt(i, -w0, 0), pt(i, w0, 0), pt(i + 1, w1, 0), pt(i + 1, -w1, 0)], [a, a, d, d].map((v) => [-v[0], -v[1], -v[2]]), [[u0, q.v0], [u0, q.v1], [u1, q.v1], [u1, q.v0]]); }
      }
      for (const [i, s] of [[0, -1], [n - 1, 1]]) { const v = sn[i ? n - 2 : 0], w = pts[i][2] / 2, nn = o.up ? [0, s * v[0], -s * v[1]] : [0, -s * v[0], s * v[1]]; quad(B, [pt(i, -w, -0.001), pt(i, w, -0.001), pt(i, w, th - c), pt(i, -w, th - c)], [nn, nn, nn, nn], [[0, qe.v0], [0.03, qe.v0], [0.03, qe.v1], [0, qe.v1]]); }
    };
    // a turned piece on the plane M: prof [out, up, bent smoothly here] from its foot, m sides; b its band, or one to each stretch
    const turn = (part, sh, M, prof, m, b, o) => {
      const B = bag(part, sh), n = prof.length - 1, u0 = rnd(), nr = []; let rm = 0; for (const p of prof) rm = Math.max(rm, p[0]); for (let i = 0; i < n; i++) { const d = prof[i + 1][0] - prof[i][0], e = prof[i + 1][1] - prof[i][1], l = Math.sqrt(d * d + e * e) || 1; nr.push([e / l, -d / l]); }
      const vn = (i, j) => { if (!prof[j][2]) return nr[i]; const q = nr[Math.max(0, j - 1)], r = nr[Math.min(n - 1, j)], x = q[0] + r[0], y = q[1] + r[1], l = Math.sqrt(x * x + y * y) || 1; return [x / l, y / l]; }; let len = 0, run = 0; for (let i = 0; i < n; i++) len += Math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]);
      for (let i = 0; i < n; i++) { const q = band(sh, Array.isArray(b) ? b[i] : b), l = Math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]), t0 = Array.isArray(b) ? 0 : run / len, t1 = Array.isArray(b) ? 1 : (run + l) / len, N0 = vn(i, i), N1 = vn(i, i + 1); run += l; const at = (j, k) => { const a = k / m * TAU; return on(M, Math.cos(a) * prof[j][0], Math.sin(a) * prof[j][0], prof[j][1]); }, nn = (N, k) => { const a = k / m * TAU; return way(M, Math.cos(a) * N[0], Math.sin(a) * N[0], N[1]); }, u = (k) => u0 + k / m * TAU * rm / q.um, v0 = q.v0 + (q.v1 - q.v0) * t0, v1 = q.v0 + (q.v1 - q.v0) * t1; for (let k = 0; k < m; k++) quad(B, [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)], [nn(N0, k), nn(N0, k + 1), nn(N1, k + 1), nn(N1, k)], [[u(k), v0], [u(k + 1), v0], [u(k + 1), v1], [u(k), v1]], o && o.k); }
    };
    return { S, turn, rnd, bag, band, tri, quad, rect, pic, four, two, mould, spread, block, stud, bar, ring, cut, disc, strap };
  }

  // Shade: how much stands round every corner of a part, felt for along fourteen ways out over a coarse grid of what is filled. The hollows
  // of the mouldings, the ground by a frame, the foot of the thing go dark and a little brown; written into the corners' colour
  function build(sets, o) {
    if (o.plain) { // (what is only outlined: where faces meet, one way out for them all, so the line has no gaps)
      const out = {}; for (const k in sets) {
        const P = new Float32Array(sets[k].P), N = new Float32Array(sets[k].N), M = new Map(), key = (i) => Math.round(P[i] * 2e3) + ',' + Math.round(P[i + 1] * 2e3) + ',' + Math.round(P[i + 2] * 2e3);
        for (let i = 0; i < P.length; i += 3) { const a = key(i), q = M.get(a) || [0, 0, 0, P[i], P[i + 1], P[i + 2], []], f = Math.round(N[i] * 9) + '_' + Math.round(N[i + 1] * 9) + '_' + Math.round(N[i + 2] * 9); if (!q[6].includes(f)) { q[6].push(f); q[0] += N[i]; q[1] += N[i + 1]; q[2] += N[i + 2]; } M.set(a, q); }
        for (let i = 0; i < P.length; i += 3) { const q = M.get(key(i)), l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]) || 1; for (let c = 0; c < 3; c++) { N[i + c] = q[c] / l; P[i + c] = q[3 + c]; } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out[k] = G.GFX.Geo.weld(g);
      } return out;
    }
    const cell = 0.011, T = 0.13; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (const k in sets) { const P = sets[k].P; for (let i = 0; i < P.length; i += 3) { if (P[i] < x0) x0 = P[i]; if (P[i] > x1) x1 = P[i]; if (P[i + 1] < y0) y0 = P[i + 1]; if (P[i + 1] > y1) y1 = P[i + 1]; if (P[i + 2] < z0) z0 = P[i + 2]; if (P[i + 2] > z1) z1 = P[i + 2]; } }
    const nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1, F = new Uint8Array(nx * ny * nz);
    for (const k in sets) { const P = sets[k].P; for (let i = 0; i < P.length; i += 9) {
      const ax = P[i], ay = P[i + 1], az = P[i + 2], bx = P[i + 3] - ax, by = P[i + 4] - ay, bz = P[i + 5] - az, cx = P[i + 6] - ax, cy = P[i + 7] - ay, cz = P[i + 8] - az, n = Math.min(160, Math.ceil(Math.sqrt(Math.max(bx * bx + by * by + bz * bz, cx * cx + cy * cy + cz * cz)) / cell * 1.3) + 1);
      for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) { const s = a / n, t = b / n; F[(((ay + by * s + cy * t - y0) / cell) | 0) * nx * nz + (((az + bz * s + cz * t - z0) / cell) | 0) * nx + (((ax + bx * s + cx * t - x0) / cell) | 0)] = 1; }
    } }
    const D = []; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; D.push([Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.866, 1]); } for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; D.push([Math.cos(a) * 0.87, Math.sin(a) * 0.87, 0.49, 0.75]); } let W = 0; for (const d of D) W += d[3];
    const out = {}, st = cell * 1.05, N = Math.floor(T / st);
    for (const k in sets) {
      const s = sets[k]; let g = new THREE.BufferGeometry(); const n0 = s.P.length / 3, tn = new Float32Array(s.A || n0 * 3); if (!s.A) for (let i = 0; i < n0; i++) tn[i * 3] = tn[i * 3 + 1] = tn[i * 3 + 2] = s.T[i];
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(s.N), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(s.U), 2)); g.setAttribute('color', new THREE.BufferAttribute(tn, 3)); g = G.GFX.Geo.weld(g); if (s.A) { out[k] = g; continue; }   // (a stone: no shade on it)
      const P = g.attributes.position.array, Q = g.attributes.normal.array, C = g.attributes.color.array;
      for (let i = 0; i < P.length; i += 3) {
        const a = Q[i], b = Q[i + 1], c = Q[i + 2], tx0 = Math.abs(b) > 0.8 ? 1 : 0, ty0 = tx0 ? 0 : 1; let tx = ty0 * c, ty = -tx0 * c, tz = tx0 * b - ty0 * a; { const l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l; } const ux = b * tz - c * ty, uy = c * tx - a * tz, uz = a * ty - b * tx; let oc = 0;
        for (const d of D) {
          const dx = (tx * d[0] + ux * d[1] + a * d[2]) * st, dy = (ty * d[0] + uy * d[1] + b * d[2]) * st, dz = (tz * d[0] + uz * d[1] + c * d[2]) * st; let x = P[i] + a * cell * 1.5, y = P[i + 1] + b * cell * 1.5, z = P[i + 2] + c * cell * 1.5;
          for (let j = 1; j <= N; j++) { x += dx; y += dy; z += dz; let hit = o.floor && y < 0; if (!hit) { const ix = ((x - x0) / cell) | 0, iy = ((y - y0) / cell) | 0, iz = ((z - z0) / cell) | 0; if (x < x0 || y < y0 || z < z0 || ix >= nx || iy >= ny || iz >= nz) { if (!o.floor || dy >= 0) break; continue; } hit = F[iy * nx * nz + iz * nx + ix]; } if (hit) { oc += d[3] * (1 - j / (N + 1)); break; } }
        }
        const v = Math.max(0.12, 1 - 1.15 * oc / W), ft = o.floor ? 0.72 + 0.28 * Math.min(1, Math.max(0, P[i + 1] / 0.16)) : 1; C[i] *= Math.pow(v, 0.94) * ft; C[i + 1] *= v * ft; C[i + 2] *= Math.pow(v, 1.08) * ft; if (o.stain && k === 'wood') { const q = o.stain(P[i], P[i + 1], P[i + 2]); C[i] *= q[0]; C[i + 1] *= q[1]; C[i + 2] *= q[2]; }
      }
      out[k] = g;
    }
    return out;
  }

  SH.x = bands([['x', 1000]], 1);   // (what is only outlined: no picture of its own)

  // ---- the old one: a box somebody nailed together of six boards, and has used ever since. Grey, shrunk apart,
  // split from one end and held with a cleat, a corner of its foot rotted away, an edge or two broken; two thin straps gone to rust, one
  // of them torn short; a loop of rope to carry it by, the other end's worn through ----
  // a board of it on the plane M, along x, given by its section in one place after another: [x, foot, head, bent out by, tint, how much is
  // rubbed off its foot, off its head]. th thick, b its band; o: span [foot, head] of the whole it was split from, and u, f where on its band
  const plank = (P, part, M, S, th, b, o) => {
    o = o || {}; const B = P.bag(part, 'wood'), q = P.band('wood', b), qe = P.band('wood', ['end', 0, 0.36]), u0 = o.u === undefined ? P.rnd() : o.u, R = o.r || 0.003; let y0 = 1e9, y1 = -1e9; for (const s of S) { y0 = Math.min(y0, s[1]); y1 = Math.max(y1, s[2]); } if (o.span) { y0 = o.span[0]; y1 = o.span[1]; }
    const kk = Math.min(1, (y1 - y0) / q.w), f0 = (1 - kk) * (o.f === undefined ? P.rnd() : o.f), v = (y) => q.v0 + (q.v1 - q.v0) * Math.min(1, Math.max(0, f0 + kk * (y - y0) / (y1 - y0))), W = [0, 0.16, 0.5, 0.84, 1];
    const ring = S.map((s) => { const [x, a, c, z, k, ra, rc] = s, h = c - a, r0 = Math.min(ra === undefined ? R : ra, h * 0.3), r1 = Math.min(rc === undefined ? R : rc, h * 0.3), Z = z || 0; return { x, a, c, z: Z, k: k === undefined ? 1 : k, L: [[a, Z - th], [a, Z - r0]].concat(W.map((t) => [a + r0 + (h - r0 - r1) * t, Z]), [[c, Z - r1], [c, Z - th]]) }; });
    for (let i = 0; i + 1 < ring.length; i++) {
      const A = ring[i], C = ring[i + 1], dx = C.x - A.x || 1e-6, nf = way(M, -(C.z - A.z) / dx, 0, 1), nt = way(M, -(C.c - A.c) / dx, 1, 0), nb = way(M, (C.a - A.a) / dx, -1, 0), nk = M.z.map((t) => -t), uA = u0 + A.x / q.um, uC = u0 + C.x / q.um, mid = (n) => unit([n[0] + nf[0], n[1] + nf[1], n[2] + nf[2]]), n = A.L.length - 1;
      for (let j = 0; j < n; j++) { const N = j === 0 ? nb : j === 1 ? mid(nb) : j === n - 1 ? nt : j === n - 2 ? mid(nt) : nf, w = (s, m) => (j === 0 ? v(s.a) + (m ? 0 : th / q.um) : j === n - 1 ? v(s.c) - (m ? th / q.um : 0) : v(s.L[j + m][0])), e = j === 1 || j === n - 2 ? 1.16 : j === 0 || j === n - 1 ? 0.92 : 1; P.quad(B, [on(M, A.x, A.L[j][0], A.L[j][1]), on(M, C.x, C.L[j][0], C.L[j][1]), on(M, C.x, C.L[j + 1][0], C.L[j + 1][1]), on(M, A.x, A.L[j + 1][0], A.L[j + 1][1])], [N, N, N, N], [[uA, w(A, 0)], [uC, w(C, 0)], [uC, w(C, 1)], [uA, w(A, 1)]], [A.k * e, C.k * e, C.k * e, A.k * e]); }
      for (const [t0, t1] of [[0, 0.5], [0.5, 1]]) { const p = (s, t) => on(M, s.x, s.a + (s.c - s.a) * t, s.z - th); P.quad(B, [p(A, t0), p(C, t0), p(C, t1), p(A, t1)], [nk, nk, nk, nk], [[uA + 0.4, v(A.a + (A.c - A.a) * t0)], [uC + 0.4, v(C.a + (C.c - C.a) * t0)], [uC + 0.4, v(C.a + (C.c - C.a) * t1)], [uA + 0.4, v(A.a + (A.c - A.a) * t1)]], [A.k * 0.75, C.k * 0.75, C.k * 0.75, A.k * 0.75]); }
    }
    for (const [s, d] of [[ring[0], -1], [ring[ring.length - 1], 1]]) { const N = M.x.map((t) => t * d), e = (y, z) => [u0 * 3 + y / qe.um, qe.v0 + (qe.v1 - qe.v0) * -z / th]; P.quad(B, [on(M, s.x, s.a, s.z - th), on(M, s.x, s.c, s.z - th), on(M, s.x, s.c, s.z), on(M, s.x, s.a, s.z)], [N, N, N, N], [e(s.a, -th), e(s.c, -th), e(s.c, 0), e(s.a, 0)], s.k * 1.05); }
  };
  function old(C) {
    const P = kit(29), I = 'iron', hx = 0.4, hz = 0.235, hy = C.hy, th = 0.022, yb = 0.011, XB = [-0.25, 0.25], Tn = 0.0028, F = AT.front([0, 0, hz]), K = AT.back([0, 0, -hz]), ex = hx - 0.007;
    const NL = (part, M, x, y, r, h) => P.stud(part, I, M, x, y, r || 0.0068, h || 0.0034, 7, 'rust', 'rust'), hole = (part, M, x, y, r) => P.cut(part, I, to(M, x, y, 0), Array.from({ length: 7 }, (_, i) => [Math.cos(i / 7 * TAU) * r, Math.sin(i / 7 * TAU) * r]), 0.0005, 'plate', 'plate', { k: 0.03 });
    // (a board's sections with those put in that the rust about a strap asks for)
    const by = (S, m) => { const at = (x) => { let i = 0; while (i + 2 < S.length && S[i + 1][0] < x) i++; const a = S[i], c = S[i + 1], t = (x - a[0]) / (c[0] - a[0]); return [x].concat([1, 2, 3, 4, 5, 6].map((j) => { const d = j < 3 ? 0 : j === 3 ? 0 : j === 4 ? 1 : 0.003, p = a[j] === undefined ? d : a[j], r = c[j] === undefined ? d : c[j]; return p + (r - p) * t; })); }; const X = []; for (const x of XB) for (const e of [-0.042, -0.015, 0.015, 0.042]) X.push(x + e); return S.concat(X.filter((x) => x * (m || 1) > S[0][0] + 0.004 && x < S[S.length - 1][0] - 0.004 && !S.some((s) => Math.abs(s[0] - x) < 0.004)).map(at)).sort((a, c) => a[0] - c[0]); };

    // the front: the lower board, its corner gone; the upper one, split from its left end
    plank(P, 'body', F, by([[-hx, 0.019, 0.187, 0, 0.92], [-0.385, 0.012, 0.188], [-0.18, yb, 0.189, 0, 0.98], [-0.05, 0.013, 0.187], [0.1, yb, 0.189, 0, 1.03], [0.2, 0.012, 0.188], [0.286, 0.012, 0.188, 0, 0.98], [0.296, 0.02, 0.188, 0, 0.98], [0.318, 0.025, 0.188], [0.33, 0.054, 0.188, -0.001], [0.359, 0.062, 0.187, -0.002, 0.96], [0.371, 0.092, 0.187, -0.003, 0.92], [0.39, 0.098, 0.186, -0.003, 0.88], [hx, 0.112, 0.185, -0.003, 0.84]]), th, 'old1');
    { const y0 = 0.1945, y1 = hy, o = { span: [y0, y1], u: 0.31, f: 0.4 }, ys = (x) => 0.272 + 0.005 * Math.sin(x * 21) + 0.0022 * Math.sin(x * 67 + 1), g = (x) => 0.0145 * Math.pow(Math.max(0, (-0.09 - x) / 0.32), 0.8), XL = [-hx, -0.37, -0.34, -0.3, -0.225, -0.19, -0.16, -0.125, -0.09], r = (x) => Math.min(0.003, g(x) * 0.6);
      plank(P, 'body', F, by(XL.map((x) => [x, ys(x) + g(x) * 0.45, x < -0.39 ? y1 - 0.004 : y1 - 0.001, 0, 0.98, r(x)]).concat([[0.03, ys(0.03), y1, 0, 1.02, 0], [0.098, ys(0.098), y1 - 0.0005, 0, 1.02, 0], [0.111, ys(0.111), y1 - 0.0065, 0, 1.08, 0], [0.126, ys(0.126), y1 - 0.0135, 0, 1.1, 0], [0.152, ys(0.152), y1 - 0.011, 0, 1.1, 0], [0.17, ys(0.17), y1 - 0.0025, 0, 1.04, 0], [0.19, ys(0.19), y1 - 0.0005, 0, 1, 0], [0.33, ys(0.33), y1 - 0.001, 0, 0.98, 0], [hx, ys(hx), y1 - 0.003, 0, 0.9, 0]])), th, 'old2', o);
      plank(P, 'body', F, by(XL.map((x) => [x, y0, ys(x) - g(x) * 0.55, -0.007 * Math.max(0, (-0.18 - x) / 0.22), 0.96, 0.003, r(x)]).concat([0.03, 0.112, 0.147, 0.33, hx].map((x) => [x, y0, ys(x), 0, x > 0.39 ? 0.9 : 1, 0.003, 0]))), th, 'old2', o); }
    // the back, the ends - boards on end, a notch cut between their feet - and the floor of it
    plank(P, 'body', K, by([[-hx, 0.016, 0.189, 0, 0.9], [-0.1, yb, 0.19], [0.15, 0.013, 0.189], [hx, 0.018, 0.187, 0, 0.88]]), th, 'old2', { f: 0.1 }); plank(P, 'body', K, by([[-hx, 0.197, hy, 0, 0.92], [0, 0.196, hy - 0.001], [hx, 0.198, hy, 0, 0.9]]), th, 'old1', { f: 0.8 });
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      const M = { o: [s * ex, 0, 0], x: [0, 1, 0], y: [0, 0, e], z: [s, 0, 0] }, w = hz - th - 0.001, g = s * e > 0 ? 0.0022 : 0.0005, cr = s > 0 && e > 0 ? 0.012 : 0;
      plank(P, 'body', M, [[0, 0.074 + cr, w - 0.002, 0, 0.7], [0.018, 0.072 + cr, w, 0, 0.78], [0.036, 0.062, w, 0, 0.86], [0.051, 0.042, w], [0.06, 0.018, w], [0.065, g, w], [0.16, g, w, 0, 1.02], [0.25, g + 0.0006, w], [hy - 0.003, g + 0.002, w, 0, 0.96]], th, s * e > 0 ? 'old1' : 'old2', { f: e > 0 ? 0.1 : 0.85 });
    }
    for (const [z, w] of [[-0.107, 0.2], [0.103, 0.206]]) plank(P, 'body', AT.up([0, 0.084, z]), [[-ex + th, -w / 2, w / 2, 0, 0.8], [-0.12, -w / 2 + 0.002, w / 2, 0, 0.9], [0.1, -w / 2, w / 2 - 0.003, 0, 0.9], [ex - th, -w / 2, w / 2, 0, 0.8]], 0.016, z > 0 ? 'old2' : 'old1');
    // a cleat across the split, a crumb of another tree
    P.block('body', 'wood', tilt(AT.front([-0.338, 0.27, hz + 0.0045]), 0, 0.08), 0.033, 0.126, 0.011, ['oak1', 0.1, 0.5], 'oakE', 0.0022, { k: 0.72 }); for (const [x, y] of [[-0.342, 0.316], [-0.3335, 0.226]]) NL('body', V(F, 0.01), x, y, 0.0058);

    // its iron: down the front and back; the left one torn off short, its end sprung, its nail holes left behind
    P.strap('body', I, XB[1], [[hz, hy - 0.003, 0.025], [hz, 0.26, 0.0235], [hz, 0.2, 0.025], [hz, 0.13, 0.0225], [hz, 0.075, 0.0245], [hz, yb + 0.001, 0.021]], Tn, 'strapR', 'rust');
    P.strap('body', I, XB[0], [[hz, hy - 0.003, 0.025], [hz, 0.285, 0.024], [hz + 0.0004, 0.252, 0.025], [hz + 0.0035, 0.238, 0.024], [hz + 0.0095, 0.2265, 0.0205], [hz + 0.0165, 0.2195, 0.0125], [hz + 0.0195, 0.2185, 0.004]], Tn * 0.8, 'strapR', 'rust', { both: true });
    for (const x of XB) P.strap('body', I, x, [[-hz, yb, 0.022], [-hz, 0.13, 0.025], [-hz, 0.24, 0.0235], [-hz, hy - 0.003, 0.025]], Tn, 'strapR', 'rust'); for (const y of [0.318, 0.212, 0.088]) NL('body', V(F, Tn), XB[1], y); NL('body', V(F, Tn), XB[0], 0.312); for (const y of [0.158, 0.076]) hole('body', F, XB[0] + (y > 0.1 ? 0.002 : -0.001), y, 0.0034);
    for (const x of XB) for (const y of [0.29, 0.1]) NL('body', V(K, Tn), -x, y);
    for (const s of [-1, 1]) for (const y of [0.07, 0.166, 0.218, 0.316]) { const x = s * (ex - th / 2), lost = s > 0 && y < 0.13; if (!lost && !(s > 0 && y > 0.3)) NL('body', F, x, y); if (y !== 0.166) NL('body', K, -x, y); }
    // (one nail has worked half way out)
    { const M = tilt(AT.front([ex - th / 2, 0.314, hz - 0.002]), -0.35, 0.2); P.bar('body', I, [on(M, 0, 0, 0), on(M, 0, 0, 0.0145)], 0.0021, 5, 'rust'); NL('body', V(M, 0.014), 0, 0); }
    // where the hasp drops: a scrap of plate hung by its one nail, the staple through it
    { const M = tilt(AT.front([0, 0.289, hz]), 0, -0.09); P.cut('body', I, M, [[-0.026, 0.024], [-0.027, -0.022], [-0.019, -0.027], [0.02, -0.026], [0.027, -0.019], [0.026, 0.012], [0.017, 0.016], [0.015, 0.025]], 0.0022, ['rust', 0.1, 0.5], 'rust'); NL('body', V(M, 0.0022), -0.019, 0.017, 0.0055); hole('body', V(M, 0.0021), 0.019, -0.018, 0.003); P.bar('body', I, [on(M, -0.0075, 0, 0), on(M, -0.0075, 0, 0.0125), on(M, -0.005, 0, 0.016), on(M, 0.005, 0, 0.016), on(M, 0.0075, 0, 0.0125), on(M, 0.0075, 0, 0)], 0.0027, 6, 'rust'); }
    // the rope: a loop through two holes at the right end, slack; at the left a frayed stump in one of them
    { const M = AT.right([ex, 0, 0]), q = []; for (const e of [-1, 1]) { hole('body', V(M, 0.0002), e * 0.062, 0.232, 0.0105); } for (let i = 0; i <= 14; i++) { const t = i / 14 * 2 - 1, d = 1 - t * t; q.push(on(M, t * 0.062 + 0.006 * d * Math.sin(t * 3), 0.232 - 0.061 * Math.pow(d, 0.75), -0.004 + 0.021 * Math.pow(d, 0.5))); } P.bar('body', I, q, 0.0078, 7, 'rope', { side: [0, 1, 0], k: 0.5 }); }
    { const M = AT.left([-ex, 0, 0]); for (const e of [-1, 1]) hole('body', V(M, 0.0002), e * 0.062, 0.232, 0.0105); const q = [[0.062, 0.232, -0.004], [0.061, 0.229, 0.009], [0.058, 0.217, 0.0125], [0.056, 0.2, 0.0115], [0.0555, 0.186, 0.0105]]; P.bar('body', I, q.map((p) => on(M, ...p)), 0.0078, 7, 'rope', { side: [0, 1, 0], k: 0.5 }); for (const [a, c] of [[-0.005, 0.03], [-0.0015, 0.041], [0.0025, 0.034], [0.0055, 0.024]]) P.bar('body', I, [on(M, 0.0555 + a * 0.6, 0.187, 0.0105), on(M, 0.0555 + a * 1.4, 0.187 - c * 0.6, 0.0105 + a * 0.5), on(M, 0.0555 + a * 2.1, 0.187 - c, 0.009)], 0.0019, 4, 'rope', { k: 0.5 }); }

    // ---- the lid: two boards that no longer meet, on a pair of battens; the back one split ----
    const lx = 0.415, lz = 0.25, y0 = hy + 0.002, y1 = y0 + 0.024, U = AT.up([0, y1, 0]), wp = (x) => 0.0085 * Math.pow(Math.max(0, (-0.34 - x) / 0.075), 1.4);
    plank(P, 'lid', U, by([[-lx, -lz + 0.006, -0.022, wp(-lx), 0.9], [-0.4, -lz, -0.0195, wp(-0.4)], [-0.34, -lz, -0.019], [-0.2, -lz + 0.001, -0.017], [-0.07, -lz + 0.004, -0.0165, 0, 1.06], [0.07, -lz + 0.0045, -0.0165, 0, 1.06], [0.144, -lz + 0.001, -0.017], [0.16, -lz + 0.0055, -0.017, 0, 1.04], [0.174, -lz + 0.0145, -0.017, 0, 1.08], [0.202, -lz + 0.012, -0.017, 0, 1.08], [0.218, -lz + 0.002, -0.017, 0, 1.04], [0.316, -lz, -0.017], [0.33, -lz + 0.009, -0.017, 0, 1.04], [0.357, -lz + 0.014, -0.017, 0, 1.06], [0.374, -lz + 0.046, -0.0175, 0, 1.06], [0.4, -lz + 0.054, -0.018, 0, 1], [lx, -lz + 0.079, -0.02, 0, 0.9]]), 0.024, 'old1', { r: 0.0042, f: 0.3 });
    { const o = { span: [-0.0115, lz], u: 0.77, f: 0.2, r: 0.0035 }, ys = (x) => 0.128 + 0.004 * Math.sin(x * 19 + 2) + 0.0018 * Math.sin(x * 71), g = (x) => 0.0095 * Math.pow(Math.max(0, (x - 0.06) / 0.355), 0.75), r = (x) => Math.min(0.003, g(x) * 0.6), XR = [0.06, 0.1, 0.15, 0.2, 0.33, 0.38, lx], w2 = (x) => wp(x) * 0.6;
      plank(P, 'lid', U, by([-lx, -0.39, -0.34, -0.18, -0.05].map((x) => [x, -0.0115, ys(x), w2(x), 0.96, 0.0035, 0]).concat(XR.map((x) => [x, -0.0115, ys(x) - g(x) / 2, 0, x > 0.39 ? 0.88 : 1, 0.0035, r(x)]))), 0.024, 'old2', o); plank(P, 'lid', U, by([-lx, -0.39, -0.34, -0.18, -0.05].map((x) => [x, ys(x), lz, w2(x), 0.96, 0, 0.0035]).concat(XR.map((x) => [x, ys(x) + g(x) / 2, lz, 0, x > 0.39 ? 0.88 : 1, r(x), 0.0035]))), 0.024, 'old2', o); }
    for (const s of [-1, 1]) P.block('lid', 'wood', AT.right([s * 0.318, y0 - 0.0085, 0]), 0.414, 0.017, 0.036, ['old2', 0.1, 0.4], ['old2', 0.4, 0.5], 0.002, { k: 0.8, n: 3 });
    for (const s of [-1, 1]) for (const z of [0.2, 0.062, -0.05, -0.17]) if (!(s < 0 && z === 0.062)) NL('lid', U, s * 0.318 + z * 0.02, -z); else hole('lid', U, s * 0.318, -z, 0.0034);
    XB.forEach((x, i) => { const q = [[-lz - 0.0003, y0 + 0.001, 0.025], [-lz - 0.0003, y1 - 0.0035, 0.025], [-lz + 0.0035, y1 + 0.0002, 0.025], [-0.12, y1 + 0.0002, 0.0235], [0.02, y1 + 0.0002, 0.025], [0.14, y1 + 0.0002, 0.0225], [lz - 0.006, y1 + 0.0002, 0.025]].concat(i ? [[lz - 0.0008, y1 - 0.0035, 0.024], [lz - 0.0005, y0 + 0.004, 0.022]] : []); P.strap('lid', I, x, q, Tn, 'strapR', 'rust'); for (const z of [0.215, 0.07, -0.06, -0.21]) NL('lid', V(U, Tn), x, -z); P.bar('lid', I, [[x - 0.0155, hy, -lz - 0.004], [x + 0.0155, hy, -lz - 0.004]], 0.0056, 7, 'rust'); });
    P.cut('lid', I, AT.front([0, y0 + 0.012, lz - 0.0042]), [[-0.024, 0.0085], [-0.024, -0.0085], [0.023, -0.0085], [0.024, 0.007]], 0.002, ['rust', 0.2, 0.3], 'rust');
    P.bar('hasp', I, [[-0.018, 0, 0], [0.018, 0, 0]], 0.0046, 7, 'rust'); P.strap('hasp', I, 0, [[-0.001, -0.002, 0.026], [-0.0025, -0.02, 0.027], [-0.0045, -0.04, 0.0255], [-0.0045, -0.068, 0.0265], [-0.0045, -0.075, 0.019], [-0.004, -0.08, 0.0085]], 0.0028, 'strapR', 'rust', { both: true }); P.cut('hasp', I, AT.front([0, -0.055, -0.0016]), [[-0.0095, -0.0042], [0.0095, -0.0042], [0.0095, 0.0042], [-0.0095, 0.0042]], 0.0004, 'plate', 'plate', { k: 0.04 });

    P.block('olBody', 'x', AT.front([0, (yb + hy) / 2, 0]), hx * 2, hy - yb, hz * 2, 'x', 'x', 0.004); for (const s of [-1, 1]) P.block('olBody', 'x', AT.front([s * (ex - th / 2), 0.04, 0]), th, 0.08, hz * 2 - 0.04, 'x', 'x', 0.003); P.block('olLid', 'x', AT.front([0, (y0 + y1) / 2, 0]), lx * 2, 0.026, lz * 2, 'x', 'x', 0.004);
    // what the rust has run into, and the wet of the ground
    const stain = (part, x, y, z) => { let s = 0; const f = part === 'lid' || Math.abs(z) > hz - th - 0.001; if (f && Math.abs(x) < hx) XB.forEach((b, i) => { s = Math.max(s, (1 - Math.abs(x - b) / 0.042) * (part === 'body' && z > 0 && !i && y < 0.24 ? 0.95 : 0.7)); }); const w = part === 'body' ? Math.max(0, 1 - y / 0.13) * 0.5 : 0; return [(1 - 0.34 * s) * (1 - 0.75 * w), (1 - 0.56 * s) * (1 - 0.66 * w), (1 - 0.7 * s) * (1 - 0.68 * w)]; };
    return { S: P.S, hz: lz + 0.0045, hasp: [0, y0 + 0.012, lz + 0.0035], swing: 1.62, heft: [0.24, 0.1, 0.02], loose: 0.012, stain };
  }

  // ---- the fine one: a travelling chest of old oak. Boards with a joint to be seen between them, dovetailed at the corners; thin straps of
  // wrought iron drawn out to a leaf at their ends, a nail through every board; a coopered lid ----
  function fine(C) {
    const P = kit(17), W = 'wood', I = 'iron', hx = 0.53, hz = 0.295, hy = C.hy, th = 0.024, yb = 0.026, U0 = AT.up([0, 0, 0]), X4 = [-0.405, -0.155, 0.155, 0.405], NL = (part, M, x, y, r, h) => P.stud(part, I, M, x, y, r || 0.0062, h || 0.0042, 9, 'plate', 'steel');
    for (const x of [-0.37, 0.37]) P.block('body', W, AT.front([x, 0.018, 0]), 0.075, 0.036, hz * 2 + 0.02, 'oak3', 'oakE', 0.003, { k: 0.8 });
    // the boards: three to a side, those of the ends let in between the long ones
    const HB = [0.157, 0.146, 0.135], TI = [[0.94, 1.06, 0.9], [1, 0.88, 1.05], [0.92, 1.04, 0.97], [1.03, 0.93, 0.9]], BD = ['oak1', 'oak2', 'oak3'], ST = [].concat(...X4.map((x) => [[x - 0.04, 1], [x - 0.018, 0.52], [x + 0.018, 0.52], [x + 0.04, 1]])), SL = ST.slice(0, 8).concat([[-0.09, 1], [-0.058, 0.55], [0.058, 0.55], [0.09, 1]], ST.slice(8)); let y = yb;
    for (let i = 0; i < 3; i++) {
      const h = HB[i], c = y + h / 2; y += h + 0.003;
      P.block('body', W, AT.front([0, c, hz - th / 2]), hx * 2, h, th, BD[[2, 0, 1][i]], 'oakE', 0.0026, { whole: true, at: i === 2 ? SL : ST, k: TI[0][i] }); P.block('body', W, AT.back([0, c, -hz + th / 2]), hx * 2, h, th, BD[[1, 2, 0][i]], 'oakE', 0.0026, { whole: true, at: ST, k: TI[1][i] });
      for (const s of [-1, 1]) {
        P.block('body', W, AT[s > 0 ? 'right' : 'left']([s * (hx - th / 2), c, 0]), (hz - th) * 2, h, th, BD[[0, 1, 2][i]], 'oakE', 0.0022, { whole: true, n: 4, k: TI[s > 0 ? 2 : 3][i] });
        const E = AT[s > 0 ? 'right' : 'left']([s * (hx + 0.0004), c, 0]); for (const e of [-1, 1]) P.rect('body', W, Object.assign({}, E, { o: on(E, e * (hz - th / 2), 0) }), th - 0.004, h - 0.004, ['end', 0, 0.45], { turn: true, cut: [0, 0.5, 1] });
        // the tails, their ends to the front
        for (let j = 0; j < 3; j++) { const F = AT.front([s * hx, c + (j - 1) * h / 3.1, hz]), a = h * 0.115, b = h * 0.07; P.cut('body', W, F, s > 0 ? [[-0.024, -b], [-0.001, -a], [-0.001, a], [-0.024, b]] : [[0.001, -a], [0.024, -b], [0.024, b], [0.001, a]], 0.0007, 'end', 'end', { turn: true }); }
      }
    }
    // a skirting round its foot; the lining, of plain linen
    P.mould('body', W, U0, hx, hz, [[0, yb - 0.002], [0.016, yb - 0.002], [0.016, yb + 0.05], [0.0115, yb + 0.058], [0, yb + 0.063]], [['oak3', 0.05, 0.12], ['oak2', 0.2, 0.5], 'oakE', ['oak2', 0.55, 0.6]]);
    const ix = hx - th - 0.0015, iz = hz - th - 0.0015, yl = hy - 0.036, y1 = 0.075; for (const [f, o, w] of [['back', [0, (yl + y1) / 2, iz], ix * 2], ['front', [0, (yl + y1) / 2, -iz], ix * 2], ['left', [ix, (yl + y1) / 2, 0], iz * 2], ['right', [-ix, (yl + y1) / 2, 0], iz * 2]]) { P.rect('body', W, AT[f](o), w, yl - y1, 'linen'); P.rect('body', W, AT[f]([o[0] * 0.998, yl, o[2] * 0.997]), w, 0.012, ['oakE'], { one: true, k: 0.6, cut: [0, 0.5, 1] }); }
    P.rect('body', W, AT.up([0, y1, 0]), ix * 2, iz * 2, 'linen');

    // straps down the front and the back, drawn out to a leaf
    const leaf = [[0.036, 0.036], [0.044, 0.026], [0.05, 0.02], [0.057, 0.0235], [0.066, 0.032], [0.074, 0.035], [0.083, 0.031], [0.093, 0.02], [0.103, 0.004]], T = 0.0036, y2 = yb + 0.172;
    for (const x of X4) {
      const f = [[hz, hy - 0.007, 0.036], [hz, y2 + 0.06, 0.036]].concat(leaf.map(([d, w]) => [hz, y2 - d, w])); P.strap('body', I, x, f, T, 'strap', 'edge'); P.strap('body', I, x, f.map(([z, yy, w]) => [-z, yy, w]).reverse(), T, 'strap', 'edge');
      const M = AT.front([x, 0, hz + T]); for (const yy of [0.437, 0.366, 0.292, 0.212, y2 - 0.074]) NL('body', M, 0, yy);
    }
    // on the ends two short ones, and the handle between them: a strap of leather through two eyes
    for (const s of [-1, 1]) {
      const M = AT[s > 0 ? 'right' : 'left']([s * hx, 0, 0]), M1 = AT[s > 0 ? 'right' : 'left']([s * (hx + 0.0035), 0, 0]);
      for (const e of [-1, 1]) { const x = e * 0.196, o = [[x - 0.016, hy - 0.007]].concat(leaf.map(([d, w]) => [x - w / 2 * 0.89, y2 - d]), leaf.slice().reverse().map(([d, w]) => [x + w / 2 * 0.89, y2 - d]), [[x + 0.016, hy - 0.007]]); P.cut('body', I, M, o, 0.0035, 'strap', 'edge', { turn: true }); for (const yy of [0.437, 0.345, 0.25, y2 - 0.074]) NL('body', M1, x, yy); }
      for (const e of [-1, 1]) { P.stud('body', I, M, e * 0.082, 0.365, 0.024, 0.0062, 14, 'plate', 'plate'); P.ring('body', I, { o: on(M, e * 0.082, 0.362, 0.016), x: M.z, y: M.y, z: M.x }, 0.0115, 0.0036, 6, 12, 'steel'); }
      const q = []; for (let i = 0; i <= 12; i++) { const t = i / 12 * 2 - 1, d = 1 - t * t; q.push([...on(M, t * 0.092, 0.362 - 0.052 * Math.pow(d, 0.8) + (Math.abs(t) > 0.9 ? -0.002 : 0), 0.017 + 0.011 * d), Math.abs(t) > 0.8 ? 0.0105 : 0.0125 + 0.0015 * d]); } P.bar('body', I, q, 0.012, 8, 'leather', { flat: 0.42, side: [0, 1, 0] });
    }
    // shoes on the corners of the skirting
    for (const sx of [-1, 1]) for (const [f, o, m] of [['front', [sx * (hx + 0.016), yb, hz + 0.016], sx], [sx > 0 ? 'right' : 'left', [sx * (hx + 0.016), yb, hz + 0.016], 1], [sx > 0 ? 'right' : 'left', [sx * (hx + 0.016), yb, -hz - 0.016], -1], ['back', [sx * (hx + 0.016), yb, -hz - 0.016], -sx]]) {
      const k = f === 'front' ? -m : f === 'back' ? -m : sx > 0 ? (m > 0 ? 1 : -1) : (m > 0 ? -1 : 1), q = [[-0.002, 0], [0.098, 0], [0.09, 0.012], [0.078, 0.017], [0.07, 0.026], [0.054, 0.029], [0.044, 0.04], [0.03, 0.049], [-0.002, 0.05]].map(([a, b]) => [a * k, b]); P.cut('body', I, AT[f](o), q, 0.0026, 'plate', 'edge');
      const M = AT[f](on(AT[f](o), 0, 0, 0.0026)); NL('body', M, k * 0.018, 0.034, 0.0045, 0.003); NL('body', M, k * 0.018, 0.012, 0.0045, 0.003); NL('body', M, k * 0.066, 0.012, 0.0045, 0.003);
    }
    // the lock: a plate cut to a shape and a smaller one on it; a key's hole, the staple the hasp drops over
    { const O = [[0.056, 0.076], [0.062, 0.068], [0.058, 0.052], [0.049, 0.043], [0.05, 0.032], [0.06, 0.02], [0.064, 0.002], [0.058, -0.018], [0.046, -0.029], [0.042, -0.042], [0.034, -0.054], [0.021, -0.058], [0.013, -0.066], [0.01, -0.078], [0, -0.09]], full = O.concat(O.slice(0, -1).reverse().map(([a, b]) => [-a, b])).reverse(), M = AT.front([0, hy - 0.085, hz]);
      P.cut('body', I, M, full, 0.0032, 'plate', 'edge', { turn: true }); P.cut('body', I, Object.assign({}, M, { o: on(M, 0, 0.002, 0.0032) }), full.map(([a, b]) => [a * 0.77, b * 0.8]), 0.0024, 'plate', 'edge', { k: 0.86 });
      const M2 = Object.assign({}, M, { o: on(M, 0, 0, 0.0032) }), M3 = Object.assign({}, M, { o: on(M, 0, -0.028, 0.0056) }); for (const [a, b] of [[-0.051, 0.066], [0.051, 0.066], [-0.0565, 0.002], [0.0565, 0.002], [-0.036, -0.047], [0.036, -0.047]]) NL('body', M2, a, b, 0.0042, 0.0034);
      P.ring('body', I, M3, 0.0105, 0.002, 5, 16, 'edge'); P.cut('body', I, M3, [[0.004, 0], [0.0052, 0.0045], [0.0036, 0.008], [0, 0.009], [-0.0036, 0.008], [-0.0052, 0.0045], [-0.004, 0], [-0.0044, -0.011], [0.0044, -0.011]], 0.0005, 'plate', 'plate', { k: 0.03 });
      P.bar('body', I, [[-0.0085, hy - 0.066, hz + 0.004], [-0.0085, hy - 0.066, hz + 0.017], [-0.006, hy - 0.066, hz + 0.021], [0.006, hy - 0.066, hz + 0.021], [0.0085, hy - 0.066, hz + 0.017], [0.0085, hy - 0.066, hz + 0.004]], 0.0034, 6, 'steel'); }

    // the lid: a rail round it, seven staves over two half round ends
    const lx = hx + 0.009, lz = hz + 0.005, r0 = hy + 0.004, r1 = hy + 0.05, rise = hy + 0.2 - r1, R = (lz * lz + rise * rise) / (2 * rise), A = Math.asin(lz / R), cy = r1 + rise - R, n = 7, pt = (i, q) => { const a = -A + 2 * A * i / n; return [Math.sin(a) * (R + (q || 0)), cy + Math.cos(a) * (R + (q || 0))]; };
    P.block('lid', W, AT.front([0, (r0 + r1) / 2, lz - 0.012]), lx * 2, r1 - r0 - 0.001, 0.024, 'oak2', 'oakE', 0.0028, { at: ST, k: 0.96 }); P.block('lid', W, AT.back([0, (r0 + r1) / 2, -lz + 0.012]), lx * 2, r1 - r0 - 0.001, 0.024, 'oak3', 'oakE', 0.0028, { n: 4, k: 0.96 });
    const SM = []; for (let i = 0; i < n; i++) { const a = pt(i), b = pt(i + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]), nz = (a[1] - b[1]) / l, ny = (b[0] - a[0]) / l, M = { o: [0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2], x: [1, 0, 0], y: [0, nz, -ny], z: [0, ny, nz] }; SM.push(M); P.block('lid', W, Object.assign({}, M, { o: on(M, 0, 0, -0.009) }), lx * 2, l - 0.0022, 0.018, BD[[0, 2, 1, 0, 2, 1, 0][i]], 'oakE', 0.0026, { whole: true, at: ST, k: [0.95, 1.04, 0.9, 1.02, 0.93, 1.05, 0.96][i], end: 'end' }); }
    for (const s of [-1, 1]) { const M = AT[s > 0 ? 'right' : 'left']([s * (lx - 0.03), 0, 0]), q = [[lz - 0.024, r0], [lz - 0.024, r1]]; for (let i = n; i >= 0; i--) { const p = pt(i, -0.014); q.push([Math.max(-lz + 0.024, Math.min(lz - 0.024, p[0])), p[1]]); } q.push([-lz + 0.024, r1], [-lz + 0.024, r0]); P.cut('lid', W, M, s > 0 ? q.map(([a, b]) => [-a, b]).reverse() : q, 0.024, 'oak1', 'oakE', { both: true, k: 0.92 }); }
    // iron: a thin band round the rail's foot, the straps over the staves, plates on the corners
    P.mould('lid', I, U0, lx, lz, [[0.0005, r0 - 0.0005], [0.0028, r0], [0.0028, r0 + 0.0125], [0.0008, r0 + 0.0145]], ['strap', ['strap', 0.2, 0.45], 'edge']);
    for (const x of X4) {
      const q = [[-lz - 0.0025, r0 - 0.001, 0.036], [-lz - 0.0004, r0 + 0.016, 0.036], [-lz - 0.0004, r1 - 0.002, 0.036]]; for (let i = 1; i < n; i++) q.push([...pt(i, 0.0006), 0.036]); q.push([lz + 0.0004, r1 - 0.002, 0.036], [lz + 0.0004, r0 + 0.016, 0.036], [lz + 0.0025, r0 - 0.001, 0.036]); P.strap('lid', I, x, q, T, 'strap', 'edge');
      for (const M of SM) NL('lid', Object.assign({}, M, { o: on(M, x, 0, T + 0.0006) }), 0, 0); NL('lid', AT.front([x, 0, lz + T]), 0, r0 + 0.028);
      P.bar('lid', I, [[x - 0.02, hy + 0.002, -lz - 0.006], [x + 0.02, hy + 0.002, -lz - 0.006]], 0.0075, 8, 'plate');
    }
    for (const sx of [-1, 1]) for (const [f, sz] of [['front', 1], ['end', 1], ['end', -1]]) { const e = f === 'end', F = e ? (sx > 0 ? 'right' : 'left') : 'front', M = AT[F](e ? [sx * (lx - (e ? 0.0062 : 0)), 0, sz * lz] : [sx * lx, 0, lz]), k = e ? sx * sz : -sx; if (e) { const N = AT[F]([sx * lx, 0, sz * lz]); P.cut('lid', I, N, [[-0.001, r0 + 0.0145], [0.026, r0 + 0.0145], [0.026, r1 - 0.004], [-0.001, r1 - 0.004]].map(([a, b]) => [a * k, b]), 0.0024, 'plate', 'edge'); continue; } P.cut('lid', I, M, [[-0.001, r0 + 0.0145], [0.072, r0 + 0.0145], [0.066, r0 + 0.026], [0.052, r0 + 0.03], [0.044, r0 + 0.038], [-0.001, r1 - 0.004]].map(([a, b]) => [a * k, b]), 0.0024, 'plate', 'edge'); NL('lid', AT[F](on(M, 0, 0, 0.0024)), k * 0.016, r0 + 0.028, 0.0045, 0.003); }
    // the hasp: hung from the rail, bent in to lie on the lock
    P.strap('hasp', I, 0, [[-0.004, 0.03, 0.04], [-0.004, -0.018, 0.04], [-0.0065, -0.03, 0.036], [-0.0065, -0.052, 0.034], [-0.0065, -0.09, 0.034], [-0.0065, -0.1, 0.026], [-0.0065, -0.108, 0.014]], 0.004, 'strap', 'edge', { both: true });
    P.cut('hasp', I, AT.front([0, -0.0685, -0.0024]), [[-0.013, -0.007], [0.013, -0.007], [0.013, 0.007], [-0.013, 0.007]], 0.0005, 'plate', 'plate', { k: 0.05 }); for (const yy of [0.018, -0.006]) NL('hasp', AT.front([0, yy, 0]), 0, 0, 0.005, 0.0036);

    const E = (part, w, h, d, at) => P.block(part, 'x', AT.front(at), w, h, d, 'x', 'x', 0.01); P.mould('olBody', 'x', U0, hx, hz, [[0.016, yb], [0.016, yb + 0.05], [0.001, yb + 0.063], [0.001, hy]], 'x', { cut: [0, 1] }); P.rect('olBody', 'x', AT.down([0, yb, 0]), (hx + 0.016) * 2, (hz + 0.016) * 2, 'x', { one: true, cut: [0, 1] }); for (const x of [-0.37, 0.37]) E('olBody', 0.072, yb, hz * 2 + 0.016, [x, yb / 2, 0]);
    { const q = [[-lz, r0]]; for (let i = 0; i <= n; i++) q.push(pt(i, 0.002)); q.push([lz, r0]); P.cut('olLid', 'x', AT.left([lx, 0, 0]), q, lx * 2, 'x', 'x', { both: true }); }
    return { S: P.S, hz: lz + 0.005, hasp: [0, hy + 0.002, hz + 0.0135], swing: 1.62, heft: [0.3, 0.075, 0.011] };
  }


  // a section drawn stretch by stretch: from (out, up), to the next point wearing a band, or along a curve in n steps. Plain stuff takes as
  // much of its band as the stretch is long (its grain the same size everywhere)
  const PLAIN = { stone: 1, steel: 1 };
  const sec = (d, e, sh) => {
    const S = { p: [[d, e]], s: [], fit(name, l) { if (!PLAIN[name]) return [0, 1, 1]; const k = l / SH[sh][name].w; if (k >= 1) return [0, 1, 1 / k]; const f = ((S.s.length * 0.37 + 0.13) % 1) * (1 - k); return [f, f + k, 1]; } };
    S.to = (d1, e1, name) => { const a = S.p[S.p.length - 1], f = S.fit(name, Math.hypot(d1 - a[0], e1 - a[1])); S.p.push([d1, e1]); S.s.push(name ? [name, f[0], f[1], f[2]] : null); return S; };
    S.arc = (kind, d1, e1, n, name, k) => { const a = S.p[S.p.length - 1], q = curve(kind, a, [d1, e1], n); let l = 0; for (let i = 0; i < n; i++) l += Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]); const f = S.fit(name, l); let r = 0; for (let i = 0; i < n; i++) { const m = Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]); S.p.push(q[i + 1]); S.s.push([name, f[0] + (f[1] - f[0]) * r / l, f[0] + (f[1] - f[0]) * (r + m) / l, k || f[2]]); r += m; } return S; };
    return S;
  };
  const line = (P, S) => (part, sh, M, a, b, o) => P.mould(part, sh, M, a, b, S.p, S.s, o);
  const UP = AT.up([0, 0, 0]), V = (M, z) => Object.assign({}, M, { o: add(M.o, M.z, z) }), to = (M, x, y, z) => Object.assign({}, M, { o: on(M, x, y, z) });
  const KEY = [[0.0046, 0.0008], [0.0062, 0.005], [0.0044, 0.0092], [0, 0.0108], [-0.0044, 0.0092], [-0.0062, 0.005], [-0.0046, 0.0008], [-0.0052, -0.0125], [0.0052, -0.0125]];

  // cloth over something soft: w x h on the plane M, nx by ny, as high at (u, v) as f says
  const pad = (P, part, sh, M, w, h, nx, ny, f, b) => {
    const B = P.bag(part, sh), q = P.band(sh, b), u0 = P.rnd(), N = [], at = (i, j) => on(M, (i / nx - 0.5) * w, (j / ny - 0.5) * h, f(i / nx, j / ny)); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const d = 0.01, u = i / nx, v = j / ny; N.push(way(M, -(f(u + d, v) - f(u - d, v)) / (2 * d * w), -(f(u, v + d) - f(u, v - d)) / (2 * d * h), 1)); }
    const uv = (i, j) => { const t = (j / ny * h / q.w) % 2; return [u0 + i / nx * w / q.um, q.v0 + (q.v1 - q.v0) * (t > 1 ? 2 - t : t)]; }; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const K = (a, c) => N[c * (nx + 1) + a]; P.quad(B, [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], [K(i, j), K(i + 1, j), K(i + 1, j + 1), K(i, j + 1)], [uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), uv(i, j + 1)]); }
  };

  // ---- a stone in its setting ----
  // a moulding round an oval rx x ry on the plane M: prof [out from it, up, bent smoothly here], from the outside in; m sides
  const oval = (P, part, sh, M, rx, ry, prof, m, segs) => {
    const B = P.bag(part, sh), n = prof.length - 1, u0 = P.rnd(), each = Array.isArray(segs) && typeof segs[1] !== 'number', nr = []; for (let i = 0; i < n; i++) { const d = prof[i + 1][0] - prof[i][0], e = prof[i + 1][1] - prof[i][1], l = Math.sqrt(d * d + e * e) || 1; nr.push([e / l, -d / l]); }
    const vn = (i, j) => { if (!prof[j][2]) return nr[i]; const q = nr[Math.max(0, j - 1)], r = nr[Math.min(n - 1, j)], x = q[0] + r[0], y = q[1] + r[1], l = Math.sqrt(x * x + y * y) || 1; return [x / l, y / l]; };
    for (let i = 0; i < n; i++) {
      const sg = each ? segs[i] : segs, q = P.band(sh, sg), N0 = vn(i, i), N1 = vn(i, i + 1), at = (j, k) => { const a = k / m * TAU; return on(M, Math.cos(a) * (rx + prof[j][0]), Math.sin(a) * (ry + prof[j][0]), prof[j][1]); };
      const nn = (N, j, k) => { const a = k / m * TAU, x = Math.cos(a) * (ry + prof[j][0]), y = Math.sin(a) * (rx + prof[j][0]), l = Math.sqrt(x * x + y * y); return way(M, x / l * N[0], y / l * N[0], N[1]); }, u = (k) => u0 + k / m * TAU * (rx + ry) / 2 / q.um;
      for (let k = 0; k < m; k++) P.quad(B, [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)], [nn(N0, i, k), nn(N0, i, k + 1), nn(N1, i + 1, k + 1), nn(N1, i + 1, k)], [[u(k), q.v0], [u(k + 1), q.v0], [u(k + 1), q.v1], [u(k), q.v1]]);
    }
  };
  // the stone itself, h high from the plane at its rim (its colour says which way it faces: stone())
  const gem = (P, part, sh, M, rx, ry, h, m, r, lit) => {
    const B = P.bag(part, sh), at = (j, k) => { const b = j / r * PI / 2, a = k / m * TAU, c = Math.cos(b), s = Math.sin(b), n = [Math.cos(a) * c / rx, Math.sin(a) * c / ry, s / h], l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]); return [on(M, Math.cos(a) * c * rx, Math.sin(a) * c * ry, s * h), way(M, n[0] / l, n[1] / l, n[2] / l), [0.5 + Math.cos(a) * c / 2, 0.5 + Math.sin(a) * c / 2]]; };
    for (let j = 0; j < r; j++) for (let k = 0; k < m; k++) { const q = [at(j, k), at(j, k + 1), at(j + 1, k + 1), at(j + 1, k)], n0 = B.P.length; P.quad(B, q.map((e) => e[0]), q.map((e) => e[1]), q.map((e) => e[2])); (B.A = B.A || []); for (let i = n0; i < B.P.length; i += 3) B.A.push(M.z[0] * lit, M.z[1] * lit, M.z[2] * lit); }
  };
  // a small nail's round head: a dome in two steps
  const nail = (P, part, sh, M, x, y, r, h, m, b) => {
    const B = P.bag(part, sh), q = P.band(sh, b), u0 = P.rnd(), v = (q.v0 + q.v1) / 2, R = [[1, 0, 0.3], [0.74, 0.68, 0.72], [0, 1, 1]], at = (i, j) => { const a = i / m * TAU; return on(M, x + Math.cos(a) * r * R[j][0], y + Math.sin(a) * r * R[j][0], h * R[j][1]); }, nn = (i, j) => { const a = i / m * TAU, c = R[j][2], l = Math.sqrt(1 - c * c); return way(M, Math.cos(a) * l, Math.sin(a) * l, c); };
    for (let j = 0; j < 2; j++) for (let i = 0; i < m; i++) P.quad(B, [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], [nn(i, j), nn(i + 1, j), nn(i + 1, j + 1), nn(i, j + 1)], [[u0, v], [u0 + 0.002, v], [u0 + 0.002, v], [u0, v]]);
  };
  // a stone in a collar, on a foot with a cord of wire round it; claws over it if it is a great one
  const setting = (P, part, sh, gs, M, rx, ry, h, b, o) => {
    const k = o.k || 1, m = o.m; oval(P, part, sh, M, rx, ry, [[0.0165 * k, 0], [0.0165 * k, 0.003 * k], [0.0148 * k, 0.0042 * k], [0.0136 * k, 0.0042 * k], [0.0125 * k, 0.0066 * k, 1], [0.0092 * k, 0.0078 * k, 1], [0.0062 * k, 0.0064 * k, 1], [0.0052 * k, 0.0042 * k], [0.0036 * k, 0.0042 * k], [0.003 * k, 0.0125 * k], [0.0016 * k, 0.0142 * k, 1], [-0.0018 * k, 0.0134 * k]].filter((_, i) => m > 16 || ![2, 6].includes(i)), m, m > 16 ? [b.edge, b.edge, b.plate, b.c0, b.c1, b.c2, b.plate, b.plate, b.plate, b.edge, b.edge] : [b.edge, b.plate, b.c0, b.c1, b.plate, b.plate, b.plate, b.edge, b.edge]);
    gem(P, part, gs, V(M, 0.009 * k), rx * 1.01, ry * 1.01, h, m, m > 16 ? (o.r || 6) : 4, m > 16 ? 1 : 2);
    if (o.claws) for (const [cx, cy] of [[0.72, 0.7], [-0.72, 0.7], [0.72, -0.7], [-0.72, -0.7]]) { const p = (d, z, w) => [...on(M, cx * (rx + d), cy * (ry + d), z), w]; P.bar(part, sh, [p(0.0075 * k, 0.004 * k, 0.0042 * k), p(0.0052 * k, 0.0135 * k, 0.0036 * k), p(-0.0015 * k, 0.0195 * k, 0.0032 * k), p(-0.0088 * k, 0.0226 * k, 0.0018 * k)], 0.004 * k, o.claws, b.edge); }
  };

  // ---- the ornate one: a chest as any other, but tall. Polished boards under straps and corners of metal, on a plinth with feet; a round lid;
  // a great stone in the plate of its lock, small ones where the straps are crossed ----
  function ornate(C) {
    const P = kit(41), s = 'orn', g = 'gem', hx = 0.42, hz = 0.262, hy = C.hy, th = 0.024, yp = 0.137, k2 = (n, a, b) => [n, a || 0, b === undefined ? 1 : b, 2], ST = k2('strap'), PL = k2('plate'), ED = k2('edge'), CD = k2('cord'), BD = ['w1', 'w2', 'w3'], T = 0.0045, XS = [-0.235, 0.235], YB = 0.451, EN = (k) => (k > 0 ? 'right' : 'left');
    const GB = { edge: ED, plate: PL, c0: k2('cord', 0, 0.3), c1: k2('cord', 0.3, 0.7), c2: k2('cord', 0.7, 1) }, NL = (part, M, x, y, r, h) => nail(P, part, s, M, x, y, r || 0.0058, h || 0.0046, 7, ED);
    // the boards, five to a side; darker by the iron that lies on them
    const TI = [[0.93, 1.04, 0.95, 1.06, 0.97], [1, 0.92, 1.05, 0.95, 1.02], [0.96, 1.05, 0.92, 1.02, 0.95], [1.03, 0.95, 1, 0.92, 1.04]], AT1 = [].concat([[-0.372, 0.5], [-0.35, 1]], ...XS.map((x) => [[x - 0.046, 1], [x - 0.024, 0.5], [x + 0.024, 0.5], [x + 0.046, 1]]), [[0.35, 1], [0.372, 0.5]]), h0 = (hy - yp) / 5;
    for (let i = 0; i < 5; i++) {
      const c = yp + h0 * (i + 0.5), h = h0 - 0.0016, B = (f, o, w, k, a) => P.block('body', s, AT[f](o), w, h, th, BD[(i * 2 + k) % 3], 'wE', 0.0015, Object.assign({ whole: true, k: TI[k][i] }, a));
      B('front', [0, c, hz - th / 2], hx * 2, 0, { at: AT1 }); B('back', [0, c, -hz + th / 2], hx * 2, 1, { n: 4 }); for (const k of [-1, 1]) B(EN(k), [k * (hx - th / 2), c, 0], (hz - th) * 2, k > 0 ? 2 : 3, { at: [[-0.19, 0.5], [-0.165, 1], [0.165, 1], [0.19, 0.5]] });
    }
    // the plinth and its feet
    P.mould('body', s, UP, hx, hz, [[-0.02, 0.05], [0.027, 0.05], [0.027, 0.102], [0.0235, 0.106]].concat(curve('ogee', [0.0225, 0.107], [0.01, 0.128], 4), [[0.01, 0.129], [0.01, 0.1355], [-0.001, yp + 0.0008]]), [['w2', 0.1, 0.4], ['w1', 0.25, 0.58], 'wE'].concat([['w1', 0.58, 0.6]], P.spread('w3', 4, 0.4, 0.62), [['wE', 0, 0.3], ED, ED]), { cut: [0, 0.05, 0.25, 0.75, 0.95, 1] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const o = [sx * (hx - 0.022), 0, sz * (hz - 0.022)]; P.block('body', s, AT.front([o[0], 0.0255, o[2]]), 0.088, 0.051, 0.088, PL, ED, 0.004); }
    // metal: a belt under two straps, front and back; corners from top to bottom; a rim. A shoe on every corner of the plinth
    P.mould('body', s, UP, hx, hz, [[0, YB - 0.0195], [0.0026, YB - 0.018], [0.0026, YB + 0.018], [0, YB + 0.0195]], [ED, ST, ED], { cut: [0, 0.12, 0.5, 0.88, 1] });
    for (const x of XS) for (const k of [-1, 1]) P.strap('body', s, x, [[k * hz, yp - 0.004, 0.048], [k * hz, 0.31, 0.048], [k * hz, 0.6, 0.048], [k * hz, 0.76, 0.048], [k * hz, 0.888, 0.048]], T, ST, ED, { up: k > 0 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const h = hy - 0.03 - yp, c = yp + h / 2, o = { whole: true, flat: true, n: 3 }; P.block('body', s, AT[sz > 0 ? 'front' : 'back']([sx * (hx + 0.004 - 0.024), c, sz * (hz + 0.002)]), 0.048, h, 0.004, ST, ED, 0.0014, o); P.block('body', s, AT[EN(sx)]([sx * (hx + 0.002), c, sz * (hz + 0.004 - 0.024)]), 0.048, h, 0.004, ST, ED, 0.0014, o);
      for (const y of [0.18, 0.315, 0.58, 0.72, 0.855]) { if (sz > 0) NL('body', AT.front([sx * (hx - 0.02), y, hz + 0.004]), 0, 0); if (y !== 0.315) NL('body', AT[EN(sx)]([sx * (hx + 0.004), y, sz * (hz - 0.02)]), 0, 0); }
      const L1 = [[-0.0025, 0.0515], [0.092, 0.0515], [0.09, 0.062], [0.081, 0.069], [0.074, 0.08], [0.06, 0.084], [0.051, 0.093], [0.036, 0.1], [-0.0025, 0.1015]]; for (const [f, k] of [[sz > 0 ? 'front' : 'back', -sx * sz], [EN(sx), sx * sz]]) { const M = AT[f]([sx * (hx + 0.027), 0, sz * (hz + 0.027)]); P.cut('body', s, M, L1.map(([a, b]) => [a * k, b]), 0.0026, PL, ED); for (const [a, b] of [[0.018, 0.082], [0.072, 0.063]]) NL('body', V(M, 0.0026), a * k, b, 0.0042, 0.003); }
    }
    for (const x of XS) { const M = AT.front([x, 0, hz + T]); for (const y of [0.19, 0.335, 0.6, 0.735, 0.862]) NL('body', M, 0, y); for (const y of [0.25, 0.7]) NL('body', AT.back([x, 0, -hz - T]), 0, y); }
    P.mould('body', s, UP, hx, hz, [[0.0012, 0.884], [0.0062, 0.8855], [0.0062, 0.9145], [0.0044, hy - 0.0025], [-th, hy - 0.002], [-th - 0.001, hy - 0.012]], [ED, ST, ED, PL, ED], { cut: [0, 0.06, 0.28, 0.5, 0.72, 0.94, 1] });
    // where they cross: a plate with its corners taken out, a small stone
    const PT = (a, c) => { const q = []; for (let i = 0; i < 4; i++) { const g0 = i * PI / 2, C1 = Math.cos(g0), S1 = Math.sin(g0); for (const [x, y] of [[a, -a + c], [a, a - c], [a - c * 0.36, a - c * 0.86], [a - c * 0.86, a - c * 0.36]]) q.push([x * C1 - y * S1, x * S1 + y * C1]); } return q; };
    const boss = (part, M, a, r) => { P.cut(part, s, M, PT(a, a * 0.36), 0.0036, PL, ED); setting(P, part, s, g, V(M, 0.0036), r, r, r * 0.82, GB, { m: 13, k: 0.76 }); };
    for (const x of XS) boss('body', AT.front([x, YB, hz + T]), 0.0385, 0.0165);
    for (const k of [-1, 1]) boss('body', AT[EN(k)]([k * (hx + 0.0026), YB, 0]), 0.0385, 0.0165);
    // a handle on either end: a bail hung from two posts, thicker where the hand goes
    for (const k of [-1, 1]) { const M = AT[EN(k)]([k * hx, 0.672, 0]); for (const e of [-1, 1]) { P.turn('body', s, to(M, e * 0.076, 0, 0), [[0.0265, 0], [0.0265, 0.003], [0.0225, 0.0052, 1], [0.0135, 0.0056], [0.0118, 0.022], [0.008, 0.0262, 1], [0, 0.027]], 11, [ED, PL, PL, PL, ED, ED]); }
      const q = []; for (let i = 0; i <= 10; i++) { const t = i / 10 * 2 - 1, a = Math.abs(t), d = Math.sqrt(1 - Math.pow(a, 3.2)); q.push([...on(M, Math.sign(t) * 0.076 * Math.pow(a, 0.62) * (a > 0.98 ? 1 : 1.02), 0.002 - 0.066 * d, 0.0165 + 0.007 * d), 0.0052 + 0.0036 * (1 - a)]); } P.bar('body', s, q, 0.007, 7, PL, { side: M.z }); }
    // the lock: a plate cut to a round shape, a finer one on it with a raised edge; the great stone; a hole for the key; a staple for the hasp
    { const M = AT.front([0, 0.742, hz]), O = [[0.068, 0.141], [0.078, 0.137], [0.083, 0.127], [0.0815, 0.115], [0.0765, 0.105], [0.0755, 0.094], [0.08, 0.08], [0.0865, 0.062], [0.09, 0.04], [0.0915, 0.012], [0.09, -0.018], [0.085, -0.044], [0.076, -0.064], [0.068, -0.077], [0.0655, -0.09], [0.0665, -0.103], [0.063, -0.117], [0.053, -0.128], [0.038, -0.1335], [0.024, -0.1355], [0.012, -0.1415], [0, -0.144]], full = O.concat(O.slice(0, -1).reverse().map(([a, b]) => [-a, b])).reverse(), N = full.map(([a, b]) => [a * 0.88, b * 0.915 - 0.001]);
      P.cut('body', s, M, full, 0.0034, 'plate', ED, { turn: true }); P.cut('body', s, V(M, 0.0034), N, 0.0014, 'plate', ED, { turn: true, k: 0.92 }); P.bar('body', s, N.concat([N[0]]).map(([a, b]) => on(M, a, b, 0.0048)), 0.0022, 4, ED, { shut: true, side: M.z });
      for (const [a, b] of [[0.0715, 0.127], [0.0835, 0.012], [0.057, -0.113]]) for (const k of [-1, 1]) NL('body', V(M, 0.0034), a * k, b, 0.004, 0.0032);
      setting(P, 'body', s, g, to(M, 0, 0.004, 0.0048), 0.037, 0.045, 0.0245, GB, { m: 26, claws: 6 }); const K = to(M, 0, -0.095, 0.0048); oval(P, 'body', s, K, 0.012, 0.016, [[0.0042, 0], [0.0036, 0.0026, 1], [0.0012, 0.0034, 1], [0, 0.0012], [-0.0118, 0.0012]], 12, ED); P.cut('body', s, V(K, 0.0018), KEY.map(([a, b]) => [a * 1.02, b * 1.02]), 0.0004, PL, PL, { k: 0.02 });
      const y = 0.854; P.bar('body', s, [[-0.0085, y, hz + 0.004], [-0.0085, y, hz + 0.018], [-0.006, y, hz + 0.022], [0.006, y, hz + 0.022], [0.0085, y, hz + 0.018], [0.0085, y, hz + 0.004]], 0.0036, 7, ED); }
    // within: velvet, its floor a cushion let in half way down, a strip of the wood round the top of it
    { const ix = hx - th - 0.0015, iz = hz - th - 0.0015, y0 = 0.5, y1 = hy - 0.05, h = y1 - y0, c = (y0 + y1) / 2; for (const [f, o, w] of [['back', [0, c, iz], ix * 2], ['front', [0, c, -iz], ix * 2], ['left', [ix, c, 0], iz * 2], ['right', [-ix, c, 0], iz * 2]]) { P.rect('body', s, AT[f](o), w, h, 'cloth', { cut: [0, 0.09, 0.5, 0.91, 1] }); P.rect('body', s, AT[f]([o[0], (y1 + hy - 0.012) / 2, o[2]]), w, hy - 0.012 - y1, ['w3', 0.3, 0.6], { one: true, cut: [0, 0.06, 0.5, 0.94, 1] }); }
      P.mould('body', s, AT.up([0, y1, 0]), ix, iz, [[-0.004, -0.004], [-0.0055, 0, 1], [-0.004, 0.004], [0, 0.0045]], [k2('cord', 0, 0.5), k2('cord', 0.5, 1), ED], { cut: [0, 0.5, 1] });
      pad(P, 'body', s, AT.up([0, y0, 0]), ix * 2, iz * 2, 10, 6, (u, v) => { const e = Math.min(1, 5 * Math.min(u, 1 - u, (v < 0.5 ? v : 1 - v) * 0.7)); return 0.034 * Math.sqrt(Math.max(0, 1 - (1 - e) * (1 - e))) + 0.004 * Math.sin(u * 9 + v * 4) * e - 0.012 * Math.exp(-((u - 0.44) * (u - 0.44) * 26 + (v - 0.55) * (v - 0.55) * 16)); }, 'cloth'); }

    // ---- the lid: a rail, seven staves over two half round ends ----
    const lx = hx + 0.009, lz = hz + 0.0065, r0 = hy + 0.003, r1 = hy + 0.064, rise = 0.146, R = (lz * lz + rise * rise) / (2 * rise), A = Math.asin(lz / R), cy = r1 + rise - R, n = 7, pt = (i, q) => { const a = -A + 2 * A * i / n; return [Math.sin(a) * (R + (q || 0)), cy + Math.cos(a) * (R + (q || 0))]; }, AT2 = [].concat([[-lx + 0.05, 0.5], [-lx + 0.072, 1]], AT1.slice(2, -2), [[lx - 0.072, 1], [lx - 0.05, 0.5]]);
    for (const [f, k] of [['front', 1], ['back', -1]]) P.block('lid', s, AT[f]([0, (r0 + r1) / 2, k * (lz - 0.012)]), lx * 2, r1 - r0 - 0.001, 0.024, [k > 0 ? 'w3' : 'w1', 0.15, 0.6], 'wE', 0.0018, { whole: true, at: AT2 });
    const SM = []; for (let i = 0; i < n; i++) { const a = pt(i), b = pt(i + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]), nz = (a[1] - b[1]) / l, ny = (b[0] - a[0]) / l, M = { o: [0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2], x: [1, 0, 0], y: [0, nz, -ny], z: [0, ny, nz] }; SM.push(M); const BL = P.bag('lid', s), n0 = BL.N.length; P.block('lid', s, V(M, -0.009), lx * 2, l - 0.0014, 0.018, [BD[[0, 2, 1, 0, 2, 1, 0][i]], 0.12, 0.75], 'wE', 0.0016, { whole: true, at: AT2, k: [0.95, 1.05, 0.93, 1.02, 0.96, 1.05, 0.95][i] });
      // (planed round: the light runs over the staves as over one bend, not a flat board at a time)
      for (let j = n0; j < BL.N.length; j += 3) if (BL.N[j + 1] * ny + BL.N[j + 2] * nz > 0.995) { const y = BL.P[j + 1] - cy, z = BL.P[j + 2], q = Math.hypot(y, z); BL.N[j] = 0; BL.N[j + 1] = y / q; BL.N[j + 2] = z / q; } }
    const EQ = (k, d) => { const q = [[lz - 0.024, r0], [lz - 0.024, r1]]; for (let i = n; i >= 0; i--) { const p = pt(i, d); q.push([Math.max(-lz + 0.024, Math.min(lz - 0.024, p[0])), p[1]]); } q.push([-lz + 0.024, r1], [-lz + 0.024, r0]); return k > 0 ? q.map(([a, b]) => [-a, b]).reverse() : q; };
    for (const k of [-1, 1]) P.cut('lid', s, AT[EN(k)]([k * (lx - 0.026), 0, 0]), EQ(k, -0.014), 0.022, 'w2', 'wE', { k: 0.95 });
    // its metal: a band round its foot, four straps over it - the outer two its corners - a round edge on either end
    P.mould('lid', s, UP, lx, lz, [[0.0006, r0 - 0.0005], [0.0042, r0 + 0.0008], [0.0042, r0 + 0.0175], [0.0012, r0 + 0.0195]], [ED, k2('strap', 0.2, 0.8), ED], { cut: [0, 0.06, 0.28, 0.5, 0.72, 0.94, 1] });
    for (const x of [-lx + 0.0215, XS[0], XS[1], lx - 0.0215]) {
      const q = [[-lz - 0.0004, r0 + 0.014, 0.048], [-lz - 0.0004, r1 - 0.002, 0.048]]; for (let i = 1; i < n; i++) q.push([...pt(i, 0.0006), 0.048]); q.push([lz + 0.0004, r1 - 0.002, 0.048], [lz + 0.0004, r0 + 0.014, 0.048]); P.strap('lid', s, x, q, T, ST, ED);
      const inn = Math.abs(x) < 0.3; SM.forEach((M, i) => { if (inn && i === 6) return; if (!inn && i % 2) return; NL('lid', to(M, x, 0, T + 0.0006), 0, 0); }); NL('lid', AT.front([x, 0, lz + T]), 0, r0 + 0.04); if (inn) { boss('lid', to(SM[6], x, 0, T + 0.0006), 0.0365, 0.0165); P.bar('lid', s, [[x - 0.024, hy + 0.001, -lz - 0.006], [x + 0.024, hy + 0.001, -lz - 0.006]], 0.0078, 8, PL); }
    }
    for (const k of [-1, 1]) { const o = [], q = [], i0 = 14; for (let i = 0; i <= i0; i++) { const a = -A + 2 * A * i / i0, S1 = Math.sin(a), C1 = Math.cos(a); o.push([S1 * (R - 0.004), cy + C1 * (R - 0.004)]); q.push([S1 * (R - 0.036), cy + C1 * (R - 0.036)]); } const a = [[-lz + 0.003, r0 + 0.017]].concat(o, [[lz - 0.003, r0 + 0.017], [lz - 0.035, r0 + 0.017]], q.slice(1, -1).reverse(), [[-lz + 0.035, r0 + 0.017]]).map(([z, y]) => [z * -k, y]); P.cut('lid', s, AT[EN(k)]([k * (lx - 0.004), 0, 0]), k > 0 ? a.reverse() : a, 0.005, PL, ED); }
    // under it: velvet drawn over the staves, a cord along its edge
    { const D = -0.0195, C2 = [0, 0.05, 0.25, 0.5, 0.75, 0.95, 1], w = lx - 0.027, B = P.bag('lid', s), q = P.band(s, 'cloth'), z1 = lz - 0.0245, ang = (i) => -A + 2 * A * i / n, p = (i) => { const c = pt(i, D); return [Math.max(-z1, Math.min(z1, c[0])), c[1]]; }; for (let i = 0; i < n; i++) for (let j = 0; j + 1 < C2.length; j++) { const X = (t) => (t * 2 - 1) * w, a = p(i), b = p(i + 1), na = [0, -Math.cos(ang(i)), -Math.sin(ang(i))], nb = [0, -Math.cos(ang(i + 1)), -Math.sin(ang(i + 1))], u = (t) => 0.21 + X(t) / q.um, v = (k) => { const f = k / n * 2 % 2; return q.v0 + (q.v1 - q.v0) * (f > 1 ? 2 - f : f); }, kk = [0.78, 0.92, 1, 1.05, 1, 0.92, 0.78, 0.7]; P.quad(B, [[X(C2[j]), a[1], a[0]], [X(C2[j + 1]), a[1], a[0]], [X(C2[j + 1]), b[1], b[0]], [X(C2[j]), b[1], b[0]]], [na, na, nb, nb], [[u(C2[j]), v(i)], [u(C2[j + 1]), v(i)], [u(C2[j + 1]), v(i + 1)], [u(C2[j]), v(i + 1)]], [kk[i], kk[i], kk[i + 1], kk[i + 1]]); }
      for (const [f, o, l] of [['back', [0, 0, z1], w * 2], ['front', [0, 0, -z1], w * 2]]) P.rect('lid', s, AT[f]([o[0], (r0 + pt(0, D)[1]) / 2 + 0.002, o[2]]), l, pt(0, D)[1] - r0 - 0.002, ['w3', 0.3, 0.6], { one: true, cut: C2 });
      for (const k of [-1, 1]) P.cut('lid', s, AT[EN(-k)]([k * w, 0, 0]), EQ(-k, D), 0.0005, 'cloth', 'cloth', { k: 0.9 });
      P.mould('lid', s, AT.down([0, pt(0, D)[1] + 0.001, 0]), w, z1, [[-0.0005, 0.005], [-0.005, 0.005, 1], [-0.0075, 0.001, 1], [-0.005, -0.004]], [k2('cord', 0, 0.35), k2('cord', 0.35, 0.7), k2('cord', 0.7, 1)], { cut: [0, 0.5, 1] }); P.mould('lid', s, AT.down([0, r0 - 0.0002, 0]), lx - 0.0005, lz - 0.0005, [[0, 0], [-0.0235, 0.0004]], [k2('plate', 0.3, 0.59)], { cut: [0, 0.5, 1] }); }
    // the hasp: its hinge on the rail, the leaf hung from it down over the staple
    P.strap('lid', s, 0, [[lz + 0.0004, hy + 0.0595, 0.03], [lz + 0.0004, hy + 0.05, 0.048], [lz + 0.0004, hy + 0.014, 0.048]], 0.0045, ST, ED); NL('lid', AT.front([-0.013, hy + 0.036, lz + 0.0049]), 0, 0, 0.0046, 0.0034); NL('lid', AT.front([0.013, hy + 0.036, lz + 0.0049]), 0, 0, 0.0046, 0.0034);
    P.bar('hasp', s, [[-0.025, 0, 0], [0.025, 0, 0]], 0.0062, 9, PL); P.strap('hasp', s, 0, [[-0.003, -0.003, 0.046], [-0.003, -0.036, 0.046], [-0.0065, -0.05, 0.044], [-0.0065, -0.092, 0.042], [-0.0065, -0.103, 0.034], [-0.0065, -0.109, 0.02]], 0.0045, ST, ED, { both: true });
    P.cut('hasp', s, AT.front([0, -0.0765, -0.0019]), [[-0.0135, -0.0068], [0.0135, -0.0068], [0.0135, 0.0068], [-0.0135, 0.0068]], 0.0005, PL, PL, { k: 0.05 });

    P.mould('olBody', 'x', UP, hx, hz, [[0.026, 0.05], [0.027, 0.102], [0.004, yp], [0.005, hy]], 'x', { cut: [0, 1] }); P.rect('olBody', 'x', AT.down([0, 0.05, 0]), (hx + 0.026) * 2, (hz + 0.026) * 2, 'x', { one: true, cut: [0, 1] }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.block('olBody', 'x', AT.front([sx * (hx - 0.022), 0.025, sz * (hz - 0.022)]), 0.086, 0.05, 0.086, 'x', 'x', 0.004);
    { const q = [[-lz - 0.003, r0]]; for (let i = 0; i <= n; i++) q.push(pt(i, 0.005)); q.push([lz + 0.003, r0]); P.cut('olLid', 'x', AT.left([lx + 0.002, 0, 0]), q, lx * 2 + 0.004, 'x', 'x', { both: true }); }
    return { S: P.S, hz: lz + 0.006, hasp: [0, hy + 0.001, lz + 0.0085], swing: 1.62, heft: [0.36, 0.06, 0.008] };
  }

  // ---- the guardian's: the great coffer of a treasury. Burnt steel with gold hammered into it all over, a square pier at each corner, on
  // two steps of stone; two box locks and a padlock, chains crossed over its front, paper and wax over the seam. The chains drop, the lid goes
  // up, the front of it comes down; trays in steps within ----
  function hoard(C) {
    const P = kit(83), s = 'hoar', I = 'iron', GB = { edge: 'goldE', plate: 'steelE', c0: ['cable', 0, 0.35], c1: ['cable', 0.35, 0.65], c2: ['cable', 0.65, 1] }, hx = 0.8, hz = 0.36, hy = C.hy, y0 = 0.235, zp = 0.372;
    line(P, sec(0.15, 0, s).to(0.15, 0.062, 'stone').to(0.144, 0.07, 'stoneE').to(0.1, 0.071, 'stone').to(0.1, 0.132, 'stone').to(0.094, 0.14, 'stoneE').to(-0.06, 0.14, 'stone'))('body', s, UP, hx, 0.325, { cut: [0, 0.05, 0.3, 0.7, 0.95, 1] });
    line(P, sec(0.055, 0.14, s).to(0.055, 0.166, 'steel').to(0.051, 0.17, 'goldE').to(0.044, 0.171, 'steel').to(0.044, 0.196, 'cable').to(0.04, 0.198, 'steelE').arc('ogee', 0.012, 0.223, 4, 'steel').to(0.012, 0.229, 'goldE').to(-0.05, y0, 'steel'))('body', s, UP, hx, hz);
    // the piers
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const c = [sx * 0.78, 0, sz * 0.335], B = (y, w, h, b, e, r) => P.block('body', s, AT.front([c[0], y, c[2]]), w, h, w, b, e, r, { n: h > 0.2 ? 3 : 1 }); B(0.47, 0.124, 0.654, 'steel', 'steelE', 0.006); B(0.176, 0.158, 0.072, 'steel', 'steelE', 0.006); B(0.222, 0.142, 0.022, 'steel', 'goldE', 0.007); B(0.752, 0.142, 0.018, 'steel', 'goldE', 0.007); B(0.78, 0.154, 0.036, 'steel', 'steelE', 0.006);
      for (const f of [sx > 0 ? 'right' : 'left', sz > 0 ? 'front' : 'back']) { const e = f === 'right' || f === 'left', M = AT[f]([c[0] + (e ? sx * 0.062 : 0), 0.487, c[2] + (e ? 0 : sz * 0.062)]); P.rect('body', s, V(M, 0.0012), 0.054, 0.44, 'scroll', { turn: true, one: true }); line(P, sec(0.021, 0, s).to(0.021, 0.004, 'goldE').to(0.002, 0.004, 'cable').to(0, 0.0012, 'goldE'))('body', s, M, 0.027, 0.22, { cut: [0, 1] }); }
    }
    // a field of gold in its frame of steel and cable
    const field = (part, M, a, b, cut) => { line(P, sec(0.034, 0, s).to(0.034, 0.009, 'steel').to(0.031, 0.012, 'goldE').to(0.026, 0.0122, 'steelE').to(0.003, 0.0085, 'cable').to(0, 0.0012, 'goldE'))(part, s, M, a, b, { cut: cut || [0, 0.08, 0.92, 1] }); P.four(part, s, V(M, 0.0014), a * 2, b * 2, 'pan', { cut: [0, 0.3, 1] }); };
    for (const k of [-1, 1]) { const M = AT[k > 0 ? 'right' : 'left']([k * hx, (y0 + hy) / 2, 0]); P.rect('body', s, M, 0.56, hy - y0, 'steel', { cut: [0, 0.5, 1] }); field('body', M, 0.235, 0.235); } P.rect('body', s, AT.back([0, (y0 + hy) / 2, -hz]), 1.45, hy - y0, 'steel', { cut: [0, 0.5, 1] }); for (const x of [-0.47, 0, 0.47]) field('body', AT.back([x, (y0 + hy) / 2, -hz]), 0.19, 0.225, [0, 1]);
    // within: cloth, three trays rising to the back, an edge of gold to each
    P.rect('body', s, AT.front([0, 0.7, -hz + 0.03]), (hx - 0.03) * 2, 0.192, 'cloth'); for (const [y, z0, z1] of [[0.33, 0.1, 0.31], [0.47, -0.11, 0.1], [0.61, -0.33, -0.11]]) { const w = 1.42; P.rect('body', s, AT.up([0, y, (z0 + z1) / 2]), w, z1 - z0, 'cloth'); const lo = y < 0.4 ? 0.226 : 0.262; P.rect('body', s, AT.front([0, (y + lo) / 2, z1]), w, y - lo, 'field'); P.block('body', s, AT.front([0, y + 0.006, z1 - 0.006]), w, 0.022, 0.02, 'steel', 'goldE', 0.004, { n: 4 }); for (const x of [-0.36, 0, 0.36]) P.block('body', s, AT.right([x, y + 0.005, (z0 + z1) / 2]), z1 - z0, 0.018, 0.012, 'steel', 'goldE', 0.003); }
    for (const sx of [-1, 1]) P.rect('body', s, AT[sx > 0 ? 'left' : 'right']([sx * 0.712, 0.53, 0.02]), 0.62, 0.54, 'steel');
    // (the tops of its walls, seen once it is open)
    for (const sx of [-1, 1]) P.rect('body', s, AT.up([sx * 0.756, hy - 0.001, 0]), 0.09, 0.6, 'steel'); P.rect('body', s, AT.up([0, hy - 0.001, -hz + 0.015]), 1.5, 0.032, 'steel');

    // a great stone on a lock's face, the hole for the key under it
    const jewel = (part, M, rx, ry, y, yk) => { setting(P, part, s, 'gemG', to(M, 0, y, 0), rx, ry, 0.029, GB, { m: 18, r: 5, claws: 4 }); P.ring(part, s, to(M, 0, yk, 0.001), 0.0115, 0.0022, 4, 12, 'goldE'); P.cut(part, s, to(M, 0, yk, 0), KEY, 0.0006, 'steel', 'steel', { k: 0.02 }); };
    // the front, which comes down: three fields, on the outer two a box lock
    { const w = 1.424, h = hy - y0 - 0.004, c = h / 2 + 0.002, M = AT.front([0, c, 0.022]); P.block('front', s, AT.front([0, c, 0.0]), w, h, 0.044, 'steel', 'steelE', 0.004, { n: 6 }); P.rect('front', s, V(M, 0.0002), w - 0.01, h - 0.01, 'steel'); P.rect('front', s, AT.back([0, c, -0.0225]), w - 0.03, h - 0.03, 'cloth'); P.mould('front', s, AT.back([0, c, -0.0225]), w / 2 - 0.03, h / 2 - 0.03, [[0.012, 0.001], [0.006, 0.004], [0, 0.001]], ['goldE', 'goldE']);
      for (const x of [-0.47, 0, 0.47]) field('front', to(M, x, 0, 0), 0.187, 0.225); for (const x of [-0.69, -0.235, 0.235, 0.69]) for (let i = 0; i < 6; i++) nail(P, 'front', s, M, x, (i - 2.5) * 0.094, 0.0105, 0.0085, 7, 'steelE');
      for (const k of [-1, 1]) { const N = to(M, k * 0.47, -0.022, 0.014); P.block('front', s, V(N, 0.014), 0.17, 0.205, 0.034, 'steel', 'steelE', 0.006, { flat: true }); P.two('front', s, V(N, 0.0322), 0.136, 0.186, 'esc'); P.mould('front', s, V(N, 0.031), 0.072, 0.0895, [[0.0065, 0.001], [0.003, 0.0032], [0, 0.001]], ['goldE', 'goldE']); jewel('front', V(N, 0.0326), 0.047, 0.054, 0.013, -0.0785); for (const a of [-1, 1]) for (const b of [-1, 1]) nail(P, 'front', s, V(N, 0.031), a * 0.077, b * 0.0945, 0.005, 0.004, 6, 'steelE'); } }

    // the lid: an edge that stands out over the piers, a roof in two pitches under gold, straps over it, a bar to lift it by
    const f = hy + 0.002, R = sec(-0.05, f, s).to(0.064, f, 'steel').to(0.064, f + 0.016, 'steel').to(0.06, f + 0.02, 'goldE').to(0.054, f + 0.0205, 'steelE').to(0.054, f + 0.0465, 'cable').to(0.058, f + 0.048, 'steelE').arc('hollow', 0.074, f + 0.07, 4, 'tongue').to(0.077, f + 0.0715, 'goldE').to(0.077, f + 0.09, 'steel').to(0.073, f + 0.094, 'steelE').to(0.046, f + 0.096, 'steel').to(0.043, f + 0.101, 'goldE').to(-0.112, f + 0.258, 'field').to(-0.115, f + 0.262, 'goldE').to(-0.115, f + 0.286, 'cable').to(-0.119, f + 0.29, 'goldE').to(-0.135, f + 0.291, 'steel').to(-0.14, f + 0.294, 'goldE').to(-0.235, f + 0.352, 'field').to(-0.238, f + 0.356, 'goldE');
    line(P, R)('lid', s, UP, hx, hz, { cut: [0, 0.03, 0.5, 0.97, 1] }); { const a = hx - 0.238, b = hz - 0.238, y = f + 0.356; P.rect('lid', s, AT.up([0, y, 0]), a * 2, b * 2, 'field'); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const h = [[0.045, 0.1], [-0.112, 0.262], [-0.119, 0.293], [-0.137, 0.295], [-0.236, 0.357]].map(([d, e]) => [sx * (hx + d), f + e, sz * (hz + d)]); P.bar('lid', s, h, 0.0125, 6, 'steelE'); P.stud('lid', s, AT.up(h[0]), 0, 0, 0.018, 0.018, 6, 'steelE'); P.stud('lid', s, AT.up(h[1]), 0, 0, 0.016, 0.014, 6, 'steelE'); }
    { const q = [[hz + 0.0775, f + 0.072], [hz + 0.0775, f + 0.095], [hz + 0.045, f + 0.1], [hz - 0.112, f + 0.26], [hz - 0.117, f + 0.291], [hz - 0.135, f + 0.293], [hz - 0.237, f + 0.357]], full = q.map(([z, y]) => [-z, y, 0.066]).concat(q.slice().reverse().map(([z, y]) => [z, y, 0.066])); for (const x of [-0.47, 0.47]) { P.strap('lid', s, x, full, 0.0075, 'steel', 'goldE'); for (const k of [-1, 1]) for (const t of [0.12, 0.5, 0.88]) { const y = f + 0.1 + 0.16 * t, z = hz + 0.045 - 0.157 * t, n = 0.707; nail(P, 'lid', s, { o: [x, y + 0.0075 * n, k * (z + 0.0075 * n)], x: [k, 0, 0], y: [0, n, -k * n], z: [0, n, k * n] }, 0, 0, 0.0115, 0.0095, 7, 'steelE'); } } }
    { const y = f + 0.356; for (const x of [-0.24, 0.24]) { P.block('lid', s, AT.front([x, y + 0.004, 0]), 0.09, 0.012, 0.09, 'steel', 'goldE', 0.003); P.block('lid', s, AT.front([x, y + 0.036, 0]), 0.03, 0.07, 0.044, 'steel', 'steelE', 0.006); } P.bar('lid', s, [[-0.285, y + 0.052, 0, 0.012], [-0.2, y + 0.052, 0, 0.0155], [0, y + 0.052, 0, 0.018], [0.2, y + 0.052, 0, 0.0155], [0.285, y + 0.052, 0, 0.012]], 0.015, 8, 'cable'); }
    P.rect('lid', s, AT.down([0, f + 0.05, 0]), (hx - 0.05) * 2, (hz - 0.05) * 2, 'cloth'); for (const [a, o, w] of [['back', [0, f + 0.025, hz - 0.05], 1.5], ['front', [0, f + 0.025, -hz + 0.05], 1.5], ['left', [hx - 0.05, f + 0.025, 0], 0.62], ['right', [-hx + 0.05, f + 0.025, 0], 0.62]]) P.rect('lid', s, AT[a](o), w, 0.05, 'cable', { one: true });
    // from its edge: two hasps down to the box locks; two papers over the seam, sealed
    for (const x of [-0.47, 0.47]) { P.bar('hasp', s, [[x - 0.04, 0, 0], [x + 0.04, 0, 0]], 0.009, 8, 'steelE'); P.strap('hasp', s, x, [[0.004, 0.006, 0.05], [0.004, -0.02, 0.05], [-0.0125, -0.045, 0.05], [-0.0125, -0.19, 0.05], [-0.0125, -0.215, 0.036], [-0.0125, -0.23, 0.014]], 0.0075, 'steel', 'goldE', { both: true }); for (const y of [-0.07, -0.12]) nail(P, 'hasp', s, AT.front([x, y, -0.005]), 0, 0, 0.009, 0.007, 8, 'steelE'); }
    for (const [x, a] of [[-0.215, 0.05], [0.222, -0.07]]) { const M = tilt(AT.front([x, f + 0.088, hz + 0.0775]), 0, a), w = 0.031; P.cut('lid', s, M, [[-w, -0.2], [w, -0.21], [w, 0], [-w, 0]], 0.0012, 'paper', 'paper', { both: true, turn: true }); for (const y of [-0.036, -0.17]) { P.turn('lid', s, to(M, 0.002, y, 0.0012), [[0.029, 0], [0.0305, 0.004, 1], [0.026, 0.0075], [0.0205, 0.0055], [0.0195, 0.0045], [0.0005, 0.005]], 11, 'wax'); } }

    // the chains: from rings on the piers, crossed, to the padlock at their middle. Each is two lengths, the second hung from the first
    const zc = 0.43, link = (part, o, d, n, g0) => { const p = 0.0455; for (let i = 0; i < n; i++) { const c = add(o, d, (i + 0.5) * p + (g0 || 0)), e = i % 2 ? [0, 0, 1] : unit(cross([0, 0, 1], d)), q = []; for (let j = 0; j <= 8; j++) { const a = j / 8 * TAU, u = Math.cos(a), v = Math.sin(a); q.push(add(add(c, d, u * 0.021 + Math.sign(Math.round(u * 10)) * 0.0085), e, v * 0.0165)); } P.bar(part, I, q, 0.0088, 3, 'plate', { shut: true, side: cross(d, e), k: 0.5 }); } };
    const J = { front: [0, y0, zp], lock: [0, 0.497, zc + 0.012] }, ch = []; for (const [n, sx, y] of [['UL', -1, 0.735], ['UR', 1, 0.735], ['DL', -1, 0.285], ['DR', 1, 0.285]]) {
      const at = [sx * 0.78, y, zc], M = AT.front([at[0], at[1], 0.397]); P.disc('body', s, M, 0, 0, 0.03, 0.007, 16, 'rose', 'steelE'); P.ring('body', I, to(M, 0, -0.004, 0.026), 0.021, 0.0062, 4, 9, 'plate', { side: [1, 0, 0], k: 0.5 });
      const dv = [-at[0], 0.503 - y, 0], l = Math.hypot(dv[0], dv[1]), d = unit(dv), a = y > 0.5 ? 14 : 4, seg = a * 0.0455; J['ch' + n] = [at[0], at[1], zc]; J['tl' + n] = [d[0] * seg, d[1] * seg, 0, 'ch' + n]; link('ch' + n, [0, 0, 0], d, a); link('tl' + n, [0, 0, 0], d, Math.max(1, Math.round((l - seg - 0.04) / 0.0455)), 0); ch.push([n, sx, y, Math.atan2(d[1], d[0])]); }
    // the padlock (about its middle)
    { const M = AT.front([0, -0.035, 0]); P.block('lock', s, M, 0.158, 0.165, 0.05, 'steel', 'steelE', 0.008); P.two('lock', s, V(M, 0.0262), 0.13, 0.142, 'esc'); P.mould('lock', s, V(M, 0.0252), 0.069, 0.0725, [[0.0055, 0.001], [0.0025, 0.0032], [0, 0.001]], ['goldE', 'goldE']); jewel('lock', V(M, 0.0266), 0.046, 0.047, 0.013, -0.0665); P.bar('lock', I, [[-0.047, 0.03, 0], [-0.047, 0.075, 0], [-0.038, 0.1, 0], [-0.018, 0.116, 0], [0.018, 0.116, 0], [0.038, 0.1, 0], [0.047, 0.075, 0], [0.047, 0.03, 0]], 0.0115, 6, 'plate', { k: 0.6 }); }

    const X4 = (part, y, w, h, d, z) => P.block(part, 'x', AT.front([0, y, z || 0]), w, h, d, 'x', 'x', 0.005); X4('olBody', 0.035, 1.9, 0.07, 0.95); X4('olBody', 0.105, 1.8, 0.07, 0.85); X4('olBody', 0.47, 1.68, 0.66, 0.79); P.block('olFront', 'x', AT.front([0, 0.28, 0]), 1.42, 0.55, 0.046, 'x', 'x', 0.004); P.block('olLock', 'x', AT.front([0, -0.035, 0]), 0.158, 0.165, 0.05, 'x', 'x', 0.008);
    P.mould('olLid', 'x', UP, hx, hz, [[-0.34, f], [0.064, f], [0.077, f + 0.07], [0.077, f + 0.094], [0.045, f + 0.1], [-0.115, f + 0.262], [-0.119, f + 0.292], [-0.236, f + 0.356], [-0.35, f + 0.357]], 'x', { cut: [0, 1] });
    return { S: P.S, piv: [0, hy, -hz - 0.02], hasp: [0, hy + 0.012, hz + 0.075], J, land: [0.66, 0.9], pose: (it, Q, t, ease, heave) => {
      it.lid.rotation.x = -1.32 * heave(t - 0.08, 0.5, 0.045); if (Q.hasp) Q.hasp.rotation.x = 1.25 * ease(t - 0.14, 7, 10, 0.6, 0.95);
      // (its front, let go of, falls: flat on the ground, a jump, still)
      Q.front.rotation.x = 1.95 * heave(t - 0.24, 0.42, 0.028);
      for (const [n, sx, y, a0] of ch) { const near = (a) => Math.atan2(Math.sin(a), Math.cos(a)), u = y > 0.5, a1 = -PI / 2, a2 = u ? (sx > 0 ? -0.08 : PI + 0.08) : (sx > 0 ? PI + 0.027 : -0.027), k = ease(t - 0.03, 3.6, 8, 0.7, 1), d1 = near(a1 - a0) * k; Q['ch' + n].rotation.z = d1; Q['tl' + n].rotation.z = near(a2 - a0 - near(a1 - a0)) * ease(t - 0.08, 4, 7, 0.75, 1.05); }
      const q = Math.min(1, Math.max(0, t / 0.34)), L0 = J.lock, h = t > 0.34 ? 0.03 * Math.abs(Math.sin((t - 0.34) * 15)) * Math.exp((0.34 - t) * 9) : 0; Q.lock.position.set(L0[0] - 0.33 * q, L0[1] + (0.03 - L0[1]) * q * q + h, L0[2] + 0.62 * q); Q.lock.rotation.set(-1.5708 * q * q + h * 5, 0, 0.5 * q);
    } };
  }

  // ---------------- what props.js asks for ----------------
  // their measures (props.js CHD). r is the half width an area keeps clear for a chest as it is laid out: as it was, whatever the shape (but the
  // guardian's, which no area is laid out with: all of it, however it is turned)
  L.DIM = {
    O: { L: 0.9, D: 0.578, hy: 0.92, H: 1.14, lid: 0.22, top: 1.44, r: 0.671, light: ['#ffe2b8', 2.9, 5.5], lamp: [0.95, 0.98] },
    G: { L: 1.9, D: 0.95, hy: 0.8, H: 1.22, lid: 0.36, top: 1.63, r: 1.07, light: ['#ffc2a0', 6, 7.5], mouth: [0, 0.75, 0.1] },
  };
  const mats = {}, NAME = { orn: 'chOrn', hoar: 'chHoar', wood: 'chWood', iron: 'chIron' };
  // one material to a sheet, for every chest that wears it (gem, gemG: the stones on the ornate one and on the guardian's)
  L.mat = function (sh) {
    if (mats[sh]) return mats[sh]; if (STONE[sh]) return (mats[sh] = stone(STONE[sh]));
    const name = NAME[sh], t0 = performance.now(), t = G.GFX.tex(name); L.ms[name] = +(performance.now() - t0).toFixed(1);
    const m = new THREE.MeshStandardMaterial(t ? { map: t.map, normalMap: t.normalMap, aoMap: t.orm, roughnessMap: t.orm, metalnessMap: t.orm, roughness: 1, metalness: 1, vertexColors: true } : { color: 0x5a4432, roughness: 0.6, metalness: 0.3, vertexColors: true });
    m.envMapIntensity = 1.35; m.name = name; return (mats[sh] = m);
  };
  L.MAKE = [old, fine, ornate, hoard];
  // a kind's shapes: { parts: { body: { sheet: shape } .. }, hz, hasp .. }, as props.js chestShapes gives them. piv: what the lid turns
  // about; J: other parts that move, [x, y, z, on which]; pose: how they all go as it opens
  L.shapes = function (T, C) {
    const t0 = performance.now(), o = L.MAKE[T](C), S = o.S, st = o.stain, parts = {}; delete o.S; delete o.stain;
    for (const part in S) parts[part] = build(S[part], { floor: part === 'body', plain: part[0] === 'o' && part[1] === 'l', stain: st && ((x, y, z) => st(part, x, y, z)) });
    L.ms['shape' + T] = +(performance.now() - t0).toFixed(1); return Object.assign({ hy: C.hy, parts }, o);
  };
})();
