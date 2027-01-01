'use strict';
// The things lying on the ground, each as the thing it is (what is dropped from the bag, what the fallen leave): a gun with what is
// fitted to it, a blade, a coat of mail fallen in a heap, a pair of boots, a cup of gold. Nothing stands for another thing here: every
// item there is has a shape of its own.
//   GL.of(it) -> { group, half, mass, mat, float }   (it: an item of the inventory, inventory.js)
//     group: a new holder each time, its shapes and materials shared; its origin the middle of its box, its longest side along x, its
//     thinnest along y (set down as it is, it lies). half: half the box round what is seen. mass: kg, about. mat: what it is made of, for
//     how it bounces and sounds ('metal' | 'leather' | 'cloth' | 'glass' | 'stone' | 'wood' | 'paper'). float: true if water carries it.
//   GL.loot(shape, o) -> the same, for what flies from the fallen (combat.js); o.it: the very thing it is, o.color: its rarity's, drawn
//     as a thin line round it.
//   GL.has(type, id): there is a shape for it (tests/data_check.js asks this of every item there is, without a page).
//   GL.prep(list): shapes made a little at a time behind the game, so that nothing is made at the moment a thing falls.
//   GL.warm(): one of each material, for the warm-up (warmup.js).
// Every shape is made once and melted into one geometry a material: a gun is a few drawings, whatever it is built of.
(function () {
  const GL = (G.GroundLook = { stats: { made: 0, ms: 0, worst: 0, worstKey: '' }, err: {} });
  const HX = Math.PI / 2, TAU = Math.PI * 2;
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hsh = (i, k) => { const s = Math.sin(i * 127.1 + (k || 0) * 311.7) * 43758.5453; return s - Math.floor(s); };
  const nz = (x, y, z) => Math.sin(x * 1.13 + Math.sin(y * 0.71 + 1.3) * 1.7) * Math.sin(y * 1.27 + Math.sin(z * 0.89 + 0.4) * 1.3) * Math.sin(z * 1.01 + Math.sin(x * 0.83 + 2.1) * 1.5);
  const nz2 = (x, y, z) => 0.6 * nz(x, y, z) + 0.4 * nz(x * 2.3 + 1.1, y * 2.1 + 0.7, z * 2.6 + 0.3);
  const KT = () => G.GFX._kit;

  // ---------------- what they are made of ----------------
  // The colour is in the shapes' corners, so that one material serves for many things: iron, brass and gold are one drawing. The same
  // kinds of material as the armour's (armorlook.js) and the used items' (itemanim.js): no shader of their own.
  const IRON = 0x5c5850, IRON_D = 0x3b3937, STEEL = 0x8b8e92, STEEL_D = 0x55585d, BLUED = 0x2c3442, BLACK = 0x1d1d20, BRASS = 0x9c7a3e, GOLD = 0xc99a38, GOLD_O = 0xa98035, SILVER = 0xbcbab2,
    COPPER = 0x9c5a38, LEAD = 0x65666b, BRONZE = 0x8a6b3a, WOOD = 0x6e4428, WOOD_D = 0x412919, EBONY = 0x2a1f19, BONE = 0xcfc2a2, WAX = 0xc9bb96, POLY = 0x2b2c30, RUBBER = 0x1a1918, LEA = 0x56402c, LEA_D = 0x30231a,
    LINEN = 0xa2957c, CORD = 0x7a6a4a, RED = 0x6e1c18, STONE = 0x6a665e;
  const RUSTC = [0.105, 0.042, 0.018], GRIMEC = [0.011, 0.009, 0.0075];
  let MT = null;
  function mats() {
    if (MT) return MT;
    const X = G.GFX || {}, IM = G.ItemAnim.mats();
    const mk = (o, tex, ns, noMap) => {
      const m = new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff, vertexColors: true }, o)), t = tex && X.tex ? X.tex(tex) : null;
      if (t) { if (!noMap) m.map = t.map; m.normalMap = t.normalMap; m.roughnessMap = t.orm; m.aoMap = t.orm; m.normalScale.set(ns, ns); }
      return m;
    };
    return (MT = {
      metal: mk({ roughness: 0.66, metalness: 0.82 }, 'steel', 0.3, true), shine: mk({ roughness: 0.36, metalness: 1 }, 'steel', 0.16, true),
      lea: mk({ roughness: 0.85 }, 'leather', 0.7), wool: mk({ roughness: 1 }, 'wool', 0.8), weave: mk({ roughness: 1 }, 'weave', 0.8),
      wood: mk({ roughness: 1 }, 'walnut', 0.8), stone: mk({ roughness: 1 }, 'rock', 0.9), bone: mk({ roughness: 1 }, 'bone', 0.7),
      plain: mk({ roughness: 0.78 }), gloss: mk({ roughness: 0.12 }),
      amber: new THREE.MeshStandardMaterial({ color: 0xa8560e, roughness: 0.08, transparent: true, opacity: 0.46, depthWrite: false }),
      hot: new THREE.MeshBasicMaterial({ color: 0xc23a14 }), glass: IM.glass,
    });
  }
  // how closely each one's texture lies (times a metre)
  const UVK = { metal: 7, shine: 7, lea: 5, wool: 4, weave: 5, wood: 4, stone: 4, bone: 5 };

  // ---------------- the shapes' tools ----------------
  // a turned part about y, its sharp edges kept sharp: pts [[radius, height], ...] from the foot up
  function turn(pts, seg, o) {
    o = o || {}; seg = seg || 20;
    const cr = o.crease === undefined ? 0.55 : o.crease, P = pts.map((p) => [Math.max(p[0], 0), p[1]]), S = [], pos = [], nor = [], idx = [];
    let ar = 0; for (let i = 0; i + 1 < P.length; i++) ar += P[i][0] * P[i + 1][1] - P[i + 1][0] * P[i][1]; { const l = P.length - 1; ar += P[l][0] * P[0][1] - P[0][0] * P[l][1]; if (P.length === 2 ? P[1][1] < P[0][1] : ar < 0) P.reverse(); }   // (drawn downwards: turned over, so that it always looks outwards)
    for (let i = 0; i + 1 < P.length; i++) { const dx = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], l = Math.hypot(dx, dy); S.push(l < 1e-7 ? null : [dy / l, -dx / l]); }
    const at = (i, k) => {   // (the normal at the end k of the strip i: leant towards its neighbour's where they meet gently)
      const a = S[i], b = S[k ? i + 1 : i - 1]; if (!b) return a;
      const c = clamp(a[0] * b[0] + a[1] * b[1], -1, 1); if (Math.acos(c) > cr) return a;
      const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l];
    };
    for (let i = 0; i < S.length; i++) {
      if (!S[i]) continue;
      const n0 = at(i, 0), n1 = at(i, 1), b = pos.length / 3;
      for (let k = 0; k <= seg; k++) {
        const a = k / seg * TAU, c = Math.cos(a), s = Math.sin(a);
        pos.push(P[i][0] * c, P[i][1], P[i][0] * s, P[i + 1][0] * c, P[i + 1][1], P[i + 1][0] * s); nor.push(n0[0] * c, n0[1], n0[0] * s, n1[0] * c, n1[1], n1[0] * s);
      }
      for (let k = 0; k < seg; k++) { const a = b + k * 2; if (P[i][0] > 1e-6) idx.push(a, a + 1, a + 2); if (P[i + 1][0] > 1e-6) idx.push(a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    return g;
  }
  const xf = (g, p, r, s) => G.GFX.Geo.xf(g, p, r, s);
  // cut flat, each face its own (a stone, a chip)
  const facet = (g) => { const q = g.index ? g.toNonIndexed() : g; q.computeVertexNormals(); return q; };
  const S3 = () => G.GFX.S;
  // links of a chain along points: each a ring, every other one turned a quarter about the way it runs
  function chainOf(pts, R, r, o) {
    o = o || {}; const c = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2]))), L = c.getLength(), st = (R - r) * 2 * (o.long || 1.35) * 0.98, n = Math.max(2, Math.round(L / st)), out = [], q = new THREE.Quaternion(), m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, p = c.getPointAt(t), d = c.getTangentAt(t), up = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
      const g = new THREE.TorusGeometry(R, r, o.sides || 6, o.seg || 14); g.scale(o.long || 1.35, 1, 1);
      const z = V().crossVectors(d, up).normalize(), y = V().crossVectors(z, d); m.makeBasis(d, y, z); q.setFromRotationMatrix(m);
      const tw = (o.flat ? HX * 0.36 : HX * 0.5) * (i % 2 ? 1 : -1) + (hsh(i, 3) - 0.5) * 0.3; g.rotateX(tw + (o.flat ? HX : 0)); g.applyQuaternion(q); g.translate(p.x, p.y, p.z); out.push(g);
    }
    return out;
  }
  // a coil (a spring, wire on a former) about y
  const coil = (R, r, y0, y1, n, sides) => { const pts = [], m = Math.round(n * 12); for (let i = 0; i <= m; i++) { const t = i / m, a = t * n * TAU; pts.push([Math.cos(a) * R, y0 + (y1 - y0) * t, Math.sin(a) * R]); } return KT().tubeR(pts, r, sides || 5, false); };
  // a toothed wheel, its face to z
  const gear = (r, th, teeth, hole, spokes) => {
    const p = [], d = r * 0.16; for (let i = 0; i < teeth; i++) for (const [f, q] of [[0, r - d], [0.22, r], [0.5, r], [0.72, r - d]]) { const a = (i + f) / teeth * TAU; p.push([Math.cos(a) * q, Math.sin(a) * q]); }
    const holes = [KT().circle(0, 0, hole, 10).reverse()];
    if (spokes) for (let i = 0; i < spokes; i++) { const a0 = i / spokes * TAU + 0.16, a1 = (i + 1) / spokes * TAU - 0.16; holes.push(KT().arcRing(r * 0.36, r * 0.68, a0, a1, 6).reverse()); }
    return KT().ext(p, th, Math.min(0.0012, th * 0.2), holes);
  };

  // What is made is made in small steps (function*: a breath at each yield), so that it can be made behind the game a little a frame;
  // whoever cannot wait runs it to its end at once
  const run = (q) => { let r; do r = q.next(); while (!r.done); return r.value; };
  // the narrow faces of a shape cut into triangles (its bevels), marked on their corners
  function bevels(g) {
    const P = g.attributes.position, n = P.count, out = new Float32Array(n), a = V(), b = V(), c = V();
    for (let i = 0; i + 2 < n; i += 3) {
      a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); const l = Math.max(b.length(), c.length(), b.distanceTo(c)), h = b.cross(c).length() / (l || 1);
      if (h < 0.0022 && l > h * 3.5) out[i] = out[i + 1] = out[i + 2] = 1;
    }
    g.setAttribute('bv', new THREE.BufferAttribute(out, 1));
  }
  // the colour laid on a shape: worn, unevenly soiled. o.n: how uneven; o.grime, o.rust: how much of each (0..1); o.wear: its bevels
  // rubbed bright; o.sc: the size of the patches; o.fn(x, y, z, n, c): its own last word on it
  function* paint(g, hex, o) {
    const C = new THREE.Color(hex), P = g.attributes.position, N = g.attributes.normal, B = g.attributes.bv, n = P.count, out = new Float32Array(n * 3), c = [0, 0, 0], nn = [0, 0, 0];
    const nk = o.n === undefined ? 0.16 : o.n, gr = o.grime === undefined ? 0.22 : o.grime, ru = o.rust || 0, k0 = 26 / (o.sc || 1), sd = o.seed || 0, noisy = nk || gr || ru;
    for (let i = 0; i < n; i++) {
      if (i % 1500 === 1499) yield;
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = noisy ? nz2(x * k0 + sd, y * k0 + 1.7, z * k0 + 0.6) : 0, b = noisy ? nz(x * k0 * 3.7 + 1.1, y * k0 * 3.4, z * k0 * 3.9 + sd) : 0, bev = B ? B.getX(i) : 0;
      const k = (1 + nk * a + nk * 0.45 * b) * (bev ? 1 + o.wear : 1);
      c[0] = C.r * k; c[1] = C.g * k; c[2] = C.b * k;
      if (gr) { const t = gr * clamp(0.45 - a * 0.7 + b * 0.25, 0, 1) * (bev ? 0.3 : 1); for (let j = 0; j < 3; j++) c[j] += (GRIMEC[j] - c[j]) * t; }
      if (ru) { const t = clamp((nz2(x * k0 * 1.3 + 3.1 + sd, y * k0 * 1.3 + 0.3, z * k0 * 1.3 + 5.2) + b * 0.25 - (0.62 - ru)) * 2.4, 0, 0.88); for (let j = 0; j < 3; j++) c[j] += (RUSTC[j] * (0.8 + 0.5 * b) - c[j]) * t; }
      if (o.fn) { nn[0] = N.getX(i); nn[1] = N.getY(i); nn[2] = N.getZ(i); o.fn(x, y, z, nn, c); }
      out[i * 3] = Math.max(0, c[0]); out[i * 3 + 1] = Math.max(0, c[1]); out[i * 3 + 2] = Math.max(0, c[2]);
    }
    g.setAttribute('color', new THREE.BufferAttribute(out, 3)); if (B) g.deleteAttribute('bv');
  }
  // the texture laid on by position, each triangle from the side it looks to
  function mapTri(g, k) {
    const P = g.attributes.position, n = P.count, uv = new Float32Array(n * 2), a = V(), b = V(), c = V();
    for (let i = 0; i + 2 < n; i += 3) {
      a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); b.cross(c); const ax = Math.abs(b.x), ay = Math.abs(b.y), az = Math.abs(b.z);
      for (let j = i; j < i + 3; j++) { const x = P.getX(j) * k, y = P.getY(j) * k, z = P.getZ(j) * k; if (ax >= ay && ax >= az) { uv[j * 2] = z; uv[j * 2 + 1] = y; } else if (ay >= az) { uv[j * 2] = x; uv[j * 2 + 1] = z; } else { uv[j * 2] = x; uv[j * 2 + 1] = y; } }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  // many pieces into one geometry: [{ g, m4 }], each with (or without) an index; the colours only where every piece has them
  function fuse(list) {
    let nv = 0, ni = 0; for (const p of list) { const n = p.g.attributes.position.count; nv += n; ni += p.g.index ? p.g.index.count : n; }
    const col = list.every((p) => p.g.attributes.color), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), cl = col ? new Float32Array(nv * 3) : null, idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const v = V(), nm = new THREE.Matrix3(); let o = 0, q = 0;
    for (const p of list) {
      const g = p.g, m = p.m4, A = g.attributes, n = A.position.count, flip = !!m && m.determinant() < 0; if (!A.normal) g.computeVertexNormals(); if (m) nm.getNormalMatrix(m);
      for (let i = 0; i < n; i++) {
        const j = o + i;
        v.fromBufferAttribute(A.position, i); if (m) v.applyMatrix4(m); pos[j * 3] = v.x; pos[j * 3 + 1] = v.y; pos[j * 3 + 2] = v.z;
        v.fromBufferAttribute(A.normal, i); if (m) v.applyMatrix3(nm).normalize(); nor[j * 3] = v.x; nor[j * 3 + 1] = v.y; nor[j * 3 + 2] = v.z;
        if (A.uv) { uv[j * 2] = A.uv.getX(i); uv[j * 2 + 1] = A.uv.getY(i); }
        if (cl) { cl[j * 3] = A.color.getX(i); cl[j * 3 + 1] = A.color.getY(i); cl[j * 3 + 2] = A.color.getZ(i); }
      }
      const I = g.index, k = I ? I.count : n;
      for (let i = 0; i + 2 < k; i += 3) { const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2; idx[q++] = o + a; idx[q++] = o + (flip ? c : b); idx[q++] = o + (flip ? b : c); }
      o += n;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (cl) g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
  }
  // a thing being built: b.add(material, geometry or list of them, colour, how it is worn)
  function bench() {
    const L = [];
    const b = { L, add(m, g, hex, o) { for (const q of Array.isArray(g) ? g.flat(3) : [g]) if (q) L.push({ m, g: q, hex, o: o || {} }); return b; } };
    return b;
  }
  // the pieces on the bench, cut, mapped, coloured and melted into one geometry a material: [{ g, m }]. A piece may be a field still to
  // be carved: { sdf: [fn, b0, b1, cell] } (gfx.js S.mesh)
  function* cook(L) {
    const by = new Map(), M = mats();
    for (const p of L) {
      const m = M[p.m] || M.plain, g0 = p.g.sdf ? yield* S3().meshG(...p.g.sdf) : p.g; let g = g0.index ? g0.toNonIndexed() : g0.clone(); if (!g.attributes.normal) g.computeVertexNormals();
      for (const k in g.attributes) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      if (p.o.wear && m.vertexColors) bevels(g); mapTri(g, (p.o.uv || 1) * (UVK[p.m] || 4)); if (g.attributes.position.count > 6000) yield;
      g = G.GFX.Geo.weld(g); if (m.vertexColors) yield* paint(g, p.hex, p.o);
      if (!by.has(m)) by.set(m, []); by.get(m).push({ g }); yield;
    }
    const out = []; for (const [m, l] of by) { out.push({ g: fuse(l), m }); yield; } return out;
  }
  // the most drawings one thing may take
  const CALLS = 6, MEAN = new WeakMap();
  // (the colour a painted surface has from afar)
  const mean = (t) => {
    if (!t || !t.image) return [1, 1, 1]; let q = MEAN.get(t); if (q) return q; q = [1, 1, 1];
    try { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(t.image, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data, k = new THREE.Color(); let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { if (t.colorSpace === THREE.SRGBColorSpace) k.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace); else k.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255); r += k.r; g += k.g; b += k.b; } q = [r / 256, g / 256, b / 256]; } catch (e) { /* as it is */ }
    MEAN.set(t, q); return q;
  };
  // [{ m, l: [{ g, m4 }], ro }], CALLS of them at most: over that the plain unpatterned materials among them are melted into the two
  // coloured ones, then the least of the patterned ones
  function fewer(out) {
    const M = mats();
    if (out.length <= CALLS) return out;
    const plain = (m) => (m.isMeshStandardMaterial || m.isMeshBasicMaterial) && !m.map && !m.normalMap && !m.transparent && !m.vertexColors, tri = (q) => q.l.reduce((s, p) => s + (p.g.index ? p.g.index.count : p.g.attributes.position.count), 0);
    const into = { metal: [], plain: [] }, least = (f) => out.filter((q) => f(q.m)).sort((a, b) => tri(a) - tri(b)), n = () => out.length + (into.metal.length ? 1 : 0) + (into.plain.length ? 1 : 0), put = (q) => { into[q.m.isMeshStandardMaterial && q.m.metalness > 0.45 ? 'metal' : 'plain'].push(q); out.splice(out.indexOf(q), 1); };
    for (const f of [plain, (m) => (m.isMeshStandardMaterial || m.isMeshBasicMaterial) && !m.transparent && m !== M.metal && m !== M.plain]) for (const q of least(f)) { if (n() <= CALLS && into.metal.length !== 1 && into.plain.length !== 1) break; put(q); }
    // (what is of the two coloured ones already goes in with them)
    for (const [k, m] of [['metal', M.metal], ['plain', M.plain]]) { const q = into[k].length && out.find((p) => p.m === m); if (q) { out.splice(out.indexOf(q), 1); q.own = 1; into[k].push(q); } }
    for (const k in into) if (into[k].length) {
      const l = [];
      for (const q of into[k]) {
        if (q.own) { l.push(...q.l); continue; }
        const c = q.m.color, a0 = mean(q.m.map), e = q.m.emissive, s = q.m.emissiveIntensity || 0, r = c.r * a0[0] + (e ? e.r * s : 0), gg = c.g * a0[1] + (e ? e.g * s : 0), bb = c.b * a0[2] + (e ? e.b * s : 0);
        for (const p of q.l) { const n = p.g.attributes.position.count, h = new THREE.BufferGeometry(), cl = new Float32Array(n * 3), vc = q.m.vertexColors && p.g.attributes.color; for (let i = 0; i < n; i++) { cl[i * 3] = r * (vc ? vc.getX(i) : 1); cl[i * 3 + 1] = gg * (vc ? vc.getY(i) : 1); cl[i * 3 + 2] = bb * (vc ? vc.getZ(i) : 1); } for (const a in p.g.attributes) if (a !== 'color') h.setAttribute(a, p.g.attributes[a]); h.setIndex(p.g.index); h.setAttribute('color', new THREE.BufferAttribute(cl, 3)); l.push({ g: h, m4: p.m4 }); }
      }
      out.push({ m: k === 'metal' ? M.metal : M.plain, l, ro: 0 });
    }
    return out;
  }
  // what a tree of meshes shows, melted into one geometry a material, seen from `inv` (a matrix: into which space). Seen things only: no
  // sprites, no lines. A lens's own shader (a sight's reticle, a scope's picture) is plain glass here
  function* melt(root, inv) {
    root.updateMatrixWorld(true); const by = new Map(), M = mats();
    const go = (o) => {
      if (!o.visible) return;
      if (o.isMesh && o.geometry && o.geometry.attributes.position && o.geometry.attributes.position.count) {
        let m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (m && m.visible !== false && !(m.transparent && m.opacity < 0.02)) {
          if (m.isShaderMaterial || m === M.glass || (m.transparent && !m.map && m.isMeshStandardMaterial && m.opacity < 0.3)) m = M.glass;
          if (!(m.blending === THREE.AdditiveBlending)) { m = same(m); if (!by.has(m)) by.set(m, { l: [], ro: o.renderOrder || 0 }); by.get(m).l.push({ g: o.geometry, m4: inv ? new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld) : o.matrixWorld.clone() }); }
        }
      }
      for (const c of o.children) go(c);
    };
    go(root);
    const out = [...by].map(([m, q]) => ({ m, l: q.l, ro: q.ro }));
    fewer(out);
    const res = []; for (const q of out) { yield; res.push({ g: fuse(q.l), m: q.m, ro: q.ro }); } return res;
  }
  const boxOf = (parts) => { const b = new THREE.Box3(); for (const p of parts) { p.g.computeBoundingBox(); b.union(p.g.boundingBox); } return b; };
  // how large a thing is shown: as it is from 30 cm on; what is smaller a little larger than life, to be found on the floor
  const grow = (L) => (L >= 0.3 ? L : Math.max(0.12, 0.075 + 0.75 * L));
  // set to lie: the middle of its box at the origin, its longest side along x, its thinnest along y (up: the way the thin side looks, so
  // that the better side is up)
  function lay(parts, o) {
    o = o || {}; const b = boxOf(parts), s = b.getSize(V()), c = b.getCenter(V()), sz = [s.x, s.y, s.z];
    // (of two sides as long as one another, the way it was drawn stays)
    let x = 0, y = 1; for (const i of [0, 2, 1]) if (sz[i] > sz[x] + 1e-5) x = i; y = x === 1 ? 0 : 1; for (const i of [1, 2, 0]) if (i !== x && sz[i] < sz[y] - 1e-5) y = i;
    const ex = V().setComponent(x, (o.fwd && o.fwd[x]) || 1), ey = V().setComponent(y, (o.up && o.up[y]) || 1), ez = V().crossVectors(ex, ey), k = o.k || (o.true ? 1 : grow(sz[x]) / (sz[x] || 1));
    const m = new THREE.Matrix4().set(ex.x * k, ex.y * k, ex.z * k, -ex.dot(c) * k, ey.x * k, ey.y * k, ey.z * k, -ey.dot(c) * k, ez.x * k, ez.y * k, ez.z * k, -ez.dot(c) * k, 0, 0, 0, 1);
    for (const p of o.also ? parts.concat(o.also) : parts) p.g.applyMatrix4(m);
    parts.top = V(ex.y, ey.y, ez.y);   // (which way what was its top looks now: GL.stand)
    return parts;
  }
  // a finished shape: its parts, its box, what is known of it
  function tpl(key, parts, o) {
    const T = { key, t: 0, parts: parts.filter((p) => p.g.index ? p.g.index.count : p.g.attributes.position.count), half: V(), mass: o.mass || 1, mat: o.mat || 'metal', float: !!o.float, live: [], tris: 0, top: parts.top || V(0, 1, 0) };
    const b = boxOf(T.parts); b.getSize(T.half).multiplyScalar(0.5);
    for (const p of T.parts) { p.g.computeBoundingSphere(); p.g.userData.shared = true; T.tris += (p.g.index ? p.g.index.count : p.g.attributes.position.count) / 3; }
    return T;
  }

  // ================================================================================================================
  // ---- the shapes, by item. MODEL[id](b): lays its pieces on the bench; what it returns: { mass, mat, float, up, fwd } ----
  const MODEL = {};
  // (the shapes gfx.js has for what is fitted to a gun, in these materials; its lit bands are plain metal on the floor)
  const FIT = { dark: ['metal', 0x26272a], steel: ['metal', 0x6f7277], blade: ['metal', STEEL], poly: ['plain', POLY], rub: ['plain', RUBBER], metal: ['metal', STEEL_D], rim: ['metal', STEEL], glow: ['metal', BRASS] };
  const fitted = (b, name, r, cols, o) => { for (const q of G.GFX.attGeo(name, r) || []) { const f = FIT[q.m] || FIT.dark, c = cols && cols[q.m]; b.add(c && c[0] || f[0], q.g.clone(), c && c[1] !== undefined ? c[1] : f[1], Object.assign({ wear: 0.5, grime: 0.18 }, o)); } };
  const bored = (r) => (x, y, z, n, c) => { const d = Math.hypot(x, z); if (d < r * 1.7 && (n[0] * x + n[2] * z < 0 || d < r * 0.98)) { c[0] *= 0.12; c[1] *= 0.12; c[2] *= 0.12; } };

  // ---- muzzle pieces: the ones the guns wear ----
  const MUZ = {
    m_supp: ['supp', 0.021, 0.5, { dark: ['metal', 0x222326] }], m_comp: ['comp', 0.018, 0.12], m_brake: ['brake', 0.018, 0.18], m_choke: ['choke', 0.014, 0.12, { steel: ['metal', 0x6e7176] }], m_duck: ['duck', 0.014, 0.2, { steel: ['metal', 0x74736f] }], m_supp2: ['supp2', 0.027, 0.8, { dark: ['metal', 0x303338], glow: ['metal', 0x6b7078] }],
    m_flash: ['flash', 0.018, 0.1], m_amp: ['amp', 0.018, 0.2, { steel: ['shine', 0xa07a44], glow: ['metal', 0x5a2c1c] }], m_nozzle: ['nozzle', 0.018, 0.3, { steel: ['metal', 0x8a5638], glow: ['metal', 0x2a1510] }],
  };
  for (const id in MUZ) MODEL[id] = (b) => { const [n, r, kg, c] = MUZ[id]; fitted(b, n, r, c); return { mass: kg, mat: 'metal', fwd: [1, 1, -1] }; };
  // the assassin's: a slim tube wound with dark cord between two collars of browned steel, its nose drawn in
  MODEL.m_hush = (b) => {
    b.add('metal', turn([[0, 0.012], [0.008, 0.012], [0.008, 0], [0.0165, 0], [0.018, 0.002], [0.018, 0.022], [0.0165, 0.024], [0.0165, 0.142], [0.018, 0.144], [0.018, 0.158], [0.0135, 0.174], [0.0065, 0.176], [0.0045, 0.174], [0.0045, 0.15], [0, 0.15]], 22), 0x2e2723, { wear: 0.7, fn: bored(0.0045) });
    b.add('weave', coil(0.0172, 0.0021, 0.028, 0.138, 27, 5), 0x2c2621, { n: 0.3 }); b.add('metal', [turn([[0.0178, 0.0085], [0.0192, 0.0095], [0.0192, 0.0145], [0.0178, 0.0155]], 22)], GOLD_O, { wear: 0.4 });
    return { mass: 0.6, mat: 'metal' };
  };

  // ---- barrels: a chamber's end with its thread, the tube drawn in to the muzzle, the bore open at both ends ----
  const tubeB = (L, r0, r1, bore, o) => {
    o = o || {}; const t = 0.022, c = o.ch || 0.07;
    return turn([[0, 0.03], [bore * 1.5, 0.03], [bore * 1.5, 0], [r0 * 0.78, 0], [r0 * 0.82, 0.002], [r0 * 0.82, t], [r0 - 0.001, t], [r0, t + 0.001], [r0, c], [r0 * 0.9, c + 0.012], [r1 * 1.12, c + (L - c) * 0.35], [r1 * 1.02, L * 0.9]].concat(o.crown ? [[r1 * 1.02, L - 0.026], [r1 * 1.3, L - 0.024], [r1 * 1.3, L - 0.002], [r1 * 1.2, L]] : [[r1, L - 0.0015], [r1 - 0.0012, L]], [[bore * 1.35, L], [bore, L - 0.002], [bore, L - 0.03], [0, L - 0.03]]), o.seg || 24);
  };
  const thread = (r, y0, y1, n) => coil(r, 0.0009, y0, y1, n, 4);
  const BAR = (fn, kg) => (b) => { fn(b); return { mass: kg, mat: 'metal' }; };
  MODEL.b_long = BAR((b) => { b.add('metal', tubeB(0.52, 0.0135, 0.0088, 0.0042), 0x4a4c52, { wear: 0.4, fn: bored(0.0042) }); b.add('metal', [thread(0.0112, 0.003, 0.02, 8), thread(0.0087, 0.5, 0.514, 7), turn([[0.0088, 0.488], [0.0118, 0.489], [0.0118, 0.495], [0.0088, 0.496]], 20)], STEEL_D); }, 1.1);
  MODEL.b_short = BAR((b) => { b.add('metal', tubeB(0.19, 0.0155, 0.0125, 0.0046, { ch: 0.05, crown: true }), 0x2a2b2f, { wear: 0.8, fn: bored(0.0046) }); b.add('metal', [thread(0.0128, 0.003, 0.02, 8), turn([[0.0136, 0.088], [0.0165, 0.09], [0.0165, 0.1], [0.0136, 0.102]], 20)], STEEL, { wear: 0.4 }); }, 0.5);
  MODEL.b_heavy = BAR((b) => {
    b.add('metal', turn([[0, 0.03], [0.007, 0.03], [0.007, 0], [0.0155, 0], [0.016, 0.002], [0.016, 0.022], [0.021, 0.023], [0.022, 0.025], [0.022, 0.12], [0.0205, 0.126], [0.0205, 0.352], [0.0225, 0.354], [0.0225, 0.376], [0.021, 0.378], [0.007, 0.378], [0.005, 0.376], [0.005, 0.34], [0, 0.34]], 26), 0x38393e, { wear: 0.6, fn: bored(0.005) });
    b.add('metal', [thread(0.0158, 0.003, 0.02, 8), turn([[0.022, 0.04], [0.0232, 0.041], [0.0232, 0.047], [0.022, 0.048]], 26), turn([[0.022, 0.1], [0.0232, 0.101], [0.0232, 0.107], [0.022, 0.108]], 26)], STEEL, { wear: 0.3 });
  }, 2.2);
  // (eight channels milled down it: a cross-section with hollows, pushed up the bore)
  MODEL.b_fluted = BAR((b) => {
    const p = []; for (let i = 0; i < 96; i++) { const a = i / 96 * TAU, k = Math.cos(a * 8); p.push([Math.cos(a) * (0.0148 - 0.0034 * smooth(0.1, 0.75, k)), Math.sin(a) * (0.0148 - 0.0034 * smooth(0.1, 0.75, k))]); }
    b.add('metal', KT().ext(p, 0.25, 0.0008).rotateX(HX).translate(0, 0.2, 0), 0x8f9297, { grime: 0.35, fn: (x, y, z, n, c) => { if (Math.hypot(x, z) < 0.0128) { c[0] *= 0.35; c[1] *= 0.35; c[2] *= 0.37; } } });
    b.add('metal', [turn([[0, 0.03], [0.0065, 0.03], [0.0065, 0], [0.0118, 0], [0.012, 0.022], [0.0162, 0.023], [0.0165, 0.068], [0.0148, 0.077], [0, 0.077]], 24), turn([[0, 0.323], [0.0148, 0.323], [0.0128, 0.334], [0.0122, 0.41], [0.011, 0.412], [0.006, 0.412], [0.0044, 0.41], [0.0044, 0.38], [0, 0.38]], 24)], STEEL_D, { wear: 0.4, fn: bored(0.0044) });
    b.add('metal', thread(0.012, 0.003, 0.02, 8), STEEL_D);
  }, 1.0);
  MODEL.b_match = BAR((b) => { b.add('shine', tubeB(0.44, 0.0135, 0.0098, 0.004, { crown: true }), 0x9da0a4, { grime: 0.12, n: 0.08, fn: bored(0.004) }); b.add('metal', [turn([[0.0118, 0.135], [0.0142, 0.137], [0.0142, 0.151], [0.0116, 0.153]], 24), turn([[0.0102, 0.392], [0.0126, 0.394], [0.0126, 0.404], [0.0102, 0.406]], 24)], BRASS, { wear: 0.5 }); b.add('metal', thread(0.0112, 0.003, 0.02, 8), STEEL_D); }, 1.0);
  // a rod of n flats, turned about its length as it goes up
  const twistRod = (r, n, y0, y1, turns, rows) => {
    const pos = [], P = (j, k) => { const t = j / rows, a = k / n * TAU + t * turns * TAU, q = typeof r === 'function' ? r(t) : r; return [Math.cos(a) * q, y0 + (y1 - y0) * t, Math.sin(a) * q]; };
    for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) { const a = P(j, k), c = P(j, k + 1), d = P(j + 1, k), e = P(j + 1, k + 1); pos.push(...a, ...d, ...c, ...c, ...d, ...e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  };
  MODEL.b_rifled = BAR((b) => {
    b.add('metal', twistRod(0.0128, 6, 0.085, 0.372, 0.85, 40), 0x5a5d63, { wear: 0.2, grime: 0.3 });
    b.add('metal', [turn([[0, 0.03], [0.0065, 0.03], [0.0065, 0], [0.0118, 0], [0.012, 0.022], [0.0155, 0.023], [0.0158, 0.078], [0.0135, 0.086], [0, 0.086]], 24), turn([[0, 0.37], [0.0135, 0.37], [0.0142, 0.373], [0.0142, 0.404], [0.0128, 0.406], [0.0074, 0.406], [0.0058, 0.404], [0.0058, 0.36], [0, 0.36]], 24)], STEEL_D, { wear: 0.5, fn: bored(0.0058) });
    const rf = []; for (let i = 0; i < 6; i++) { const pts = []; for (let j = 0; j <= 8; j++) { const a = i / 6 * TAU + j * 0.13; pts.push([Math.cos(a) * 0.0056, 0.4055 - j * 0.004, Math.sin(a) * 0.0056]); } rf.push(KT().tubeR(pts, 0.0011, 4, false)); } b.add('metal', rf, STEEL, { grime: 0.05 }); b.add('metal', thread(0.012, 0.003, 0.02, 8), STEEL_D);
  }, 1.0);
  // forged: eight flats, the bands of the steel folded in it showing; three rings of gold wire let in
  MODEL.b_master = BAR((b) => {
    const dam = (x, y, z, n, c) => { const w = Math.sin(y * 190 + 3.2 * Math.sin(y * 31 + x * 210) + 2.4 * Math.sin(Math.atan2(z, x) * 2 + y * 17)), k = 0.62 + 0.55 * smooth(-0.35, 0.35, w); c[0] *= k; c[1] *= k; c[2] *= k * 1.02; };
    const rows = 90; b.add('metal', twistRod((t) => 0.0162 - 0.0042 * smooth(0, 0.75, t), 8, 0.03, 0.4, 0, rows), 0x7d7f84, { grime: 0.1, n: 0.06, fn: dam });
    b.add('metal', [turn([[0, 0.02], [0.0065, 0.02], [0.0065, 0], [0.0124, 0], [0.0126, 0.024], [0.0168, 0.025], [0.0168, 0.034], [0, 0.034]], 24), turn([[0, 0.396], [0.0122, 0.396], [0.0138, 0.399], [0.0138, 0.416], [0.0124, 0.418], [0.006, 0.418], [0.0044, 0.416], [0.0044, 0.39], [0, 0.39]], 24)], 0x2f3034, { wear: 0.9, fn: bored(0.0044) });
    b.add('shine', [[0.07, 0.0158], [0.078, 0.0156], [0.23, 0.0132], [0.372, 0.0122]].map(([y, r]) => turn([[r - 0.001, y - 0.0022], [r + 0.0009, y - 0.0012], [r + 0.0009, y + 0.0012], [r - 0.001, y + 0.0022]], 24)), GOLD, { n: 0.05 }); b.add('metal', thread(0.0124, 0.003, 0.02, 8), STEEL_D);
  }, 1.5);
  // a sleeve of fired clay round the steel, its glaze crazed, a chip out of its foot
  MODEL.b_ceramic = BAR((b) => {
    const cz = (x, y, z, n, c) => { const a = Math.atan2(z, x), q = Math.abs(Math.sin(a * 5 + Math.sin(y * 120) * 1.4 + y * 60)) < 0.05 || Math.abs(Math.sin(y * 150 + Math.sin(a * 4 + y * 40) * 1.9)) < 0.055; const k = q ? 0.55 : 1; c[0] *= k; c[1] *= k * 0.97; c[2] *= k * 0.9; };
    const pr = []; for (let i = 0; i <= 60; i++) { const t = i / 60; pr.push([0.0168 - 0.0026 * t, 0.075 + 0.27 * t]); }
    b.add('gloss', turn([[0.011, 0.072], [0.0158, 0.072]].concat(pr, [[0.0132, 0.348], [0.0095, 0.348]]), 40), 0xcfc7b4, { grime: 0.25, n: 0.07, fn: cz });
    b.add('metal', tubeB(0.42, 0.0135, 0.0088, 0.0044), 0x3a3b40, { wear: 0.4, fn: bored(0.0044) }); b.add('metal', [turn([[0.0135, 0.062], [0.0182, 0.063], [0.0182, 0.075], [0.0165, 0.0765]], 24), turn([[0.0136, 0.342], [0.0154, 0.3435], [0.0154, 0.353], [0.009, 0.355]], 24), thread(0.0112, 0.003, 0.02, 8)], STEEL_D, { wear: 0.6 });
  }, 0.9);
  // the launcher's: a wide pipe hooped with iron, thick at its foot, the marks of its fires at the mouth
  MODEL.b_blast = BAR((b) => {
    const R = 0.032, L = 0.27, burnt = (x, y, z, n, c) => { bored(0.024)(x, y, z, n, c); const t = smooth(L - 0.07, L, y); c[0] *= 1 - 0.25 * t; c[1] *= 1 - 0.5 * t; c[2] *= 1 - 0.55 * t; };
    b.add('metal', turn([[0, 0.03], [0.012, 0.03], [0.012, 0], [0.03, 0], [0.0335, 0.004], [0.0335, 0.05], [R, 0.056], [R, L - 0.026], [0.0375, L - 0.022], [0.0375, L - 0.004], [0.036, L], [0.0265, L], [0.0245, L - 0.003], [0.0245, L - 0.12], [0, L - 0.12]], 30), 0x3b3c3f, { wear: 0.7, fn: burnt });
    b.add('metal', [0.075, 0.13, 0.185].map((y) => turn([[R - 0.001, y - 0.007], [R + 0.0035, y - 0.0055], [R + 0.0035, y + 0.0055], [R - 0.001, y + 0.007]], 30)), 0x6b5038, { rust: 0.2, wear: 0.5 });
    b.add('metal', [KT().rbx(0.016, 0.1, 0.012, 0.002, R + 0.006, 0.13, 0), KT().prism(0.004, 0.03, [R + 0.008, 0.09, 0], [HX, 0, 0], 8), KT().prism(0.004, 0.03, [R + 0.008, 0.17, 0], [HX, 0, 0], 8)], IRON_D, { wear: 0.6 });
  }, 1.9);
  // the water-cooled: a fluted jacket between two glands of brass, its filler, its cock, a hose from end to end
  MODEL.b_water = BAR((b) => {
    const p = [], K = KT(); for (let i = 0; i < 112; i++) { const a = i / 112 * TAU, r = 0.0236 - 0.0027 * smooth(0.1, 0.75, Math.cos(a * 14)); p.push([Math.cos(a) * r, Math.sin(a) * r]); }
    b.add('metal', K.ext(p, 0.236, 0.0008).rotateX(HX).translate(0, 0.2, 0), 0x53565b, { grime: 0.3, wear: 0.3, fn: (x, y, z, n, c) => { if (Math.hypot(x, z) < 0.0222) { c[0] *= 0.55; c[1] *= 0.55; c[2] *= 0.57; } } });
    b.add('metal', [turn([[0.012, 0.069], [0.0222, 0.069], [0.0252, 0.0715], [0.0254, 0.084], [0.0232, 0.088]], 30), turn([[0.0232, 0.312], [0.0254, 0.316], [0.0252, 0.3285], [0.0222, 0.331], [0.012, 0.331]], 30), turn([[0.0245, 0.1965], [0.0249, 0.197], [0.0249, 0.203], [0.0245, 0.2035]], 30), turn([[0.0082, 0], [0.0082, 0.003], [0.0062, 0.004], [0.0062, 0.0058], [0.0078, 0.0062], [0.0078, 0.0108], [0, 0.0108]], 14).rotateX(HX).translate(0, 0.292, 0.0222), turn([[0.0052, 0], [0.0052, 0.004], [0.0036, 0.005], [0.0036, 0.0135], [0, 0.0135]], 12).rotateX(-HX).translate(0, 0.104, -0.0222)].concat([0.094, 0.306].map((y) => turn([[0.0062, 0], [0.0062, 0.003], [0.005, 0.0042], [0.005, 0.0062]], 14).rotateZ(-HX).translate(0.0222, y, 0))), BRASS, { wear: 0.4, grime: 0.24 });
    b.add('metal', K.rbx(0.0036, 0.017, 0.003, 0.0009, 0, 0.098, -0.034), STEEL); b.add('plain', K.tubeR([[0.0224, 0.094, 0], [0.0285, 0.0945, 0], [0.0325, 0.104, 0], [0.034, 0.15, 0.0015], [0.0346, 0.2, 0.002], [0.034, 0.25, 0.0015], [0.0325, 0.296, 0], [0.0285, 0.3055, 0], [0.0224, 0.306, 0]], 0.0042, 8, 34), RUBBER, { n: 0.1 });
    b.add('metal', [turn([[0, 0.03], [0.0068, 0.03], [0.0068, 0], [0.0126, 0], [0.0128, 0.024], [0.0162, 0.025], [0.0162, 0.071], [0, 0.071]], 24), turn([[0, 0.33], [0.0142, 0.33], [0.0142, 0.341], [0.0118, 0.343], [0.0112, 0.42], [0.0098, 0.422], [0.0062, 0.422], [0.0046, 0.42], [0.0046, 0.385], [0, 0.385]], 24)], STEEL_D, { wear: 0.5, fn: bored(0.0046) }); b.add('metal', thread(0.0128, 0.003, 0.02, 8), STEEL_D);
  }, 2.4);
  // iron that fell from the sky: the crossed bands etched up in it, a skin of black crust left at the foot
  MODEL.b_star = BAR((b) => {
    const wid = (x, y, z, n, c) => {
      const u = (Math.abs(n[0]) > Math.abs(n[2]) ? z : x) * 1.0, v = y; let k = 0.5; for (let i = 0; i < 3; i++) { const a = i * 1.0472 + 0.35, d = (u * Math.cos(a) + v * Math.sin(a)) * 420 + 1.6 * Math.sin(v * 70 + i * 2) * 0.4, w = Math.sin(d) * Math.sin(d * 0.37 + i); if (w > 0.35) k = Math.max(k, 0.75 + 0.35 * w); }
      const cr = smooth(0.13, 0.05, y); k *= 1 - 0.7 * cr; c[0] *= k; c[1] *= k; c[2] *= k * 1.03;
    };
    b.add('metal', twistRod((t) => 0.0165 - 0.004 * t, 6, 0.028, 0.4, 0, 120), 0x9a9ba0, { n: 0.05, grime: 0.05, fn: wid });
    b.add('metal', [turn([[0, 0.02], [0.0065, 0.02], [0.0065, 0], [0.0124, 0], [0.0126, 0.022], [0.017, 0.023], [0.0172, 0.031], [0, 0.031]], 24), turn([[0, 0.397], [0.0122, 0.397], [0.0136, 0.4], [0.0136, 0.418], [0.012, 0.42], [0.006, 0.42], [0.0045, 0.418], [0.0045, 0.39], [0, 0.39]], 24)], 0x26262a, { wear: 1, fn: bored(0.0045) }); b.add('metal', thread(0.0124, 0.003, 0.02, 8), STEEL_D);
  }, 1.6);

  // ---- cartridges: a case of brass, the bullet in it by its kind. About y, the foot of the case at y0 ----
  const TIP = {
    fmj: [[1, 0], [1, 0.006], [0.93, 0.012], [0.72, 0.019], [0.4, 0.0245], [0.12, 0.0275], [0, 0.028]], hollow: [[1, 0], [1, 0.009], [0.92, 0.0135], [0.76, 0.0175], [0.68, 0.018], [0.52, 0.018], [0.34, 0.011], [0, 0.0105]],
    spire: [[1, 0], [1, 0.005], [0.8, 0.014], [0.46, 0.024], [0.1, 0.033], [0, 0.0335]], round: [[1, 0], [1, 0.0075], [0.94, 0.012], [0.76, 0.0165], [0.42, 0.0195], [0, 0.0205]], needle: [[1, 0], [1, 0.004], [0.62, 0.0075], [0.44, 0.011], [0.4, 0.027], [0.12, 0.038], [0, 0.0385]],
    boat: [[1, 0], [1, 0.008], [0.9, 0.0155], [0.62, 0.0245], [0.22, 0.0335], [0.15, 0.034], [0.09, 0.034], [0.07, 0.031], [0, 0.031]], flat: [[1, 0], [1, 0.0095], [0.9, 0.014], [0.66, 0.0165], [0.62, 0.0168], [0, 0.0168]], stub: [[1, 0], [1, 0.0035], [0.86, 0.0085], [0.5, 0.0125], [0, 0.014]],
  };
  const RB = 0.0059;
  function cart(b, x, z, o) {
    const H = o.len || 0.052, k = RB, T = (g) => g.translate(x, o.y || 0, z), cr = o.caseR || 1.16, y1 = H - 0.012;
    b.add('metal', T(turn([[0, 0.0006], [k * 0.4, 0.0006], [k * 0.44, 0], [k * cr * 1.06, 0], [k * cr * 1.1, 0.0005], [k * cr * 1.1, 0.0018], [k * cr * 0.94, 0.0024], [k * cr * 0.94, 0.0036], [k * cr, 0.0045], [k * cr * 0.985, y1 - 0.006], [k * 1.06, y1], [k * 1.06, H], [k * 0.9, H + 0.0002]], 16)), o.case || 0xa88444, { wear: 0.2, grime: 0.28 });
    const prof = (TIP[o.tip || 'fmj']).map((p) => [p[0] * k, H - 0.0008 + p[1]]); b.add(o.mat || 'metal', T(turn(prof, 16, { crease: 0.7 })), o.col || 0x9a5e3a, Object.assign({ grime: 0.14, n: 0.08 }, o.tint ? { fn: o.tint } : {}));
    if (o.band !== undefined) b.add('plain', T(turn([[k * cr * 0.99, y1 - 0.016], [k * cr * 1.03, y1 - 0.0155], [k * cr * 1.03, y1 - 0.0115], [k * cr * 0.99, y1 - 0.011]], 16)), o.band, { n: 0.2 });
    if (o.more) o.more(b, T, H);
  }
  // five of them in a strip clip of stamped steel
  function clip(b, o) {
    const p = 0.0138, N = o.count || 5;
    for (let i = 0; i < N; i++) cart(b, (i - (N - 1) / 2) * p + (hsh(i, 5) - 0.5) * 0.0004, 0, Object.assign({}, o, { y: (hsh(i, 9) - 0.5) * 0.0012 }));
    const w = N * p + 0.004, K = KT(); b.add('metal', [K.rbx(w, 0.0095, 0.0011, 0.0004, 0, 0.0028, -0.0086), K.rbx(w, 0.0095, 0.0011, 0.0004, 0, 0.0028, 0.0086), K.rbx(w, 0.0012, 0.0178, 0.0004, 0, -0.0016, 0), K.rbx(0.0012, 0.006, 0.016, 0.0004, -w / 2, 0.001, 0), K.rbx(0.0012, 0.006, 0.016, 0.0004, w / 2, 0.001, 0)], o.clip || 0x6c6e72, { wear: 0.4, grime: 0.3, rust: 0.05 });
    return { mass: 0.15, mat: 'metal', fwd: [1, 1, 1] };
  }
  const above = (y, hex) => { const c0 = new THREE.Color(hex); return (x, yy, z, n, c) => { if (yy > y) { const k = c[0] + c[1] + c[2] > 0.001 ? 1 : 1; c[0] = c0.r * k; c[1] = c0.g * k; c[2] = c0.b * k; } }; };
  const AMMO = {
    a_hollow: { tip: 'hollow', col: 0xa4623a, tint: (x, y, z, n, c) => { if (y > 0.0625 && n[1] > -0.2 && Math.hypot(x % 0.0138, z) < 0.0032) { c[0] *= 0.3; c[1] *= 0.3; c[2] *= 0.3; } } },
    a_ap: { tip: 'spire', col: 0x3a3c42, tint: above(0.066, 0x15161a), band: 0x35506e }, a_reduced: { tip: 'stub', len: 0.04, col: 0x8f6a44, band: 0xb6ab92 }, a_match: { tip: 'boat', col: 0xa8683a, case: 0xb8964e, clip: 0x8a8d92 },
    a_toxic: { tip: 'round', mat: 'plain', col: 0x40552a, case: 0x7c7440, band: 0x54702f }, a_explo: { tip: 'flat', mat: 'plain', col: 0x7a1d18, more: (b, T, H) => b.add('metal', T(turn([[0.0032, H + 0.0158], [0.0032, H + 0.019], [0.0022, H + 0.022], [0, H + 0.0222]], 12)), BRASS) },
    a_rico: { tip: 'round', mat: 'shine', col: 0xa9acb2, band: 0x7d8086, clip: 0x45474c }, a_silver: { tip: 'round', mat: 'shine', col: 0xd4d2ca, case: 0x8c8c88, more: (b, T, H) => b.add('metal', [T(KT().rbx(0.0092, 0.0008, 0.0014, 0.0002, 0, H + 0.0125, 0)), T(KT().rbx(0.0014, 0.0008, 0.0092, 0.0002, 0, H + 0.0125, 0))], 0x3a3936) },
    a_pierce: { tip: 'needle', col: 0x7d8087, case: 0x9a7a40, band: 0x5e4a78 },
    a_bleed: { tip: 'hollow', col: 0x8e4a34, band: 0x6e1c22, more: (b, T, H) => b.add('metal', [0, 1, 2].map((i) => T(KT().rbx(0.0128, 0.013, 0.0009, 0.0002, 0, H + 0.0115, 0, [0, i * Math.PI / 3, 0]))), 0x1a1210) },
    a_hardcore: { tip: 'boat', col: 0x33363c, case: 0x2a2a2d, clip: 0x3c3d41, caseR: 1.18, more: (b, T, H) => b.add('metal', T(turn([[RB * 1.05, H - 0.004], [RB * 1.16, H - 0.0032], [RB * 1.16, H - 0.0008], [RB * 1.05, H]], 16)), GOLD_O) },
    a_drill: { tip: 'spire', col: 0x5a5c60, more: (b, T, H) => { const l = []; for (let s = 0; s < 2; s++) { const pts = []; for (let i = 0; i <= 26; i++) { const t = i / 26, a = s * Math.PI + t * 9, y = 0.004 + t * 0.026, r = RB * (y < 0.005 ? 1 : 1 - Math.pow((y - 0.005) / 0.0285, 1.35) * 0.95); pts.push([Math.cos(a) * r, H + y, Math.sin(a) * r]); } l.push(T(KT().tubeR(pts, (t) => 0.0011 * (1 - t * 0.6), 4, false))); } b.add('metal', l, STEEL); } },
    a_tracer: { tip: 'fmj', col: 0x9a5e3a, tint: above(0.066, 0x9c3d14), band: 0x9c3d14 }, a_hunter: { tip: 'round', len: 0.056, col: 0x8e5836, tint: above(0.066, 0x6b6c70), band: 0x4e5c32 },
    a_soul: { tip: 'boat', mat: 'bone', col: 0xc9bc9c, case: 0x1d1c20, clip: 0x2b2a2e, more: (b, T, H) => { b.add('metal', [0.016, 0.027].map((y) => T(turn([[RB * 1.1, y], [RB * 1.2, y + 0.0006], [RB * 1.2, y + 0.0016], [RB * 1.1, y + 0.0022]], 16))), SILVER); b.add('plain', [T(KT().ball(0.0016, [0, H + 0.0125, RB * 0.86], [1, 1.2, 0.6])), T(KT().ball(0.0013, [0.0022, H + 0.0075, RB * 0.93], [1, 1, 0.5])), T(KT().ball(0.0013, [-0.0022, H + 0.0075, RB * 0.93], [1, 1, 0.5]))], 0x14100c); } },
  };
  for (const id in AMMO) MODEL[id] = (b) => clip(b, AMMO[id]);
  // a sabot: a dart of steel in four petals of grey fibre, the petals of the middle one sprung a little
  MODEL.a_sabot = (b) => clip(b, { tip: 'needle', col: 0x9a9da2, band: 0x6c747e, more: (q, T, H) => { for (let i = 0; i < 4; i++) { const g = new THREE.CylinderGeometry(RB * 0.99, RB * 0.99, 0.017, 6, 1, false, i * HX + 0.08, HX - 0.16); q.add('plain', T(g.translate(0, H + 0.008, 0)), 0x4a4e54); } } });
  // two rounds for the launcher, a white cap on the nose of each where it feels for what it passes
  MODEL.a_prox = (b) => {
    const R = 0.0192, K = KT();
    for (const s of [-1, 1]) {
      const T = (l) => l.map((g) => g.translate(s * 0.0222, 0, 0));
      b.add('metal', T([turn([[0, 0.0006], [0.006, 0.0006], [0.0064, 0], [R * 1.04, 0], [R * 1.06, 0.0008], [R * 1.06, 0.003], [R * 0.94, 0.0036], [R * 0.94, 0.0052], [R, 0.0062], [R, 0.041], [R * 0.96, 0.0415]], 26)]), 0x96989b, { wear: 0.3, grime: 0.3 });
      b.add('metal', T([turn([[R * 0.96, 0.041], [R * 1.02, 0.042], [R * 1.02, 0.0455], [R * 0.96, 0.0465]], 26), turn([[R * 0.64, 0.079], [R * 0.69, 0.08], [R * 0.66, 0.084], [R * 0.58, 0.085]], 22)]), BRASS, { wear: 0.3 });
      b.add('metal', T([turn([[R * 0.98, 0.046], [R * 0.98, 0.055], [R * 0.92, 0.065], [R * 0.8, 0.074], [R * 0.63, 0.0802]], 26)]), 0x46525e, { grime: 0.2, n: 0.1, fn: (x, y, z, n, c) => { if (y > 0.054 && y < 0.056) { c[0] *= 0.25; c[1] *= 0.25; c[2] *= 0.25; } } }); b.add('gloss', T([turn([[R * 0.6, 0.083], [R * 0.61, 0.089], [R * 0.52, 0.0965], [R * 0.32, 0.1015], [0, 0.103]], 22)]), 0xc2bca9, { grime: 0.14, n: 0.06 });
    }
    b.add('metal', [K.rbx(0.088, 0.013, 0.0014, 0.0005, 0, 0.022, -R - 0.0006), K.rbx(0.088, 0.013, 0.0014, 0.0005, 0, 0.022, R + 0.0006), K.rbx(0.0014, 0.013, 2 * R + 0.002, 0.0005, -0.0437, 0.022, 0), K.rbx(0.0014, 0.013, 2 * R + 0.002, 0.0005, 0.0437, 0.022, 0)], 0x2c2d30, { wear: 0.6 });
    return { mass: 0.46, mat: 'metal' };
  };
  // shells of waxed paper with a head of brass, the slug's lead nose standing in the mouth
  MODEL.a_slug = (b) => {
    const R = 0.0098, p = 0.0215, K = KT();
    for (let i = 0; i < 4; i++) {
      const T = (g) => g.translate((i - 1.5) * p, (hsh(i, 4) - 0.5) * 0.0015, 0);
      b.add('metal', T(turn([[0, 0.0006], [0.003, 0.0006], [0.0032, 0], [R * 1.1, 0], [R * 1.12, 0.0006], [R * 1.12, 0.0024], [R * 1.02, 0.003], [R * 1.02, 0.0155], [R, 0.0165]], 20)), 0xa88444, { grime: 0.3 });
      b.add('plain', T(turn([[R, 0.0155], [R, 0.0605], [R * 0.93, 0.062], [R * 0.84, 0.0612], [R * 0.84, 0.05]], 20)), 0x5e2a1e, { n: 0.22, grime: 0.35 });
      b.add('metal', T(turn([[R * 0.84, 0.055], [R * 0.82, 0.062], [R * 0.66, 0.068], [R * 0.3, 0.0715], [0, 0.072]], 18)), LEAD, { n: 0.2 });
    }
    b.add('lea', [K.rbx(4 * p + 0.004, 0.017, 0.0026, 0.001, 0, 0.026, -R - 0.0014), K.rbx(4 * p + 0.004, 0.017, 0.0026, 0.001, 0, 0.026, R + 0.0014)].concat([-2, -1, 0, 1, 2].map((i) => K.rbx(0.0022, 0.017, 2 * R + 0.003, 0.0008, i * p, 0.026, 0))), LEA, { grime: 0.3 });
    return { mass: 0.2, mat: 'leather' };
  };
  // the chain round: five of them held each to the next by a link of steel, bent as a belt bends
  MODEL.a_chain = (b) => {
    const K = KT(), n = 6; for (let i = 0; i < n; i++) {
      const a = (i - 2.5) * 0.17, R = 0.085, x = Math.sin(a) * R, z = Math.cos(a) * R - R; cart(b, x, z, { tip: 'spire', col: 0x8e5836, case: 0x9c7a3e, tint: above(0.066, 0x54565c) });
      for (const y of [0.013, 0.03]) b.add('metal', turn([[RB * 1.2, y - 0.0035], [RB * 1.36, y - 0.003], [RB * 1.36, y + 0.003], [RB * 1.2, y + 0.0035]], 14).translate(x, 0, z), 0x3e4046, { wear: 0.4 });
      if (i < n - 1) { const a2 = a + 0.085; b.add('metal', [0.013, 0.03].map((y) => new THREE.TorusGeometry(0.0048, 0.0014, 5, 12).scale(1.2, 1, 1).rotateY(-a2).translate(Math.sin(a2) * R, y, Math.cos(a2) * R - R + 0.0066)), STEEL, { grime: 0.2 }); }
    }
    void K; return { mass: 0.2, mat: 'metal' };
  };

  // ---- magazines ----
  // a box magazine: its side drawn as a curve (bend: how far its foot swings forward), pressed ribs, lips over the top round, a floor plate
  function magBox(b, o) {
    const K = KT(), H = o.h, D = o.d || 0.052, W = o.w || 0.026, c = (y) => (o.bend || 0) * Math.pow((H / 2 - y) / H, 2), fr = [], bk = []; for (let i = 0; i <= 12; i++) { const y = H / 2 - H * i / 12; fr.push([D / 2 + c(y), y]); bk.unshift([-D / 2 + c(y), y]); }
    const at = (g) => { if (o.flip) g.rotateZ(Math.PI); g.translate(o.x || 0, o.y || 0, o.z || 0); return g; };
    b.add('metal', at(K.ext(fr.concat(bk), W, 0.004, null, 2)), o.col || 0x35373c, { wear: 0.35, grime: 0.25, seed: o.x || 0 });
    const ribs = []; for (const s of [-1, 1]) for (const f of o.ribs || [-0.28, 0.02, 0.32]) { const pts = []; for (let i = 0; i <= 8; i++) { const y = H * 0.36 - H * 0.74 * i / 8; pts.push([f * D + c(y), y, s * W / 2]); } ribs.push(at(K.tubeR(pts, 0.0021, 5, false).scale(1, 1, 1))); } b.add('metal', ribs, o.col || 0x35373c, { wear: 0.6 });
    const yb = -H / 2, cb = c(yb); b.add('metal', at(K.rbx(D + 0.007, 0.006, W + 0.006, 0.0018, cb, yb - 0.002, 0, [0, 0, -(o.bend || 0) * 2 / H * 0.8])), o.plate || STEEL_D, { wear: 0.6 });
    b.add('metal', [at(K.rbx(D * 0.8, 0.007, 0.0022, 0.0007, -0.002, H / 2 + 0.002, W * 0.34, [0.4, 0, 0])), at(K.rbx(D * 0.8, 0.007, 0.0022, 0.0007, -0.002, H / 2 + 0.002, -W * 0.34, [-0.4, 0, 0]))], STEEL_D, { wear: 0.6 });
    // (the top round, lying forward)
    b.add('metal', at(turn([[0, 0], [0.0068, 0], [0.0068, 0.036], [0.0058, 0.04]], 14).rotateZ(-HX).translate(-D * 0.42, H / 2 + 0.0035, 0)), 0xa88444); b.add('metal', at(turn([[0.0058, 0.04], [0.0056, 0.046], [0.0034, 0.054], [0, 0.0575]], 14).rotateZ(-HX).translate(-D * 0.42, H / 2 + 0.0035, 0)), 0x9a5e3a);
  }
  MODEL.g_ext = (b) => { magBox(b, { h: 0.25, bend: 0.045, ribs: [-0.3, 0, 0.3] }); return { mass: 0.7, mat: 'metal' }; };
  // black, a window at its foot: the last rounds in it, their noses red; a steel band over them, a thick red plate under
  MODEL.g_hot = (b) => {
    const H = 0.205, B = 0.03, c = (y) => B * Math.pow((H / 2 - y) / H, 2), K = KT(), y0 = -0.064; magBox(b, { h: H, bend: B, col: 0x232427, plate: 0x8c241c, ribs: [] });
    for (const s of [-1, 1]) b.add('metal', [-0.26, 0.02, 0.3].map((f) => { const p = []; for (let i = 0; i <= 5; i++) { const y = H * 0.36 - H * 0.44 * i / 5; p.push([f * 0.052 + c(y), y, s * 0.013]); } return K.tubeR(p, 0.0021, 5, false); }), 0x232427, { wear: 0.6 });
    b.add('plain', K.rbx(0.0425, 0.04, 0.0272, 0.0008, c(y0), y0, 0, [0, 0, -0.24]), 0x0d0d0e);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const y = y0 + (i - 1) * 0.0122, T = (g) => g.rotateZ(-HX - 0.24).translate(c(y) - 0.0195, y + 0.0045, s * 0.0099); b.add('metal', T(turn([[0, 0], [0.0052, 0], [0.0052, 0.024], [0.0042, 0.027]], 12)), 0x8a6a36); b.add('plain', T(turn([[0.0042, 0.0268], [0.0041, 0.031], [0.0026, 0.037], [0, 0.0398]], 12)), 0xb02a1e, { n: 0.1 }); }
    b.add('metal', [K.rbx(0.0555, 0.0046, 0.0292, 0.0012, c(-0.0385), -0.0385, 0, [0, 0, -0.2])], STEEL, { wear: 0.4 }); b.add('metal', K.rbx(0.061, 0.013, 0.0335, 0.003, c(-H / 2) + 0.001, -H / 2 - 0.0045, 0, [0, 0, -0.24]), 0x8c241c, { wear: 0.7 });
    return { mass: 0.6, mat: 'metal' };
  };
  // six for a revolver held in a ring by their feet: a turn of the knob beneath lets them all go
  MODEL.g_loader = (b) => {
    const K = KT(), r = 0.0168; b.add('metal', turn([[0.006, 0.0125], [0.0238, 0.0125], [0.0248, 0.0135], [0.0248, 0.0215], [0.0238, 0.0225], [0, 0.0225]], 30), 0x26272a, { wear: 0.7 });
    b.add('metal', [...Array(26)].map((_, i) => K.rbx(0.0024, 0.0066, 0.0024, 0.0006, 0.0248, 0.0175, 0).rotateY(i / 26 * TAU)), 0x26272a, { wear: 0.9 });
    b.add('metal', [turn([[0, 0], [0.0082, 0], [0.0094, 0.0012], [0.0094, 0.0088], [0.0066, 0.0108], [0.0066, 0.013]], 22), turn([[0.0046, 0.022], [0.0046, 0.046], [0.0034, 0.048], [0, 0.048]], 14)].concat([...Array(14)].map((_, i) => K.rbx(0.0014, 0.0062, 0.0018, 0.0005, 0.0095, 0.005, 0).rotateY(i / 14 * TAU))), BRASS, { wear: 0.4 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; cart(b, Math.cos(a) * r, Math.sin(a) * r, { tip: 'round', len: 0.036, y: 0.0165, col: 0x8e5a38, caseR: 1.12 }); }
    b.add('plain', turn([[0.0236, 0.034], [0.0246, 0.0345], [0.0246, 0.0385], [0.0236, 0.039]], 30), RUBBER); return { mass: 0.16, mat: 'metal' };
  };
  MODEL.g_quick = (b) => {
    magBox(b, { h: 0.15, bend: 0.014, col: 0x4a4b46 }); const K = KT();
    b.add('weave', [K.rbx(0.057, 0.024, 0.031, 0.003, 0.003, -0.032, 0)], 0x7a4a22, { n: 0.25 }); b.add('weave', K.tubeR([[0.012, -0.07, 0.013], [0.014, -0.1, 0.012], [0.017, -0.122, 0], [0.014, -0.1, -0.012], [0.012, -0.07, -0.013]], 0.0042, 7, 26), 0x7a4a22, { n: 0.3 });
    return { mass: 0.5, mat: 'metal' };
  };
  MODEL.g_dual = (b) => {
    magBox(b, { h: 0.16, bend: 0.016, z: -0.0155, y: 0.012 }); magBox(b, { h: 0.16, bend: 0.016, z: 0.0155, y: -0.012, flip: true, x: 0.012, col: 0x3c3a36 }); const K = KT();
    b.add('metal', [0.03, -0.03].map((y) => K.rbx(0.072, 0.012, 0.066, 0.003, 0.006, y, 0)), 0x5a5c61, { wear: 0.5 }); b.add('metal', [0.03, -0.03].map((y) => K.prism(0.0035, 0.074, [0.044, y, 0], [HX, 0, 0], 6)), STEEL);
    return { mass: 0.9, mat: 'metal' };
  };
  // a drum: a turned case, its rims, the ribs on its face, a winding key; a neck to go up into the gun
  function drumOf(b, r, w, o) {
    const K = KT(), ox = o.x || 0, oz = o.z || 0, T = (g) => g.rotateX(HX).translate(ox, 0, oz), h = w / 2;
    b.add('metal', T(turn([[0, -h], [r * 0.52, -h], [r * 0.56, -h + 0.003], [r * 0.93, -h + 0.003], [r * 0.99, -h + 0.007], [r, -h + 0.01], [r, h - 0.01], [r * 0.99, h - 0.007], [r * 0.93, h - 0.003], [r * 0.56, h - 0.003], [r * 0.52, h], [0, h]], 36)), o.col, { wear: 0.4, grime: 0.28 });
    b.add('metal', [-1, 1].map((s) => T(turn([[r * 0.985, s * (h - 0.012) - 0.0026], [r * 1.035, s * (h - 0.012) - 0.0014], [r * 1.035, s * (h - 0.012) + 0.0014], [r * 0.985, s * (h - 0.012) + 0.0026]], 36))), o.rim, { wear: 0.4 });
    const rib = []; for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; rib.push(xf(K.rbx(r * 0.3, 0.0036, 0.0036, 0.001, 0, 0, 0), [ox + Math.cos(a) * r * 0.745, Math.sin(a) * r * 0.745, oz + s * (h - 0.0025)], [0, 0, a])); } b.add('metal', rib, o.col, { wear: 0.8 });
    if (o.key !== 0) b.add('metal', [T(turn([[r * 0.2, h], [r * 0.2, h + 0.004], [r * 0.12, h + 0.006], [0, h + 0.006]], 16)), K.rbx(r * 0.62, 0.007, 0.004, 0.0015, ox, 0, oz + h + 0.008, [0, 0, 0.5])], o.rim, { wear: 0.6 });
  }
  const neckOf = (b, r, y, w, col) => { const K = KT(); b.add('metal', K.rbx(0.046, 0.05, w, 0.004, 0, r + y, 0), col, { wear: 0.5 }); b.add('metal', [K.rbx(0.038, 0.006, 0.0022, 0.0006, 0, r + y + 0.027, w * 0.32, [0.4, 0, 0]), K.rbx(0.038, 0.006, 0.0022, 0.0006, 0, r + y + 0.027, -w * 0.32, [-0.4, 0, 0])], STEEL_D, { wear: 0.5 }); b.add('metal', turn([[0, 0], [0.0066, 0], [0.0066, 0.034], [0.0056, 0.038], [0.0032, 0.048], [0, 0.051]], 12).rotateZ(-HX).translate(-0.022, r + y + 0.0265, 0), 0xa87c44); };
  MODEL.g_drum = (b) => { drumOf(b, 0.066, 0.05, { col: 0x3a3c41, rim: STEEL_D }); neckOf(b, 0.066, 0.012, 0.024, 0x3a3c41); return { mass: 1.4, mat: 'metal' }; };
  // two drums side by side on one neck (a saddle), brass at their rims
  MODEL.g_bottom = (b) => { for (const s of [-1, 1]) drumOf(b, 0.058, 0.044, { x: s * 0.0595, col: 0x2d2c30, rim: 0xa07c3e }); const K = KT(); b.add('metal', K.ext([[-0.03, 0.03], [0.03, 0.03], [0.024, 0.062], [0.024, 0.098], [-0.024, 0.098], [-0.024, 0.062]], 0.03, 0.004), 0x2d2c30, { wear: 0.6 }); b.add('metal', [K.rbx(0.052, 0.007, 0.034, 0.002, 0, 0.066, 0), K.rbx(0.04, 0.006, 0.003, 0.0008, 0, 0.1, 0.01, [0.4, 0, 0]), K.rbx(0.04, 0.006, 0.003, 0.0008, 0, 0.1, -0.01, [-0.4, 0, 0])], 0xa07c3e, { wear: 0.4 }); return { mass: 1.9, mat: 'metal' }; };
  // a drum that winds itself: its face cut away over the train of wheels, a mainspring, a rotor's half moon
  MODEL.g_eternal = (b) => {
    const K = KT(), r = 0.062, h = 0.022, T = (g) => g.rotateX(HX);
    b.add('metal', T(turn([[0, -h], [r * 0.9, -h], [r, -h + 0.005], [r, h - 0.004], [r * 0.97, h], [r * 0.86, h], [r * 0.84, h - 0.002], [r * 0.84, h - 0.012], [0, h - 0.012]], 40)), 0x25262b, { wear: 0.9, grime: 0.2 });
    b.add('shine', [T(turn([[r * 0.97, h - 0.0035], [r * 1.03, h - 0.0025], [r * 1.03, h], [r * 0.95, h + 0.001]], 40)), T(turn([[r * 0.99, -h + 0.006], [r * 1.03, -h + 0.007], [r * 1.03, -h + 0.0095], [r * 0.99, -h + 0.0105]], 40))], 0xa3a39f, { grime: 0.15 });
    b.add('metal', [gear(0.026, 0.003, 26, 0.004, 5).translate(-0.016, 0.012, h - 0.0085), gear(0.0165, 0.003, 18, 0.003, 4).translate(0.0245, 0.0205, h - 0.007), gear(0.0125, 0.003, 14, 0.0025).translate(0.014, -0.023, h - 0.0085)], BRASS, { wear: 0.4, grime: 0.12 });
    const sp = []; for (let i = 0; i <= 90; i++) { const t = i / 90, a = t * 5 * TAU; sp.push([-0.016 + Math.cos(a) * (0.004 + 0.0155 * t), 0.012 + Math.sin(a) * (0.004 + 0.0155 * t), h - 0.0035]); } b.add('metal', K.tubeR(sp, 0.0007, 4, false), BLUED, { grime: 0 });
    b.add('metal', K.ext(K.arcRing(0.028, 0.05, Math.PI * 1.08, Math.PI * 1.86, 16), 0.004, 0.0008).translate(0, 0, h - 0.004), 0x4b4e54, { wear: 0.9, grime: 0.25 }); b.add('gloss', [[-0.016, 0.012], [0.0245, 0.0205], [0.014, -0.023]].map(([x, y]) => K.ball(0.0021, [x, y, h - 0.0045])), 0x5a1016, { n: 0 });
    b.add('metal', [K.rbx(0.046, 0.05, 0.026, 0.004, 0, r + 0.012, -0.002), K.rbx(0.05, 0.006, 0.03, 0.002, 0, r + 0.02, -0.002)], 0x25262b, { wear: 0.9 }); return { mass: 1.6, mat: 'metal' };
  };
  // a belt of rounds in cloth loops, doubled over on itself, its end with a brass tab
  MODEL.g_belt = (b) => {
    const K = KT(), P = []; const path = new THREE.CatmullRomCurve3([[-0.13, 0, -0.02], [-0.06, 0, -0.026], [0.03, 0, -0.02], [0.082, 0, -0.012], [0.1, 0, 0.008], [0.082, 0, 0.026], [0.03, 0, 0.03], [-0.05, 0, 0.024], [-0.11, 0, 0.03]].map((p) => V(...p))), n = 27;
    for (let i = 0; i < n; i++) { const p = path.getPointAt((i + 0.5) / n); P.push(p); const m = K.xf; void m; for (const g of [turn([[0, 0], [0.0064, 0], [0.0066, 0.0022], [0.0058, 0.003], [0.0064, 0.0042], [0.0063, 0.033], [0.0056, 0.0375], [0.0056, 0.042]], 10)]) b.add('metal', g.translate(p.x, -0.026, p.z), 0xa88444, { grime: 0.32, seed: i }); b.add('metal', turn([[0.0055, 0.041], [0.0054, 0.047], [0.0034, 0.056], [0, 0.0605]], 10).translate(p.x, -0.026, p.z), i % 5 === 2 ? 0x6e2c14 : 0x935836, { grime: 0.2 }); }
    const web = (off, y0, y1) => { const pos = [], idx = [], m = 80; for (let i = 0; i <= m; i++) { const t = i / m, p = path.getPointAt(t), d = path.getTangentAt(t), w = 0.0078 + 0.001 * Math.abs(Math.sin(t * n * Math.PI)); for (const s of [-1, 1]) for (const y of [y0, y1]) pos.push(p.x - d.z * s * w, y, p.z + d.x * s * w); } for (let i = 0; i < m; i++) { const a = i * 4, c = a + 4; idx.push(a, a + 1, c, a + 1, c + 1, c, a + 2, c + 2, a + 3, a + 3, c + 2, c + 3, a + 1, a + 3, c + 1, a + 3, c + 3, c + 1, a, c, a + 2, a + 2, c, c + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    b.add('weave', web(0, -0.016, 0.003), 0x6c6146, { n: 0.25, grime: 0.35 }); b.add('metal', K.rbx(0.03, 0.017, 0.0016, 0.0006, -0.142, -0.0065, -0.0195, [0, 0.1, 0]), BRASS, { wear: 0.5 }); return { mass: 1.1, mat: 'metal' };
  };
  // a tank for fuel: a welded drum with domed ends, two straps and a carrying bar, a valve with its wheel, a gauge; its paint worn through
  MODEL.g_fuel = (b) => {
    const K = KT(), R = 0.062, H = 0.13, dome = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * HX; dome.push([Math.cos(a) * R, H + Math.sin(a) * 0.024]); }
    const pr = [[0, -H - 0.024]]; for (let i = 7; i >= 0; i--) { const a = i / 8 * HX; pr.push([Math.cos(a) * R, -H - Math.sin(a) * 0.024]); } for (let i = 1; i < 16; i++) pr.push([R, -H + 2 * H * i / 16]);
    const bare = (x, y, z, n, c) => { const q = nz2(x * 34 + 2, y * 21, z * 34) + 0.6 * smooth(0.02, 0, Math.abs(Math.abs(y) - 0.075) - 0.009), t = smooth(0.42, 0.62, q); c[0] += (0.1 - c[0]) * t; c[1] += (0.095 - c[1]) * t; c[2] += (0.09 - c[2]) * t; };
    b.add('metal', turn(pr.concat(dome.slice(0, 8), [[0.0, H + 0.024]]), 34), 0x5e2017, { grime: 0.35, rust: 0.16, fn: bare });
    b.add('metal', [-0.075, 0.075].map((y) => turn([[R, y - 0.01], [R + 0.004, y - 0.009], [R + 0.004, y + 0.009], [R, y + 0.01]], 34)).concat([K.rbx(0.012, 0.19, 0.022, 0.003, R + 0.018, 0, 0), K.rbx(0.02, 0.014, 0.022, 0.003, R + 0.008, 0.075, 0), K.rbx(0.02, 0.014, 0.022, 0.003, R + 0.008, -0.075, 0)]), IRON_D, { wear: 0.6, rust: 0.12 });
    b.add('metal', [turn([[0.016, H + 0.018], [0.016, H + 0.03], [0.011, H + 0.033], [0.011, H + 0.05], [0, H + 0.051]], 16), K.prism(0.0065, 0.05, [0.024, H + 0.04, 0], [0, 0, HX], 6), turn([[0.0065, -0.006], [0.009, -0.004], [0.009, 0.004], [0.0065, 0.006]], 12).rotateZ(HX).translate(0.047, H + 0.04, 0)], BRASS, { wear: 0.4, grime: 0.3 });
    b.add('metal', [new THREE.TorusGeometry(0.02, 0.0034, 7, 22).rotateX(HX).translate(0, H + 0.062, 0), K.rbx(0.04, 0.004, 0.005, 0.001, 0, H + 0.062, 0), K.rbx(0.005, 0.004, 0.04, 0.001, 0, H + 0.062, 0), K.prism(0.003, 0.016, [0, H + 0.056, 0], null, 8)], 0x6a1d16, { wear: 0.8 });
    b.add('metal', turn([[0, 0], [0.017, 0], [0.018, 0.002], [0.018, 0.009], [0.016, 0.0105], [0.0152, 0.0085], [0, 0.0085]], 20).rotateX(HX).translate(0, 0.02, R - 0.001), BRASS); b.add('plain', [new THREE.CircleGeometry(0.0148, 18).translate(0, 0.02, R + 0.0078)], 0xb5ac94); b.add('plain', [K.rbx(0.0014, 0.011, 0.0008, 0.0002, 0.002, 0.0235, R + 0.0082, [0, 0, -0.5])], 0x1a1614);
    return { mass: 4, mat: 'metal', fwd: [1, 1, 1] };
  };

  // ---- what hangs under the barrel ----
  const UND = { u_vgrip: ['vgrip', 0.25, 'plain'], u_laser: ['laser', 0.2], u_bipod: ['bipod', 0.5], u_stab: ['gyro', 0.5] };
  for (const id in UND) MODEL[id] = (b) => { fitted(b, UND[id][0], undefined, { glow: ['metal', id === 'u_laser' ? 0x5a1412 : BRASS] }); return { mass: UND[id][1], mat: 'metal' }; };
  // what holds it to the rail: a jaw down either side, drawn together by two bolts (y: its foot, L: its length)
  const jaws = (b, y, L, hex) => { const K = KT(), l = []; for (const s of [-1, 1]) l.push(K.ext([[0, 0], [0.0036, 0.0006], [0.0044, 0.006], [0.0012, 0.0105], [-0.0014, 0.0085], [0.0006, 0.005]].map((p) => [p[0] * s, p[1]]), L, 0.0006).translate(s * 0.0112, y, 0)); b.add('metal', l, hex, { wear: 0.8 }); b.add('metal', [-1, 1].flatMap((q) => [K.prism(0.0017, 0.03, [0, y + 0.0045, q * L * 0.3], [0, 0, HX], 8), K.prism(0.0038, 0.003, [0.0165, y + 0.0045, q * L * 0.3], [0, 0, HX], 6), K.prism(0.0034, 0.0026, [-0.0162, y + 0.0045, q * L * 0.3], [0, 0, HX], 10)]), STEEL_D, { wear: 0.5 }); };
  // a hand laid against a slope: a wedge that runs forward and down, a palm swell behind, ribs across its face, a screw at either end
  MODEL.u_agrip = (b) => {
    const K = KT(), side = [[0.058, 0.0], [0.058, -0.007], [0.044, -0.0125], [0.0, -0.034], [-0.022, -0.0495], [-0.034, -0.0535], [-0.043, -0.0495], [-0.046, -0.04], [-0.0455, -0.026], [-0.05, -0.012], [-0.055, -0.006], [-0.055, 0.0]], T = (g) => g.rotateY(HX);
    b.add('plain', T(K.ext(side, 0.021, 0.0055, null, 4)), 0x26272b, { grime: 0.42, n: 0.22, fn: (x, y, z, n, c) => { const t = 0.55 * sm(0.0085, 0.0115, Math.abs(x)) * sm(-0.012, -0.03, y); mixTo(c, 0x4a4742, t); } });
    const rib = []; for (let i = 0; i < 9; i++) { const t = i / 8; rib.push(T(K.rbx(0.0024, 0.0036, 0.0225, 0.0009, 0.036 - 0.055 * t, -0.0185 - 0.0275 * t, 0, [0, 0, 0.5]))); } b.add('plain', rib, 0x17181a, { grime: 0.3 });
    b.add('plain', [T(K.rbx(0.108, 0.005, 0.0235, 0.0012, 0.0015, 0.0018, 0))], 0x1f2023, { grime: 0.35 }); jaws(b, 0.004, 0.092, 0x2a2b2f); return { mass: 0.22, mat: 'metal' };
  };
  // a stop for the hand: a fin no longer than a finger, ribs of rubber down its back
  MODEL.u_handstop = (b) => {
    const K = KT(), T = (g) => g.rotateY(HX), side = [[0.034, 0], [0.034, -0.0045], [0.019, -0.0085], [0.0065, -0.0195], [-0.0005, -0.0345], [-0.0065, -0.0385], [-0.013, -0.0365], [-0.0148, -0.0295], [-0.0125, -0.0175], [-0.0165, -0.0085], [-0.034, -0.0045], [-0.034, 0]];
    b.add('metal', T(K.ext(side, 0.019, 0.0016, null, 2)), 0x2b2c31, { wear: 1.1, grime: 0.25 });
    const rib = []; for (let i = 0; i < 5; i++) { const t = i / 4; rib.push(T(K.rbx(0.0024, 0.0022, 0.0165, 0.0008, 0.0135 - 0.0125 * t, -0.0125 - 0.0195 * t, 0, [0, 0, 1.0 + 0.12 * i]))); } b.add('plain', rib, RUBBER, { grime: 0.3 });
    jaws(b, -0.0022, 0.06, 0x232428); return { mass: 0.12, mat: 'metal' };
  };
  // a second gun: a short launcher on a rail clamp, a bomb's nose in its mouth, its lock at the back
  MODEL.u_twin = (b) => {
    const K = KT(), L = 0.15, R = 0.0235;
    b.add('metal', turn([[0, 0], [0.02, 0], [0.025, 0.003], [0.025, 0.034], [R, 0.037], [R, L - 0.018], [0.0258, L - 0.015], [0.0258, L - 0.002], [0.0245, L], [0.0198, L], [0.0186, L - 0.002], [0.0186, L - 0.05], [0, L - 0.05]], 30).rotateX(-HX), 0x3a3b40, { wear: 0.6, fn: (x, y, z, n, c) => { if (Math.hypot(x, y) < 0.019 && z < -L + 0.05) { c[0] *= 0.15; c[1] *= 0.15; c[2] *= 0.15; } } });
    b.add('metal', turn([[0.0165, L - 0.045], [0.017, L - 0.02], [0.0135, L - 0.008], [0.006, L + 0.0035], [0, L + 0.0045]], 22).rotateX(-HX), 0x5c5a34, { grime: 0.3 }); b.add('metal', turn([[0.0172, L - 0.026], [0.0176, L - 0.025], [0.0176, L - 0.021], [0.017, L - 0.02]], 22).rotateX(-HX), BRASS);
    b.add('metal', [K.rbx(0.024, 0.014, 0.1, 0.003, 0, 0.03, -0.07), K.rbx(0.034, 0.01, 0.07, 0.002, 0, 0.041, -0.07), K.rbx(0.007, 0.014, 0.07, 0.0015, 0.0165, 0.048, -0.07), K.rbx(0.007, 0.014, 0.07, 0.0015, -0.0165, 0.048, -0.07), K.prism(0.0038, 0.046, [0, 0.043, -0.05], [0, 0, HX], 6), K.prism(0.0038, 0.046, [0, 0.043, -0.09], [0, 0, HX], 6)], 0x26272a, { wear: 0.7 });
    b.add('metal', [K.rbx(0.02, 0.026, 0.014, 0.003, 0, 0.006, 0.006), K.rbx(0.008, 0.02, 0.007, 0.002, 0, 0.026, 0.011, [0.5, 0, 0]), K.tubeR([[0.012, 0.016, 0], [0.026, 0.02, -0.02], [0.026, 0.012, -0.06]], 0.0016, 5, 10)], STEEL, { wear: 0.3 }); b.add('metal', [0.052, 0.062, 0.072].map((y) => turn([[R, y - 0.002], [R + 0.0022, y - 0.001], [R + 0.0022, y + 0.001], [R, y + 0.002]], 30).rotateX(-HX)), 0x7b5a38, { wear: 0.4 });
    return { mass: 1.3, mat: 'metal' };
  };

  // ---- stocks: the butt at -x, where it meets the gun at +x ----
  const butt = (pts, w, bev, holes) => KT().ext(pts, w, bev, holes, 3);
  MODEL.k_heavy = (b) => {
    const K = KT(); b.add('wood', butt([[0.13, 0.018], [0.13, -0.024], [0.085, -0.034], [0.04, -0.03], [-0.02, -0.052], [-0.13, -0.092], [-0.142, -0.085], [-0.142, 0.026], [-0.13, 0.032], [0.02, 0.026]], 0.046, 0.012), 0x5e3820, { grime: 0.35, uv: 0.8 });
    b.add('metal', [K.ext([[-0.142, -0.09], [-0.138, 0.032], [-0.152, 0.03], [-0.158, 0.004], [-0.158, -0.06], [-0.154, -0.088]], 0.049, 0.005, null, 2), K.rbx(0.03, 0.05, 0.05, 0.004, 0.122, -0.004, 0), K.rbx(0.018, 0.1, 0.0485, 0.005, -0.075, -0.024, 0, [0, 0, -0.02])], 0x4d4c49, { wear: 0.6, rust: 0.1 }); b.add('metal', [K.prism(0.0045, 0.052, [0.122, 0.002, 0], [HX, 0, 0], 8), K.prism(0.0045, 0.051, [-0.075, -0.02, 0], [HX, 0, 0], 8), K.prism(0.012, 0.0482, [-0.11, -0.03, 0], [HX, 0, 0], 16)], BRASS, { wear: 0.4 }); return { mass: 1.5, mat: 'wood', float: true };
  };
  MODEL.k_light = (b) => {
    const K = KT(), hole = [[-0.03, -0.004], [-0.108, -0.006], [-0.112, -0.052], [-0.098, -0.054], [-0.036, -0.026]];
    b.add('wood', butt([[0.13, 0.016], [0.13, -0.018], [0.09, -0.032], [0.055, -0.03], [-0.02, -0.044], [-0.118, -0.078], [-0.13, -0.074], [-0.13, 0.014], [-0.12, 0.018], [0.02, 0.018]], 0.03, 0.008, [hole]), 0x9a7446, { grime: 0.28 });
    b.add('lea', K.ext([[-0.13, -0.078], [-0.127, 0.018], [-0.138, 0.017], [-0.142, 0], [-0.142, -0.06], [-0.139, -0.077]], 0.032, 0.004, null, 2), LEA_D); b.add('metal', [K.rbx(0.018, 0.038, 0.034, 0.003, 0.124, -0.001, 0), K.prism(0.0035, 0.037, [0.124, 0, 0], [HX, 0, 0], 8)], STEEL_D, { wear: 0.5 }); return { mass: 0.4, mat: 'wood', float: true };
  };
  MODEL.k_tac = (b) => {
    const K = KT(); b.add('metal', turn([[0, 0], [0.013, 0], [0.0145, 0.002], [0.0145, 0.016], [0.0132, 0.017], [0.0132, 0.21], [0.012, 0.212], [0, 0.212]], 22).rotateZ(HX).translate(0.14, 0.012, 0), 0x303136, { wear: 0.7 }); b.add('metal', [K.rbx(0.12, 0.007, 0.007, 0.0015, 0.055, -0.002, 0)].concat([0, 1, 2, 3, 4].map((i) => K.prism(0.0032, 0.0085, [0.1 - i * 0.022, -0.002, 0], [HX, 0, 0], 8))), 0x18181a);
    b.add('plain', butt([[0.02, 0.033], [0.03, 0.026], [0.03, -0.004], [0.012, -0.012], [-0.05, -0.02], [-0.088, -0.074], [-0.108, -0.074], [-0.108, 0.034]], 0.038, 0.008, [[[-0.052, -0.026], [-0.096, -0.008], [-0.096, -0.055]]]), POLY, { n: 0.1, grime: 0.15 }); b.add('plain', K.ext([[-0.108, -0.077], [-0.107, 0.036], [-0.12, 0.034], [-0.125, 0], [-0.125, -0.05], [-0.12, -0.076]], 0.041, 0.004, null, 2), RUBBER); b.add('plain', [0, 1, 2, 3, 4, 5, 6].map((i) => K.rbx(0.003, 0.004, 0.041, 0.001, -0.1245, 0.022 - i * 0.0135, 0)), 0x0c0c0c);
    b.add('metal', [K.rbx(0.05, 0.007, 0.012, 0.002, -0.004, -0.016, 0, [0, 0, 0.22]), K.prism(0.003, 0.042, [0.012, -0.004, 0], [HX, 0, 0], 8)], STEEL_D, { wear: 0.6 }); b.add('metal', new THREE.TorusGeometry(0.009, 0.0022, 6, 14).translate(-0.086, -0.066, 0.021), STEEL_D); return { mass: 0.6, mat: 'metal' };
  };
  // hydraulic: a bright rod in its spring between two blocks, a damper slung under, a thick grooved pad
  MODEL.k_buffer = (b) => {
    const K = KT(), Y = 0.012, X = (g) => g.rotateZ(HX).translate(0.14, Y, 0), bar = (a, c, r, n) => { const dx = c[0] - a[0], dy = c[1] - a[1]; return K.prism(r, Math.hypot(dx, dy), [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, 0], [0, 0, Math.atan2(-dx, dy)], n || 18); };
    b.add('shine', X(turn([[0, 0.02], [0.0088, 0.02], [0.0088, 0.178], [0, 0.178]], 20)), 0xa3a6aa, { grime: 0.08, n: 0.05 }); b.add('metal', X(coil(0.0134, 0.0021, 0.041, 0.166, 15, 5)), 0x4a4c51, { wear: 0.3 });
    b.add('metal', [K.rbx(0.032, 0.044, 0.042, 0.007, 0.126, Y, 0), K.rbx(0.034, 0.042, 0.04, 0.007, -0.044, Y, 0)], 0x26272a, { wear: 0.8 }); b.add('metal', [X(turn([[0.009, 0.031], [0.0172, 0.031], [0.0182, 0.032], [0.0182, 0.039], [0.0172, 0.04], [0.009, 0.04]], 24)), X(turn([[0.009, 0.166], [0.0168, 0.166], [0.0168, 0.17], [0.009, 0.17]], 22))], BRASS, { wear: 0.4 });
    b.add('plain', butt([[-0.05, 0.033], [-0.1, 0.0355], [-0.1, -0.079], [-0.084, -0.079], [-0.078, -0.064], [-0.066, -0.026], [-0.052, -0.012], [-0.05, 0.0]], 0.036, 0.006, [[[-0.078, 0.004], [-0.09, 0.004], [-0.09, -0.05], [-0.0855, -0.05]]]), POLY, { n: 0.1, grime: 0.15 });
    b.add('plain', K.ext([[-0.1, -0.081], [-0.099, 0.037], [-0.121, 0.035], [-0.126, 0], [-0.126, -0.052], [-0.121, -0.08]], 0.043, 0.005, null, 2), RUBBER); b.add('plain', [-0.105, -0.111].map((x) => K.rbx(0.0024, 0.112, 0.0438, 0.0006, x, -0.022, 0)), 0x0a0a0a);
    b.add('plain', K.rbx(0.134, 0.0105, 0.028, 0.004, 0.036, 0.0348, 0), POLY, { n: 0.1 }); b.add('plain', K.rbx(0.108, 0.003, 0.019, 0.0014, 0.036, 0.041, 0), RUBBER);
    const A = [0.122, -0.021], C = [-0.074, -0.044], at = (t) => [A[0] + (C[0] - A[0]) * t, A[1] + (C[1] - A[1]) * t]; b.add('metal', bar(at(0.06), at(0.55), 0.0092), 0x303136, { wear: 0.6 }); b.add('metal', [bar(at(0.045), at(0.095), 0.0102), bar(at(0.52), at(0.57), 0.0102), K.prism(0.0028, 0.006, [at(0.3)[0], at(0.3)[1] - 0.011, 0], null, 8)], BRASS, { wear: 0.4 }); b.add('shine', bar(at(0.56), at(0.97), 0.0044, 12), 0xa3a6aa, { grime: 0.08 });
    b.add('metal', [K.ext([[0.137, -0.006], [0.112, -0.006], [0.115, -0.028], [0.129, -0.028]], 0.0142, 0.0014, null, 1), K.prism(0.0036, 0.017, [A[0], A[1], 0], [HX, 0, 0], 12)], STEEL_D, { wear: 0.6 }); return { mass: 1.1, mat: 'metal' };
  };
  MODEL.k_skel = (b) => {
    const K = KT(); b.add('metal', K.ext([[0.13, 0.018], [0.13, -0.02], [0.112, -0.022], [-0.02, -0.036], [-0.118, -0.088], [-0.132, -0.088], [-0.132, 0.03], [-0.118, 0.03]], 0.012, 0.0025, [[[0.085, -0.008], [0.085, 0.008], [-0.03, 0.017], [-0.03, -0.022]], [[-0.044, 0.018], [-0.116, 0.019], [-0.116, -0.036]], [[-0.044, -0.034], [-0.044, 0.003], [-0.108, -0.045], [-0.114, -0.072]]]), 0x6f7277, { wear: 0.7, grime: 0.25 });
    b.add('metal', [K.rbx(0.026, 0.042, 0.03, 0.004, 0.128, -0.001, 0), K.rbx(0.008, 0.118, 0.028, 0.003, -0.134, -0.029, 0)], 0x34353a, { wear: 0.8 }); b.add('plain', K.rbx(0.01, 0.116, 0.034, 0.004, -0.142, -0.029, 0), RUBBER); b.add('lea', KT().tubeR([[-0.03, 0.021, 0], [-0.07, 0.024, 0], [-0.108, 0.026, 0]], 0.0105, 10, 10), LEA_D, { grime: 0.3 }); b.add('metal', [K.prism(0.004, 0.034, [0.128, 0.008, 0], [HX, 0, 0], 8), K.prism(0.004, 0.034, [0.128, -0.01, 0], [HX, 0, 0], 8)], STEEL); return { mass: 0.6, mat: 'metal' };
  };
  // a pad for the cheek: a saddle of stuffed hide with a thong laced under it, two buckles
  MODEL.k_cheek = (b) => {
    const K = KT(), pos = [], idx = [], nu = 26, nv = 22, W = 0.075, R = 0.03;
    const f = (u, v, s) => { const x = (u - 0.5) * 2 * W * (1 - 0.05 * Math.pow(Math.abs(v - 0.5) * 2, 4)), a = (v - 0.5) * 4.0, puff = s ? 0.0095 * Math.pow(Math.max(0, Math.cos(a * 0.72)), 0.7) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u - 0.5) * 2, 6)), 0.6) * (1 - 0.35 * Math.pow(Math.max(0, Math.cos((u - 0.5) * TAU * 1.5 + Math.PI)), 6)) : 0, r = R + (s ? 0.003 + puff : 0); return [x, Math.cos(a) * r * 1.15 - (Math.abs(a) > 1.6 ? 0.004 : 0), Math.sin(a) * r * 0.82]; };
    for (const s of [1, 0]) { const o = pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...f(i / nu, j / nv, s)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, c = a + nu + 1; if (s) idx.push(a, c, a + 1, a + 1, c, c + 1); else idx.push(a, a + 1, c, a + 1, c + 1, c); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); b.add('lea', g, 0x5a4028, { grime: 0.3 });
    const rim = []; for (const v of [0, 1]) { const p = []; for (let i = 0; i <= 10; i++) p.push(f(i / 10, v, 0)); rim.push(K.tubeR(p, 0.003, 6, 20)); } for (const u of [0.004, 0.996]) { const p = []; for (let i = 0; i <= 14; i++) p.push(f(u, i / 14, 0)); rim.push(K.tubeR(p, 0.0032, 6, 28)); } b.add('lea', rim, LEA_D, { n: 0.2 });
    const lace = []; for (let i = 0; i <= 7; i++) { const u = 0.1 + i * 0.114, a = f(u, i % 2, 0), c = f(u + 0.057, (i + 1) % 2, 0); a[1] -= 0.004; c[1] -= 0.004; lace.push(a, c); } b.add('lea', K.tubeR(lace.slice(0, 14), 0.0018, 5, false), 0x8a6a42); b.add('metal', [0.14, 0.86].map((u) => { const p = f(u, 0.985, 1); return new THREE.TorusGeometry(0.0065, 0.0014, 5, 12).translate(p[0], p[1] + 0.004, p[2] + 0.002); }), BRASS); return { mass: 0.25, mat: 'leather', float: true };
  };
  // a stock like a wing: a spine of steel and the vanes of a feather off it, thin as horn
  MODEL.k_gale = (b) => {
    const K = KT(), sp = (t) => [0.12 - 0.25 * t, 0.014 + 0.012 * Math.sin(t * Math.PI) - 0.004 * t, 0];
    b.add('metal', K.tubeR([0, 0.2, 0.4, 0.6, 0.8, 1].map(sp), (t) => 0.0072 - 0.0022 * t, 10, 30), 0x6d7076, { wear: 0.4 });
    const vane = []; for (let i = 0; i < 9; i++) { const t = 0.2 + i * 0.094, p = sp(t), L = 0.052 + 0.044 * Math.sin(Math.min(1, t * 1.05) * HX), a = 0.72 - i * 0.03; const o = [[0, 0.003], [0.013, 0.001], [0.0155, -L * 0.45], [0.009, -L * 0.88], [0.001, -L], [-0.003, -L * 0.8], [-0.0035, -L * 0.3]]; vane.push(xf(K.ext(o, 0.0046, 0.0016, null, 2), [p[0], p[1] - 0.002, (i % 2 - 0.5) * 0.0036], [0, 0, -a])); }
    b.add('bone', vane, 0xb9ab8c, { grime: 0.42, n: 0.25, fn: (x, y, z, n, c) => { const k = 1 - 0.35 * smooth(-0.02, -0.075, y); c[0] *= k; c[1] *= k; c[2] *= k; } });
    b.add('metal', [K.rbx(0.026, 0.036, 0.028, 0.004, 0.122, 0.006, 0), K.ext([[-0.126, 0.024], [-0.134, 0.022], [-0.141, -0.01], [-0.139, -0.062], [-0.13, -0.074], [-0.125, -0.07], [-0.131, -0.03]], 0.02, 0.003, null, 2)], 0x3b3d42, { wear: 0.9 }); b.add('metal', [K.prism(0.0036, 0.031, [0.122, 0.006, 0], [HX, 0, 0], 8)], BRASS); return { mass: 0.35, mat: 'metal' };
  };

  // ---- triggers: the lock's two plates, the trigger in its guard, sear and spring, pins ----
  function lock(b, o) {
    const K = KT(), col = o.col || STEEL_D, side = K.ext([[-0.036, 0.002], [0.034, 0.002], [0.037, 0.006], [0.037, 0.018], [0.014, 0.026], [-0.03, 0.026], [-0.037, 0.02]], 0.0022, 0.0006, [K.circle(-0.024, 0.017, 0.0034, 10).reverse(), K.rrect(0.018, 0.012, 0.018, 0.0062, 0.0028, 3).reverse()]);
    b.add('metal', [side.clone().translate(0, 0, 0.0078), side.translate(0, 0, -0.0078)], col, { wear: 0.7, grime: 0.24, rust: o.rust || 0 });
    b.add('metal', [K.prism(0.0026, 0.0205, [-0.003, 0.0105, 0], [HX, 0, 0], 10), K.prism(0.0026, 0.0205, [-0.03, 0.0085, 0], [HX, 0, 0], 10), K.prism(0.0022, 0.0205, [0.031, 0.0145, 0], [HX, 0, 0], 10)], o.pin || STEEL, { wear: 0.3 });
    if (!o.noGuard) b.add('metal', K.ext(K.arcRing(0.0252, 0.0282, Math.PI * 1.02, Math.PI * 1.98, 18), 0.0105, 0.0008).scale(1.12, 1, 1).translate(0.001, 0.003, 0), o.guard || col, { wear: 0.7, grime: 0.2 });
    if (!o.bare) { b.add('metal', [K.ext([[0.006, 0.016], [0.013, 0.012], [0.028, 0.013], [0.03, 0.017], [0.016, 0.02], [0.01, 0.03], [0.004, 0.036], [-0.002, 0.034], [0.003, 0.028]], 0.0062, 0.001), K.rbx(0.026, 0.0042, 0.0058, 0.001, -0.012, 0.0195, 0, [0, 0, -0.08])], o.sear || STEEL, { wear: 0.4 }); b.add('metal', xf(coil(0.0031, 0.0007, 0, 0.018, 6.5, 4), [-0.026, 0.0115, 0], [0, 0, -1.1]), 0x9a9da2, { grime: 0.05 }); }
    const T = (g) => g.translate(o.tx || 0, 0, 0); if (o.blade) b.add(o.bm || 'metal', T(K.ext(o.blade, o.bw || 0.0068, 0.0016, o.bh, 2)), o.bcol || STEEL, Object.assign({ wear: 0.35, grime: 0.12 }, o.bo));
  }
  const CURVED = [[-0.0055, 0.011], [0.0035, 0.011], [0.0032, 0.002], [0.0022, -0.006], [0.0042, -0.013], [0.0088, -0.0185], [0.0066, -0.0212], [0.0006, -0.0168], [-0.0032, -0.009], [-0.0042, 0]];
  const TRG = (fn, kg) => (b) => { fn(b, KT()); return { mass: kg || 0.2, mat: 'metal' }; };
  MODEL.t_match = TRG((b, K) => { lock(b, { col: 0x6c6f74, blade: [[-0.004, 0.011], [0.004, 0.011], [0.004, -0.021], [0.0024, -0.0225], [-0.0022, -0.0225], [-0.0038, -0.021]], bcol: 0xa7702c, bm: 'metal', bh: [K.circle(0, -0.015, 0.0019, 8).reverse(), K.circle(0, -0.0085, 0.0019, 8).reverse(), K.circle(0, -0.002, 0.0017, 8).reverse()] }); b.add('metal', [K.prism(0.0026, 0.012, [0.014, -0.006, 0], [0, 0, HX * 0.86], 6), K.prism(0.0015, 0.018, [0.01, -0.0065, 0], [0, 0, HX * 0.86], 8)], BRASS); });
  MODEL.t_hair = TRG((b) => { const th = [[-0.0022, 0.011], [0.0022, 0.011], [0.0014, 0.001], [0.0012, -0.008], [0.004, -0.0165], [0.0022, -0.0178], [-0.001, -0.009], [-0.0014, 0]]; lock(b, { col: 0x54565c, blade: th, bw: 0.0036, tx: 0.0085, bcol: 0xa2a5aa }); b.add('metal', KT().ext(CURVED.map((p) => [p[0] * 0.8, p[1]]), 0.0056, 0.0014, null, 2).translate(-0.01, 0, 0), 0x7c7f85, { wear: 0.4 }); b.add('metal', KT().prism(0.0022, 0.014, [-0.0005, 0.003, 0], null, 8), BRASS); });
  // (a plate with a selector's lever on it, three stamped marks, the auto sear standing over the lock)
  MODEL.t_auto = TRG((b, K) => { lock(b, { col: 0x3c3e43, blade: CURVED }); b.add('metal', [K.prism(0.0085, 0.004, [-0.024, 0.0165, 0.0108], [HX, 0, 0], 18), K.rbx(0.026, 0.0062, 0.0042, 0.0016, -0.0125, 0.0205, 0.0128, [0, 0, 0.32]), K.ball(0.0042, [-0.0015, 0.0243, 0.0128], [1, 1, 0.8])], 0x9c9fa4, { wear: 0.4 }); b.add('metal', [K.ext([[-0.034, 0.026], [-0.02, 0.026], [-0.016, 0.04], [-0.006, 0.044], [-0.008, 0.048], [-0.022, 0.044], [-0.032, 0.034]], 0.005, 0.001), K.prism(0.0022, 0.0205, [-0.026, 0.0295, 0], [HX, 0, 0], 8)], STEEL, { wear: 0.4 }); b.add('plain', [0, 1, 2].map((i) => K.prism(0.0013, 0.0008, [-0.004 + i * 0.0065, 0.0075 + (i === 1 ? 0.0006 : 0), 0.0091], [HX, 0, 0], 8)), 0x8a2a1c); }, 0.35);
  // a bolt: its lugs, the extractor's claw, a handle bent down to a ball
  MODEL.t_bolt = TRG((b, K) => {
    b.add('shine', turn([[0, 0.0035], [0.0055, 0.0035], [0.006, 0], [0.0105, 0], [0.011, 0.001], [0.011, 0.012], [0.0098, 0.013], [0.0098, 0.016], [0.0112, 0.0175], [0.0112, 0.098], [0.0125, 0.1], [0.0125, 0.118], [0.0105, 0.124], [0.0072, 0.126], [0.0072, 0.134], [0.0055, 0.137], [0, 0.137]], 24), 0x8d9095, { n: 0.08, grime: 0.18 });
    b.add('metal', [K.rbx(0.0062, 0.013, 0.031, 0.0018, 0, 0.0075, 0), K.rbx(0.0045, 0.058, 0.0035, 0.001, 0.0118, 0.032, 0)], 0x6a6d72, { wear: 0.6 }); b.add('metal', [K.tubeR([[0, 0.109, 0.009], [0, 0.109, 0.024], [0, 0.103, 0.044], [0, 0.1, 0.056]], (t) => 0.0052 - 0.0012 * t, 10, 14), K.ball(0.0105, [0, 0.0985, 0.064])], 0x4a4c51, { wear: 0.7 }); b.add('metal', [0, 1, 2, 3, 4].map((i) => turn([[0.0112, 0.05 + i * 0.008], [0.0112, 0.0525 + i * 0.008]], 20)), 0x2a2b2e, { n: 0 });
  }, 0.4);
  // the killer's: browned black, a hooked trigger ground thin, a wrap of red cord on the guard, a notch for each
  MODEL.t_crit = TRG((b, K) => { lock(b, { col: 0x1f1d1e, guard: 0x1f1d1e, pin: 0x7a6a50, blade: [[-0.0055, 0.011], [0.004, 0.011], [0.0026, 0.001], [0.0004, -0.007], [0.0022, -0.0145], [0.0098, -0.0215], [0.0142, -0.0218], [0.007, -0.0262], [-0.0012, -0.021], [-0.0046, -0.0105], [-0.0046, 0]], bw: 0.0056, bcol: 0xa09c94, sear: 0x55504c }); const w = []; for (let i = 0; i < 9; i++) { const a = Math.PI * (1.28 + i * 0.03); w.push(xf(new THREE.TorusGeometry(0.0062, 0.0013, 5, 12).scale(0.5, 1, 1), [Math.cos(a) * 0.0267 * 1.12, 0.003 + Math.sin(a) * 0.0267, 0], [0, HX, 0]).applyMatrix4(new THREE.Matrix4())); } b.add('weave', w, 0x6a1a18, { n: 0.3 }); b.add('metal', [0, 1, 2, 3, 4, 5].map((i) => K.rbx(0.0011, 0.006, 0.0007, 0.0002, -0.012 + i * 0.0038, 0.0215, 0.0091, [0, 0, i === 5 ? 0.9 : 0.06 * (i % 2)])), 0xa09c94, { n: 0 }); }, 0.22);
  // a coil: copper wound on an iron core between two plates of fibre, its leads to brass posts
  MODEL.t_charge = TRG((b, K) => {
    for (const s of [-1, 1]) { b.add('metal', [0.0135, 0.0115, 0.0135].map((r, k) => coil(r, 0.00125, -0.024 + (k === 1 ? 0.0012 : 0), 0.024 - (k === 1 ? 0.0012 : 0), 19, 5)).slice(0, 2).map((g) => g.translate(0, 0, s * 0.0185)), 0x9e5a34, { n: 0.1, grime: 0.25 }); b.add('metal', turn([[0, -0.034], [0.006, -0.034], [0.0066, -0.0333], [0.0066, 0.0333], [0.006, 0.034], [0, 0.034]], 14).translate(0, 0, s * 0.0185), 0x45474c, { wear: 0.5 }); }
    b.add('plain', [K.rbx(0.036, 0.0045, 0.076, 0.0015, 0, 0.0268, 0), K.rbx(0.036, 0.0045, 0.076, 0.0015, 0, -0.0268, 0)], 0x3a2618, { n: 0.25 }); b.add('metal', [K.rbx(0.014, 0.006, 0.062, 0.0015, 0, 0.034, 0), K.rbx(0.014, 0.006, 0.062, 0.0015, 0, -0.034, 0)], 0x55575c, { wear: 0.6 });
    b.add('metal', [[0.012, 0.0325, 0.033], [0.012, 0.0325, -0.033], [-0.012, 0.0325, 0.033]].flatMap(([x, y, z]) => [K.prism(0.0024, 0.012, [x, y, z], null, 8), K.prism(0.0046, 0.0026, [x, y - 0.001, z], null, 6)]), BRASS, { wear: 0.4 }); b.add('weave', [K.tubeR([[0.012, 0.036, 0.033], [0.026, 0.036, 0.026], [0.024, 0.01, 0.018], [0.0135, 0.0, 0.0185]], 0.0017, 6, 18), K.tubeR([[0.012, 0.036, -0.033], [0.028, 0.034, -0.03], [0.03, 0.0, -0.036], [0.026, -0.024, -0.05]], 0.0017, 6, 18)], 0x5a1f18, { n: 0.2 });
  }, 0.6);
  // a motor: a can of steel with its cooling slots, a shaft and pinion, the brushes' cap, two leads
  MODEL.t_spin = TRG((b, K) => {
    b.add('metal', turn([[0, 0], [0.014, 0], [0.0175, 0.002], [0.0175, 0.012], [0.022, 0.013], [0.0225, 0.015], [0.0225, 0.068], [0.022, 0.07], [0.012, 0.0705], [0.011, 0.074], [0, 0.074]], 28), 0x4b4d52, { wear: 0.6, fn: (x, y, z, n, c) => { if (y > 0.022 && y < 0.06 && Math.abs(Math.sin(Math.atan2(z, x) * 6)) < 0.3 && Math.hypot(x, z) > 0.021) { c[0] *= 0.12; c[1] *= 0.12; c[2] *= 0.12; } } });
    const sl = []; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; sl.push(xf(K.rbx(0.0024, 0.036, 0.0042, 0.0008, 0, 0, 0), [Math.cos(a) * 0.0225, 0.041, Math.sin(a) * 0.0225], [0, -a, 0])); } b.add('metal', sl, 0x141416, { n: 0 });
    b.add('shine', K.prism(0.0032, 0.026, [0, 0.086, 0], null, 12), 0x9b9ea3); b.add('metal', gear(0.0098, 0.0095, 12, 0.0032).rotateX(HX).translate(0, 0.0915, 0), BRASS, { wear: 0.4 }); b.add('metal', [K.rbx(0.062, 0.0036, 0.022, 0.001, 0, 0.0715, 0)], 0x6a6d72, { wear: 0.6 }); b.add('metal', [-0.026, 0.026].map((x) => K.prism(0.0033, 0.0062, [x, 0.0735, 0], null, 6)), STEEL_D);
    b.add('weave', [K.tubeR([[0.008, 0.001, 0.006], [0.01, -0.012, 0.01], [0.024, -0.018, 0.014], [0.03, -0.006, 0.02]], 0.0019, 6, 16), K.tubeR([[-0.006, 0.001, 0.008], [-0.004, -0.014, 0.012], [0.01, -0.024, 0.02], [0.022, -0.02, 0.026]], 0.0019, 6, 16)], 0x5a1f18, { n: 0.2 });
  }, 0.7);
  // the marksman's of the tale: blued steel chased with leaves in gold wire, a trigger like a serpent's tail, a dark stone in the plate
  MODEL.t_magic = TRG((b, K) => {
    lock(b, { col: 0x23283a, guard: 0x23283a, pin: GOLD_O, sear: 0x7e8187, blade: [[-0.005, 0.011], [0.004, 0.011], [0.0042, 0.003], [0.0015, -0.005], [0.0012, -0.011], [0.0042, -0.0162], [0.0092, -0.0165], [0.0098, -0.0135], [0.0076, -0.0128], [0.0112, -0.0108], [0.0132, -0.0148], [0.0108, -0.0202], [0.0032, -0.0212], [-0.0024, -0.0168], [-0.0036, -0.0075], [-0.0042, 0]], bcol: 0xb48a3c, bm: 'shine', bw: 0.0056 });
    const sc = []; for (const s of [-1, 1]) for (const [x, y, d, k] of [[0.013, 0.0105, 1, 1], [-0.0145, 0.0085, -1, 0.9], [-0.006, 0.0195, 1, 0.7]]) { const p = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = t * 7.2, r = 0.0062 * k * (1 - t * 0.85); p.push([x + d * Math.cos(a) * r, y + Math.sin(a) * r, s * 0.0092]); } sc.push(K.tubeR(p, (t) => 0.0007 - 0.0003 * t, 4, false)); } b.add('shine', sc, GOLD, { n: 0.05, grime: 0.05 });
    b.add('gloss', K.ball(0.0046, [0.0005, 0.0165, 0.0088], [1, 1, 0.55]), 0x0f1526, { n: 0 }); b.add('shine', new THREE.TorusGeometry(0.0048, 0.0008, 5, 18).translate(0.0005, 0.0165, 0.009), GOLD);
  }, 0.25);
  // a trigger with a watch's train behind it: wheels between the plates, a hairspring, a hand on a small dial
  MODEL.t_time = TRG((b, K) => {
    lock(b, { col: 0x8b8c8f, guard: 0x3a3c44, bare: true, blade: CURVED, bcol: 0x2b3350, pin: BRASS });
    b.add('metal', [gear(0.0165, 0.0022, 24, 0.002, 5).translate(0.006, 0.0325, 0.0035), gear(0.0105, 0.0022, 16, 0.0016, 4).translate(-0.0195, 0.0325, 0.0015), gear(0.0075, 0.0022, 12, 0.0014).translate(0.0275, 0.028, 0.0015)], 0xa8843e, { wear: 0.4, grime: 0.15 }); b.add('metal', K.ext(K.circle(-0.004, 0.03, 0.0245, 26), 0.0024, 0.0006).scale(1.25, 0.86, 1).translate(0, 0.004, -0.0065), 0x4a4c55, { wear: 0.6 });
    const hs = []; for (let i = 0; i <= 70; i++) { const t = i / 70, a = t * 4 * TAU; hs.push([-0.0195 + Math.cos(a) * (0.0012 + 0.0068 * t), 0.0325 + Math.sin(a) * (0.0012 + 0.0068 * t), 0.0045]); } b.add('metal', K.tubeR(hs, 0.0004, 4, false), 0x3a4a80, { n: 0, grime: 0 });
    b.add('plain', K.prism(0.0092, 0.0012, [0.006, 0.0325, 0.0058], [HX, 0, 0], 24), 0xc3baa2, { grime: 0.3 }); const mk = []; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; mk.push(xf(K.rbx(0.0007, i % 3 ? 0.0012 : 0.0022, 0.0004, 0.0001, 0, 0, 0), [0.006 + Math.sin(a) * 0.0075, 0.0325 + Math.cos(a) * 0.0075, 0.0066], [0, 0, -a])); } mk.push(K.rbx(0.0008, 0.0068, 0.0005, 0.0002, 0.0068, 0.0355, 0.0069, [0, 0, -0.28]), K.rbx(0.0009, 0.005, 0.0005, 0.0002, 0.0044, 0.031, 0.0071, [0, 0, 0.9])); b.add('plain', mk, 0x15120f, { n: 0 }); b.add('metal', [[-0.0195, 0.0325], [0.0275, 0.028]].map(([x, y]) => K.prism(0.0016, 0.014, [x, y, 0], [HX, 0, 0], 8)), 0x6e1a1e);
  }, 0.25);

  // ---- cores of an element: a cage of steel that drops into a weapon's socket, and what it holds ----
  function cage(b, fn, o) {
    const K = KT(), h = 0.036, r = 0.021, cap = (s) => { const p = [[0, 0.013], [0.0085, 0.013], [0.0095, 0.012], [0.0095, 0.0075], [r * 0.86, 0.0065], [r, 0.0045], [r, -0.0045], [r * 0.9, -0.006], [0, -0.006]].map(([a, y]) => [a, h + y]); return s > 0 ? turn(p.reverse(), 26) : turn(p, 26).rotateX(Math.PI); };
    b.add('metal', [cap(1), cap(-1)], o.col || 0x5b5e64, { wear: 0.8, grime: 0.28 }); const kn = []; for (const s of [-1, 1]) for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; kn.push(xf(K.rbx(0.0019, 0.0068, 0.0022, 0.0005, 0, 0, 0), [Math.cos(a) * r, s * h, Math.sin(a) * r], [0, -a, 0])); } b.add('metal', kn, o.col || 0x5b5e64, { wear: 0.8 });
    const post = []; for (let i = 0; i < 4; i++) { const a = i * HX + 0.785; post.push(K.prism(0.0021, 2 * h, [Math.cos(a) * r * 0.84, 0, Math.sin(a) * r * 0.84], null, 8)); } b.add('metal', post, o.post || 0x8a8d93, { grime: 0.1 }); b.add('metal', [-1, 1].map((s) => K.prism(0.0045, 0.006, [0, s * (h + 0.0155), 0], null, 10)), BRASS, { wear: 0.4 }); fn(b, K); return { mass: 0.3, mat: o.mat || 'metal' };
  }
  const rockIn = (seed, sx, sy, sz) => facet(KT().brokenStone(seed, 9)).scale(sx, sy, sz);
  const seam = (hex, seed, k) => { const q = new THREE.Color(hex); return (x, y, z, n, c) => { const v = Math.abs(nz2(x * 130 + seed, y * 110, z * 130)); if (v < (k || 0.07)) { c[0] = q.r; c[1] = q.g; c[2] = q.b; } }; };
  // (a coal still dull red in its cracks; water in a sealed glass; a point of ice; amber wound with copper; a vane that turns; columns of basalt)
  MODEL.c_fire = (b) => cage(b, (q) => { q.add('stone', rockIn(3, 0.0165, 0.031, 0.0165), 0x2a1a14, { uv: 3, n: 0.3 }); q.add('hot', rockIn(3, 0.0150, 0.0295, 0.0150).rotateY(0.55), 0); q.add('plain', [0, 1, 2, 3, 4].map((i) => facet(KT().brokenStone(20 + i, 6)).scale(0.007, 0.008, 0.007).translate(Math.cos(i * 1.26) * 0.0125, -0.02 + i * 0.01, Math.sin(i * 1.26) * 0.0125)), 0x5a1c0c, { n: 0.5 }); }, { col: 0x4c4440 });
  MODEL.c_water = (b) => cage(b, (q, K) => { q.add('glass', turn([[0, -0.03], [0.0125, -0.03], [0.0152, -0.0265], [0.0152, 0.0265], [0.0125, 0.03], [0, 0.03]], 24), 0); q.add('gloss', turn([[0, -0.0285], [0.0118, -0.0285], [0.0142, -0.0258], [0.0142, 0.011], [0.0139, 0.0118], [0, 0.0112]], 24), 0x123c52, { n: 0.1, grime: 0 }); void K; }, { col: 0x565f66, mat: 'glass' });
  MODEL.c_ice = (b) => cage(b, (q) => { const P = [[0, 0, 0, 0.0088, 0.064, 0], [0.0072, -0.01, 0.003, 0.0052, 0.04, 0.2], [-0.0066, -0.008, 0.0036, 0.0056, 0.044, -0.22], [0.001, -0.012, -0.0082, 0.005, 0.036, 0.1], [-0.003, 0.008, 0.0085, 0.0042, 0.034, 0.35]]; q.add('gloss', P.map(([x, y, z, r, L, a], i) => facet(turn([[0, -L / 2], [r * 0.9, -L / 2 + 0.003], [r, L / 2 - r * 1.7], [r * 0.25, L / 2 - r * 0.2], [0, L / 2]], 6)).rotateY(i).rotateZ(a).translate(x, y, z)), 0x9fbac6, { n: 0.22, grime: 0.05, fn: (x, y, z, n, c) => { const k = 0.7 + 0.45 * smooth(-0.03, 0.03, y); c[0] *= k; c[1] *= k; c[2] *= k; } }); }, { col: 0x767b82 });
  MODEL.c_volt = (b) => cage(b, (q, K) => { q.add('gloss', turn([[0, -0.03], [0.0085, -0.03], [0.0105, -0.02], [0.011, 0], [0.0105, 0.02], [0.0085, 0.03], [0, 0.03]], 18), 0x9c6a16, { n: 0.35, grime: 0.1 }); q.add('metal', [coil(0.0128, 0.0013, -0.026, 0.026, 9, 6)], 0xa8623a, { grime: 0.12 }); q.add('plain', [-1, 1].map((s) => turn([[0.0085, s * 0.03 - 0.002], [0.0145, s * 0.03 - 0.0012], [0.0145, s * 0.03 + 0.0012], [0.0085, s * 0.03 + 0.002]], 18)), 0xb8ae98); void K; }, { col: 0x5a5650 });
  MODEL.c_wind = (b) => cage(b, (q, K) => { const v = []; for (let i = 0; i < 5; i++) { const pos = [], idx = [], n = 14; for (let j = 0; j <= n; j++) { const t = j / n, a = i / 5 * TAU + t * 2.3, y = -0.029 + t * 0.058; for (const r of [0.0028, 0.0145]) for (const e of [-0.0005, 0.0005]) pos.push(Math.cos(a + e / r) * r, y, Math.sin(a + e / r) * r); } for (let j = 0; j < n; j++) { const a = j * 4, c = a + 4; idx.push(a, c, a + 2, a + 2, c, c + 2, a + 1, a + 3, c + 1, a + 3, c + 3, c + 1, a + 2, c + 2, a + 3, a + 3, c + 2, c + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); v.push(g); } q.add('metal', v, 0x8f9a86, { grime: 0.2, n: 0.2 }); q.add('shine', K.prism(0.003, 0.066, [0, 0, 0], null, 10), 0x9b9ea3); }, { col: 0x5e655c });
  MODEL.c_earth = (b) => cage(b, (q) => { const l = []; for (let i = 0; i < 7; i++) { const a = i * 1.047, r = i ? 0.0092 : 0, h = 0.06 - hsh(i, 2) * 0.022; l.push(facet(new THREE.CylinderGeometry(0.0053, 0.0053, h, 6)).rotateY(0.52).translate(Math.cos(a) * r, (h - 0.06) / 2, Math.sin(a) * r)); } q.add('stone', l, 0x4a443b, { uv: 4, n: 0.35, fn: seam(0x8a6a2a, 2.2, 0.05) }); }, { col: 0x55503f, mat: 'metal' });
  // (all of them in one: a black stone split six ways, a different grain in each cleft)
  MODEL.c_chaos = (b) => cage(b, (q) => { q.add('gloss', rockIn(9, 0.0155, 0.031, 0.0155), 0x131217, { n: 0.3, grime: 0 }); [0x8a2a12, 0x1f5a78, 0x9fb8c2, 0xa8801c, 0x6f8468, 0x5e4a2c].forEach((h, i) => { const a = i * 1.05, y = -0.02 + (i * 0.0083); q.add('gloss', facet(KT().brokenStone(40 + i, 7)).scale(0.0055, 0.0105, 0.0055).rotateZ(0.5 * (i % 2 ? 1 : -1)).translate(Math.cos(a) * 0.0135, y, Math.sin(a) * 0.0135), h, { n: 0.25, grime: 0 }); }); }, { col: 0x26262c, post: 0xa07c3e });

  // ---- sights: what sits on the gun, built as it is there (optics.js), off its rail ----
  const sightTree = (id) => { const g = new THREE.Group(), W = G.weapons, a = G.ATT_BY_ID[id]; const metal = W.mats.gun, M = { muzzle: V(0, 0.03, -0.4), extra: [], irons: [], railY: 0, sightY: 0.05, opticZ: 0 }; G.Optics.build({ g, M, metal, y: 0, z: 0, pipMat: mats().glass }, a.visual);
    // (the claws under its foot that hold it on a rail, and the bolt that draws them together: hidden while it is on a gun)
    const K = KT(), add = (q, m) => g.add(new THREE.Mesh(q, m)); for (const s of [-1, 1]) add(K.ext([[0, 0.003], [0.0035, 0.001], [0.0035, -0.0055], [-0.0025, -0.0085], [0.0002, -0.0045]].map((p) => [p[0] * s, p[1]]), 0.036, 0.0005).translate(s * 0.0115, 0, 0.001), metal); add(new THREE.CylinderGeometry(0.0021, 0.0021, 0.034, 10).rotateZ(HX).translate(0, -0.003, 0.004), W.mats.steel); add(K.prism(0.0048, 0.004, [0, 0, 0], null, 6).rotateZ(HX).translate(0.018, -0.003, 0.004), W.mats.steel); return g; };

  // ================================================================================================================
  // ---- things worth only money ----
  // a solid cut by planes [nx, ny, nz, d] (n . p <= d), each face flat: a gem, a crystal, a chip of glass
  function solid(planes) {
    const pos = [], nor = [], N = planes.map((p) => { const l = Math.hypot(p[0], p[1], p[2]); return [p[0] / l, p[1] / l, p[2] / l, p[3] / l]; });
    N.forEach((p, i) => {
      const n = V(p[0], p[1], p[2]), u = V().crossVectors(n, Math.abs(n.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).normalize(), v = V().crossVectors(n, u), c = n.clone().multiplyScalar(p[3]); let P = [[-9, -9], [9, -9], [9, 9], [-9, 9]].map(([a, b]) => c.clone().addScaledVector(u, a).addScaledVector(v, b));
      for (let j = 0; j < N.length && P.length; j++) { if (j === i) continue; const q = N[j], f = (a) => a.x * q[0] + a.y * q[1] + a.z * q[2] - q[3], O = []; for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length], fa = f(a), fb = f(b); if (fa <= 1e-9) O.push(a); if ((fa < -1e-9 && fb > 1e-9) || (fa > 1e-9 && fb < -1e-9)) O.push(a.clone().lerp(b, fa / (fa - fb))); } P = O; }
      for (let k = 1; k + 1 < P.length; k++) for (const a of [P[0], P[k], P[k + 1]]) { pos.push(a.x, a.y, a.z); nor.push(n.x, n.y, n.z); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
  }
  // a brilliant about y (its table up): r at the girdle; a step cut a x b with its corners taken off
  const slope = (ph, th, r, y) => { const s = Math.sin(th), c = Math.cos(th); return [s * Math.cos(ph), c, s * Math.sin(ph), s * r + c * y]; };
  const brilliant = (r) => { const P = [[0, 1, 0, r * 0.36], [0, -1, 0, r * 0.8]], g = r * 0.035; for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * TAU; P.push([Math.cos(a), 0, Math.sin(a), r], slope(a, 0.76, r, g), slope(a, Math.PI - 0.8, r, -g)); if (i % 2) { const b = i / 16 * TAU; P.push(slope(b, 0.62, r * 0.985, g), slope(b + Math.PI / 8, 0.4, r * 0.62, r * 0.35), slope(b, Math.PI - 0.735, r * 0.99, -g)); } } return solid(P); };
  const stepCut = (a, b, h) => { const P = [[0, 1, 0, h * 0.42], [0, -1, 0, h * 0.62]], put8 = (th, k, y) => { for (let i = 0; i < 8; i++) { const ph = i * Math.PI / 4, r = i % 2 ? (a + b) * 0.5 * 0.94 : i % 4 ? b : a; P.push(slope(ph, th, r * k, y)); } }; put8(HX, 1, 0); put8(1.02, 0.995, h * 0.05); put8(0.72, 0.9, h * 0.2); put8(0.4, 0.74, h * 0.34); put8(Math.PI - 0.95, 1, -h * 0.05); put8(Math.PI - 0.72, 0.85, -h * 0.24); return solid(P); };
  const chip = (seed, n, sx, sy, sz) => { const P = []; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + hsh(i, seed) * 0.9, q = Math.sqrt(1 - y * y); P.push([Math.cos(a) * q, y, Math.sin(a) * q, 0.74 + 0.26 * hsh(i, seed + 5)]); } return solid(P).scale(sx, sy, sz); };
  // (a scaled facetted shape keeps its flat faces: worked out again)
  const flat = (g) => { g.computeVertexNormals(); return g; };
  // a plate looking to +z, its face raised by h(x, y), its sides and back closed: w x hgt, nx x ny cells, th thick
  function relief(w, hgt, nx, ny, th, h) {
    const pos = [], idx = [], R = nx + 1; for (let s = 0; s < 2; s++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = (i / nx - 0.5) * w, y = (j / ny - 0.5) * hgt; pos.push(x, y, s ? -th : h(x, y)); }
    const o = R * (ny + 1); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * R + i, b = a + 1, c = a + R, d = c + 1; idx.push(a, b, d, a, d, c); } idx.push(o, o + ny * R, o + nx, o + nx, o + ny * R, o + ny * R + nx);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // the same as a coin: about y, its face up, raised by h(x, z); k(a): its edge out of true
  function coinTop(r, nr, na, h, k) {
    const pos = [0, h(0, 0), 0], idx = []; for (let i = 1; i <= nr; i++) for (let j = 0; j < na; j++) { const a = j / na * TAU, q = r * i / nr * (k ? k(a) : 1), x = Math.cos(a) * q, z = Math.sin(a) * q; pos.push(x, h(x, z, i / nr), z); }
    for (let j = 0; j < na; j++) idx.push(0, 1 + (j + 1) % na, 1 + j); for (let i = 0; i + 1 < nr; i++) for (let j = 0; j < na; j++) { const a = 1 + i * na + j, b = 1 + i * na + (j + 1) % na, c = a + na, d = b + na; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // the faces of a shape that answer to test(x, y, z of the face's middle), and the rest; those taken out stand `push` off it
  function part2(g0, test, push) {
    const g = g0.index ? g0.toNonIndexed() : g0, P = g.attributes.position, N = g.attributes.normal, A = [[], []], B = [[], []];
    for (let i = 0; i + 2 < P.count; i += 3) {
      const m = [0, 0, 0]; for (let j = i; j < i + 3; j++) { m[0] += P.getX(j) / 3; m[1] += P.getY(j) / 3; m[2] += P.getZ(j) / 3; } const s = test(m[0], m[1], m[2], N.getX(i), N.getY(i), N.getZ(i)) ? 0 : 1, d = s ? 0 : push || 0;
      for (let j = i; j < i + 3; j++) { A[s].push(P.getX(j) + N.getX(j) * d, P.getY(j) + N.getY(j) * d, P.getZ(j) + N.getZ(j) * d); B[s].push(N.getX(j), N.getY(j), N.getZ(j)); }
    }
    return A.map((a, s) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(B[s], 3)); return q; });
  }
  const sm = (a, b, x) => smooth(a, b, x);
  const mixTo = (c, hex, t) => { const q = mixTo.C.setHex(hex); c[0] += (q.r - c[0]) * t; c[1] += (q.g - c[1]) * t; c[2] += (q.b - c[2]) * t; }; mixTo.C = new THREE.Color();
  // a candle's stump: its side run with wax, its top hollowed about a burnt wick. Its foot at y0
  const stump = (b, x, y0, z, r, h, seed) => {
    const g = turn([[0, 0], [r, 0], [r * 1.02, h * 0.2], [r * 0.98, h * 0.6], [r, h * 0.93], [r * 0.86, h], [r * 0.6, h * 0.95], [0, h * 0.92]], 18, { crease: 1.2 }), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), y = P.getY(i) / h, q = 1 + 0.13 * Math.max(0, Math.sin(a * 3 + seed) * Math.sin(a * 5 + seed * 2)) * sm(1.05, 0.55, y); P.setX(i, P.getX(i) * q); P.setZ(i, P.getZ(i) * q); }
    b.add('plain', g.translate(x, y0, z), WAX, { n: 0.12, grime: 0.25 }); b.add('plain', KT().tubeR([[x, y0 + h * 0.9, z], [x + r * 0.05, y0 + h + r * 0.5, z], [x + r * 0.25, y0 + h + r * 0.85, z]], r * 0.09, 5, 6), 0x15110d, { n: 0 });
  };
  const VAL = (kg, mat, fn, more) => function* (b) { const q = fn(b, KT(), S3()); if (q && q.next) yield* q; return Object.assign({ mass: kg, mat }, more); };

  // (a hammered coin worn almost smooth: a king's head from the side, the ring of dots, its edge clipped, a hole for a thong)
  MODEL.v_coinold = VAL(0.05, 'metal', (b) => {
    const r = 0.017, edge = (a) => 1 + 0.02 * Math.sin(a * 3 + 1) + 0.014 * Math.sin(a * 7) - 0.09 * sm(0.93, 0.98, Math.cos(a - 2.1));
    const head = (x, z) => { const e = (cx, cz, rx, rz) => 1 - Math.hypot((x - cx) / rx, (z - cz) / rz); let d = Math.max(e(-0.0008, 0.0006, 0.0046, 0.0052), e(0.0016, 0.0034, 0.0032, 0.0032), e(0.0042, 0.0016, 0.0021, 0.0011), e(0.0034, 0.0042, 0.0016, 0.0009), e(-0.0022, 0.0066, 0.0026, 0.0036), e(-0.0018, 0.0098, 0.0072, 0.0024), e(-0.0046, 0.0036, 0.0022, 0.0062)); const cx = Math.abs(x + 0.0006); if (z < -0.0028 && z > -0.0046 && cx < 0.0052) d = Math.max(d, 0.5); if (z <= -0.0046) for (const [px, h] of [[-0.0052, 0.0034], [-0.0006, 0.0048], [0.004, 0.0034]]) d = Math.max(d, 0.5 * (1 - Math.abs(x - px) / (0.0019 * Math.max(0.001, 1 - (-z - 0.0046) / h)))); return d; };
    const h = (x, z) => { const q = Math.hypot(x, z), a = Math.atan2(z, x); let y = 0.0009; y += 0.0010 * sm(0.0, 0.28, head(x, z)); y += 0.0006 * sm(0.0145, 0.0155, q) * sm(0.0172, 0.0162, q); y += 0.0005 * Math.pow(Math.max(0, Math.sin(a * 17)), 0.6) * sm(0.0118, 0.0126, q) * sm(0.0143, 0.0134, q); return y - 0.0002 * nz2(x * 300, 3, z * 300); };
    const dirt = (x, y, z, n, c) => { const k = sm(0.00165, 0.0009, y) * 0.75; mixTo(c, 0x2a1c0c, k); };
    b.add('shine', [coinTop(r, 26, 96, h, edge)], GOLD_O, { grime: 0.1, n: 0.1, fn: dirt }); b.add('shine', coinTop(r, 4, 96, () => 0.0009, edge).rotateX(Math.PI), GOLD_O, { grime: 0.3 });
    const side = new THREE.CylinderGeometry(r, r, 0.0021, 96, 1, true), P = side.attributes.position; for (let i = 0; i < P.count; i++) { const k = edge(Math.atan2(P.getZ(i), P.getX(i))); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); } b.add('shine', side.translate(0, 0.0001, 0), GOLD_O, { grime: 0.35 }); b.add('plain', KT().prism(0.0011, 0.0036, [-0.0112, 0.0006, -0.0082], null, 10), 0x0c0a08, { n: 0 });
  });
  // (a signet: a flat seat cut with a sign, the band thin at its back, black in its hollows)
  MODEL.v_ring = VAL(0.05, 'metal', (b, K) => {
    const g = new THREE.TorusGeometry(0.0095, 0.0014, 10, 48), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), a = Math.atan2(y, x), up = sm(0.2, 1, Math.sin(a)), q = Math.hypot(x, y); P.setZ(i, P.getZ(i) * (1.25 + 2.1 * up)); const r = 0.0095 + (q - 0.0095) * (0.75 + 0.55 * up); P.setX(i, Math.cos(a) * r); P.setY(i, Math.sin(a) * r); } g.computeVertexNormals();
    b.add('shine', [g, turn([[0, 0], [0.0052, 0], [0.0062, 0.0012], [0.0062, 0.0024], [0.0055, 0.003], [0, 0.003]], 26).scale(1.2, 1, 1).translate(0, 0.0094, 0)], 0xa9a79f, { grime: 0.35, n: 0.14 }); const y = 0.01245;
    b.add('plain', [K.rbx(0.0062, 0.0004, 0.0009, 0.0002, 0, y, 0), K.rbx(0.0009, 0.0004, 0.0075, 0.0002, 0, y, 0), new THREE.TorusGeometry(0.0049, 0.0003, 4, 28).rotateX(HX).scale(1.17, 1, 1).translate(0, y, 0)], 0x1a1816, { n: 0 });
  }, { up: [1, 1, 1] });
  // (beads of dark wood on a cord, a larger one where its ends meet, a tassel; let fall in an uneven ring)
  MODEL.v_beads = VAL(0.1, 'wood', (b, K) => {
    const c = new THREE.CatmullRomCurve3([[0.052, 0, 0.004], [0.04, 0, 0.032], [0.006, 0, 0.042], [-0.034, 0, 0.034], [-0.052, 0, 0.006], [-0.041, 0, -0.026], [-0.012, 0, -0.034], [0.012, 0, -0.026], [0.036, 0, -0.028]].map((p) => V(...p)), true), n = 30, l = [];
    for (let i = 0; i < n; i++) { const p = c.getPointAt(i / n), d = c.getTangentAt(i / n), r = i ? 0.0047 : 0.0074; l.push(turn([[0.0012, -r * 0.9], [r * 0.62, -r * 0.8], [r, -r * 0.1], [r * 0.95, r * 0.3], [r * 0.55, r * 0.85], [0.0012, r * 0.9]], 12, { crease: 1.5 }).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d)).translate(p.x, r - 0.005, p.z)); }
    b.add('wood', l, 0x3c2417, { grime: 0.45, n: 0.35, uv: 2 }); const p = c.getPointAt(0); b.add('weave', [K.tubeR(Array.from({ length: 48 }, (_, i) => { const q = c.getPointAt(i / 48); return [q.x, -0.0002, q.z]; }), 0.0009, 5, false)], 0x4a3a28);
    b.add('metal', turn([[0.0012, 0], [0.0042, 0.001], [0.0042, 0.006], [0.0012, 0.0075]], 12).rotateZ(-HX).translate(p.x + 0.007, 0.001, p.z), 0x7a5f34); const t = []; for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 0.75; t.push(K.tubeR([[p.x + 0.013, 0.001, p.z + a * 0.004], [p.x + 0.024, 0.0014 - Math.abs(a) * 0.002, p.z + a * 0.014], [p.x + 0.037 + 0.003 * hsh(i, 1), -0.0035, p.z + a * 0.027 + 0.002 * hsh(i, 2)]], 0.0009, 4, 8)); } b.add('weave', t, 0x4e1c18, { n: 0.3 });
  }, { up: [1, 1, 1] });
  // (two knucklebone dice, sawn square, their corners gone round in many hands; the spots drilled and blacked)
  MODEL.v_bone = VAL(0.05, 'stone', (b, K) => {
    const s = 0.0078, sp = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
    [[-0.0112, 0, 0.002, 0.35, [5, 3, 1]], [0.0105, 0, -0.0035, -0.5, [2, 6, 4]]].forEach(([x, y, z, a, f], d) => { const T = (g) => g.rotateY(a).translate(x, y, z); b.add('bone', T(K.rbx(2 * s, 2 * s, 2 * s, 0.0026, 0, 0, 0)), d ? 0xb9a987 : 0xcbbd9c, { grime: 0.4, n: 0.2, uv: 3 }); const h = []; f.forEach((n, k) => { for (const [u, v] of sp[n]) for (const sg of k ? [1, -1] : [1]) { const g = new THREE.CircleGeometry(0.00155, 10).translate(u * s * 0.5, v * s * 0.5, s + 0.00008); if (k === 0) g.rotateX(-HX); else if (k === 1) g.rotateY(sg > 0 ? 0 : Math.PI); else g.rotateY(sg * HX); h.push(T(g)); } }); b.add('plain', h, 0x14100c, { n: 0, grime: 0 }); });
  }, { up: [1, 1, 1] });
  // (a flake struck off: hollow breaks like a shell's, an edge as thin as paper)
  MODEL.v_shard = VAL(0.15, 'glass', (b) => {
    const g = chip(4, 26, 0.032, 0.0082, 0.0185), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), t = sm(-0.02, 0.034, x); P.setZ(i, z * (1 - 0.62 * t) + 0.004 * t); P.setY(i, P.getY(i) * (1 - 0.4 * t)); } flat(g);
    const small = flat(chip(11, 14, 0.011, 0.0045, 0.008).rotateY(0.6).translate(-0.017, -0.0025, 0.024)); b.add('gloss', [g, small], 0x121417, { n: 0.5, grime: 0.04, fn: (x, y, z, n, c) => { const k = sm(0.86, 1, Math.abs(Math.sin(x * 260 + Math.sin(z * 150) * 1.2))); c[0] += 0.02 * k; c[1] += 0.024 * k; c[2] += 0.03 * k; } });
  });
  // (a gnat in amber: the drop in a claw of silver, a thong through its ring)
  MODEL.v_amulet = VAL(0.1, 'glass', (b, K) => {
    const g = turn([[0, -0.0185], [0.008, -0.0165], [0.0128, -0.0095], [0.0138, -0.001], [0.0115, 0.0085], [0.0065, 0.0165], [0, 0.0195]], 28, { crease: 2 }).scale(1, 1, 0.52); b.add('amber', g, 0); b.add('gloss', turn([[0, -0.0172], [0.0072, -0.0155], [0.0118, -0.009], [0.0126, -0.001], [0.0105, 0.0078], [0.006, 0.0152], [0, 0.018]], 24, { crease: 2 }).scale(1, 1, 0.26).translate(0, 0, -0.0034), 0x9a5210, { n: 0.35, grime: 0 });
    const f = [K.ball(0.0016, [0, 0.0048, 0.0034], [1, 1, 1]), K.ball(0.0021, [0, 0.0014, 0.0034], [1, 1.25, 0.9]), K.ball(0.0018, [0, -0.0042, 0.0032], [0.85, 2.3, 0.8])]; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) f.push(K.tubeR([[s * 0.0015, 0.003 - i * 0.0018, 0.0036], [s * 0.005, 0.0052 - i * 0.0036, 0.0044], [s * 0.0076, 0.002 - i * 0.005, 0.0038]], 0.00027, 4, 6)); for (const s of [-1, 1]) f.push(K.tubeR([[s * 0.0006, 0.006, 0.0036], [s * 0.0026, 0.0088, 0.004]], 0.0002, 4, 4), new THREE.CircleGeometry(0.0021, 8).scale(1, 2.5, 1).translate(0, -0.0052, 0).rotateZ(s * 0.5).translate(s * 0.0012, 0.0018, 0.0046)); b.add('plain', f, 0x140b05, { n: 0, grime: 0 });
    const cl = [turn([[0.004, 0.0145], [0.0075, 0.0148], [0.0062, 0.0185], [0.0032, 0.0212], [0, 0.0214]], 20).scale(1.02, 1, 0.62)]; for (let i = 0; i < 4; i++) { const a = i * HX + 0.785; cl.push(K.tubeR([[Math.cos(a) * 0.0066, 0.0158, Math.sin(a) * 0.004], [Math.cos(a) * 0.0106, 0.0092, Math.sin(a) * 0.0058], [Math.cos(a) * 0.0134, 0.001, Math.sin(a) * 0.0073], [Math.cos(a) * 0.0126, -0.0055, Math.sin(a) * 0.0068]], (t) => 0.0011 - 0.0006 * t, 6, 12)); } cl.push(new THREE.TorusGeometry(0.0034, 0.0008, 6, 16).translate(0, 0.0242, 0)); b.add('shine', cl, SILVER, { grime: 0.4 });
    b.add('lea', K.tubeR([[0, 0.0242, 0.001], [0.0035, 0.0275, 0.001], [0.02, 0.031, -0.001], [0.034, 0.018, -0.0035], [0.03, -0.006, -0.0048], [0.022, -0.024, -0.005], [0.004, -0.0285, -0.0052], [-0.014, -0.027, -0.005], [-0.028, -0.012, -0.0048], [-0.031, 0.012, -0.0035], [-0.02, 0.0295, -0.001], [-0.0035, 0.0278, 0.001], [0, 0.0242, 0.0012]], 0.0011, 6, 70), 0x3a2718, { n: 0.3 });
  }, { up: [1, 1, 1] });
  MODEL.v_candle = VAL(0.7, 'metal', (b) => {
    b.add('shine', turn([[0, 0.006], [0.02, 0.006], [0.046, 0], [0.05, 0.002], [0.05, 0.0055], [0.045, 0.0085], [0.04, 0.0088], [0.036, 0.015], [0.02, 0.0205], [0.0125, 0.024], [0.0115, 0.031], [0.016, 0.034], [0.016, 0.038], [0.0095, 0.042], [0.0078, 0.05], [0.0092, 0.075], [0.0125, 0.092], [0.0125, 0.096], [0.0072, 0.104], [0.0068, 0.128], [0.0115, 0.134], [0.0115, 0.138], [0.0085, 0.142], [0.0115, 0.15], [0.027, 0.1555], [0.0295, 0.158], [0.0295, 0.1605], [0.0275, 0.1605], [0.0135, 0.1575], [0.0125, 0.158], [0.0125, 0.177], [0.0142, 0.1785], [0.0142, 0.1805], [0.0112, 0.181], [0.0112, 0.166], [0, 0.166]], 30), 0xaaa9a3, { grime: 0.42, n: 0.12, fn: (x, y, z, n, c) => { const k = 0.55 * sm(0.4, -0.2, n[1]) * sm(0.2, 0.7, 0.5 + 0.5 * nz2(x * 60, y * 40, z * 60)); mixTo(c, 0x1c1a18, k); } });
    stump(b, 0, 0.17, 0, 0.0108, 0.045, 1.4); b.add('plain', [KT().ball(0.004, [0.018, 0.1612, 0.012], [1.6, 0.4, 1.2]), KT().tubeR([[0.0112, 0.181, 0.003], [0.0148, 0.176, 0.004], [0.0145, 0.166, 0.004]], (t) => 0.0019 - 0.0006 * t, 6, 8)], WAX);
  });
  // (made for show: a broad leaf of silvered iron that never had an edge, a black grip wound with wire, gold at its furniture)
  MODEL.v_dagger = VAL(0.5, 'metal', (b, K) => {
    b.add('shine', K.straight([[0.004, 0.0125, 0.0125, 0.0062, 0.0028], [0.02, 0.0105, 0.0105, 0.0062, 0.0026], [0.05, 0.0098, 0.0098, 0.006, 0.0026], [0.11, 0.0108, 0.0108, 0.0056, 0.0024], [0.155, 0.0092, 0.0092, 0.005, 0.0022], [0.19, 0.0052, 0.0052, 0.0042, 0.002]], [0.212, 0]), 0x9c9d9e, { grime: 0.35, n: 0.12, fn: (x, y, z, n, c) => { if (y > 0.012 && y < 0.15 && Math.abs(z) < 0.004) { const k = Math.abs(Math.sin(y * 260 + (z > 0 ? 1 : 0) * 1.6)) > 0.75 ? 0.5 : 0.8; c[0] *= k; c[1] *= k; c[2] *= k; } } });
    b.add('shine', [K.ext([[-0.046, -0.004], [-0.042, -0.009], [-0.018, -0.0045], [0.018, -0.0045], [0.042, -0.009], [0.046, -0.004], [0.041, 0.0005], [0.016, 0.0055], [-0.016, 0.0055], [-0.041, 0.0005]], 0.0125, 0.003, null, 2).rotateY(HX), K.ball(0.0062, [0, -0.0045, 0.0455]), K.ball(0.0062, [0, -0.0045, -0.0455]), turn([[0, -0.118], [0.006, -0.1165], [0.0112, -0.111], [0.0125, -0.1045], [0.0105, -0.0985], [0.0066, -0.0955], [0.0074, -0.0925], [0, -0.092]], 20), turn([[0.0072, -0.012], [0.0092, -0.011], [0.0092, -0.0065], [0.0072, -0.0055]], 18)], GOLD_O, { grime: 0.32 });
    b.add('plain', turn([[0.0066, -0.093], [0.0083, -0.075], [0.0088, -0.052], [0.0078, -0.028], [0.0072, -0.01]], 16), 0x17130f, { n: 0.2 }); b.add('shine', coil(0.0086, 0.00075, -0.09, -0.014, 13, 4), GOLD_O, { grime: 0.3 }); b.add('gloss', K.ball(0.0046, [0.0062, 0.0005, 0], [0.62, 1, 1]), 0x4a0d14, { n: 0 }); b.add('gloss', K.ball(0.0046, [-0.0062, 0.0005, 0], [0.62, 1, 1]), 0x4a0d14, { n: 0 });
  });
  const deep = (sd) => (x, y, z, n, c) => { const k = 0.62 + 0.75 * hsh(Math.round(n[0] * 40) + sd, Math.round(n[2] * 40) + Math.round(n[1] * 40) * 3); c[0] *= k; c[1] *= k; c[2] *= k; };
  MODEL.v_ruby = VAL(0.05, 'glass', (b) => { b.add('gloss', brilliant(0.0165).scale(1.14, 1, 0.96), 0x7a0a16, { n: 0.1, grime: 0, fn: deep(1) }); }, { up: [1, 1, 1] });
  MODEL.v_sapph = VAL(0.05, 'glass', (b) => { b.add('gloss', stepCut(0.0185, 0.0128, 0.0185), 0x0e2a66, { n: 0.1, grime: 0, fn: deep(5) }); }, { up: [1, 1, 1] });
  // (a noble's collar: five plates set with stones, drops beneath, on a chain that has fallen in loops)
  MODEL.v_neck = VAL(0.4, 'metal', (b, K) => {
    const R = 0.062, at = (a) => [Math.cos(a) * R * 1.05, Math.sin(a) * R * 0.92], pl = [], st = [], dr = [];
    for (let i = -2; i <= 2; i++) { const a = -HX + i * 0.42, [x, y] = at(a), k = 1 - Math.abs(i) * 0.13, T = (g) => g.scale(k, k, k).rotateZ(a + HX).translate(x, y, 0); pl.push(T(K.ext([[-0.0105, 0.009], [0.0105, 0.009], [0.012, 0.002], [0.0078, -0.0105], [0, -0.0145], [-0.0078, -0.0105], [-0.012, 0.002]], 0.0034, 0.0009, null, 2)), T(new THREE.TorusGeometry(0.0058, 0.0009, 6, 22).translate(0, 0, 0.0019)));
      for (const s of [-1, 1]) pl.push(T(K.ball(0.0012, [s * 0.0085, 0.0062, 0.0018])), T(K.ball(0.0012, [s * 0.0068, -0.0078, 0.0018]))); st.push(T(brilliant(0.0055).rotateX(HX).scale(1, 1, 0.8).translate(0, 0, 0.0014))); dr.push(T(new THREE.TorusGeometry(0.0016, 0.0005, 5, 10).translate(0, -0.0158, 0)), T(turn([[0, -0.0145], [0.0026, -0.0135], [0.0042, -0.0095], [0.0032, -0.0045], [0.0008, 0], [0, 0]], 14, { crease: 2 }).scale(1, 1, 0.8).translate(0, -0.0172, 0))); }
    b.add('shine', pl, GOLD, { grime: 0.3 }); b.add('gloss', st.filter((_, i) => i !== 2), 0x123c2e, { n: 0.1, grime: 0, fn: deep(3) }); b.add('gloss', st[2], 0x5c0a14, { n: 0.1, grime: 0, fn: deep(2) }); b.add('shine', dr, GOLD, { grime: 0.2 });
    const pts = []; for (let i = 0; i <= 22; i++) { const a = -HX + 1.02 + (TAU - 2.04) * i / 22, w = 1 + 0.07 * Math.sin(i * 1.7); const [x, y] = at(a); pts.push([x * w + (i > 14 ? 0.006 * Math.sin(i) : 0), y * w, 0]); } b.add('shine', chainOf(pts, 0.0027, 0.0007, { flat: true, long: 1.4, sides: 5, seg: 10 }), GOLD, { grime: 0.3 });
  }, { up: [1, 1, 1] });
  // (a rod of iron once gilt: the rust has it, the gold holds only in the hollows; a cage of six bars at its head about a dull stone)
  MODEL.v_scepter = VAL(1.6, 'metal', (b, K) => {
    const gilt = (x, y, z, n, c) => { const k = sm(0.12, 0.4, nz2(x * 60 + 3, y * 24, z * 60)); mixTo(c, 0x8f6a2a, k * 0.85); };
    b.add('metal', turn([[0, 0], [0.008, 0.001], [0.0125, 0.007], [0.013, 0.013], [0.0095, 0.02], [0.0075, 0.023], [0.0112, 0.028], [0.0112, 0.032], [0.0078, 0.036], [0.0074, 0.12], [0.0106, 0.124], [0.0106, 0.128], [0.0074, 0.132], [0.0076, 0.27], [0.0108, 0.274], [0.0108, 0.279], [0.0078, 0.283], [0.0082, 0.4], [0.0118, 0.405], [0.0145, 0.412], [0.0118, 0.419], [0.0092, 0.424], [0.0165, 0.436], [0.0175, 0.44], [0.0165, 0.443], [0, 0.443]], 22), 0x4e4238, { rust: 0.42, wear: 0.4, fn: gilt });
    const bars = []; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, C = Math.cos(a), S1 = Math.sin(a); bars.push(K.tubeR([[C * 0.0145, 0.44, S1 * 0.0145], [C * 0.03, 0.462, S1 * 0.03], [C * 0.031, 0.485, S1 * 0.031], [C * 0.017, 0.508, S1 * 0.017], [C * 0.006, 0.516, S1 * 0.006]], (t) => 0.0034 - 0.0008 * t, 7, 16), K.spike(0.0034, 0.016, [C * 0.0315, 0.474, S1 * 0.0315], [0, -a, -1.1])); } b.add('metal', bars.concat([turn([[0, 0.512], [0.0088, 0.513], [0.0098, 0.518], [0.005, 0.523], [0.0062, 0.529], [0.0052, 0.537], [0, 0.546]], 14)]), 0x54473a, { rust: 0.36, fn: gilt }); b.add('gloss', flat(chip(6, 22, 0.0165, 0.02, 0.0165).translate(0, 0.476, 0)), 0x3c0d14, { grime: 0.2, n: 0.4 }); b.add('lea', coil(0.0084, 0.0017, 0.14, 0.262, 32, 5), 0x2a1c14, { grime: 0.5 });
  });
  // (a god that no one names: it squats, holds its knees, its long face looks up; feet and brow polished by hands)
  MODEL.v_idol = VAL(0.5, 'wood', (b, K, S) => {
    const f = (x0, y, z) => {
      const x = Math.abs(x0); let d = S.ell(x, y, z, 0, 0.062, -0.004, 0.0215, 0.032, 0.0195); d = S.smin(d, S.ell(x, y, z, 0, 0.034, -0.004, 0.0255, 0.018, 0.022), 0.012); d = S.smin(d, S.cone(x, y, z, 0, 0.088, -0.003, 0, 0.102, 0, 0.0115, 0.0105), 0.008);
      d = S.smin(d, S.ell(x, y, z, 0, 0.124, 0.003, 0.0165, 0.0255, 0.0185), 0.007); d = S.smin(d, S.box(x, y, z, 0, 0.133, 0.018, 0.0125, 0.0026, 0.0035, 0.002), 0.003); d = S.smin(d, S.box(x, y, z, 0, 0.122, 0.0215, 0.0032, 0.011, 0.0035, 0.002), 0.003); d = S.cut(d, S.ell(x, y, z, 0.0078, 0.1265, 0.0215, 0.0046, 0.0022, 0.004), 0.0015); d = S.cut(d, S.ell(x, y, z, 0, 0.107, 0.021, 0.0072, 0.0016, 0.005), 0.0015);
      d = S.smin(d, S.ell(x, y, z, 0.0168, 0.123, 0, 0.0035, 0.0085, 0.005), 0.002); d = S.smin(d, S.cone(x, y, z, 0, 0.143, -0.002, 0, 0.158, -0.007, 0.0105, 0.0062), 0.005);
      const leg = Math.min(S.cone(x, y, z, 0.015, 0.03, 0.006, 0.0225, 0.056, 0.0255, 0.0105, 0.0088), S.cone(x, y, z, 0.0225, 0.056, 0.0255, 0.0195, 0.014, 0.0245, 0.0084, 0.0066)); d = S.smin(d, leg, 0.004); d = S.smin(d, S.ell(x, y, z, 0.0195, 0.0115, 0.0315, 0.0075, 0.0052, 0.013), 0.003);
      const arm = Math.min(S.cone(x, y, z, 0.021, 0.085, -0.003, 0.0325, 0.0585, 0.0095, 0.0077, 0.0062), S.cone(x, y, z, 0.0325, 0.0585, 0.0095, 0.0075, 0.047, 0.0365, 0.006, 0.0052)); d = S.smin(d, arm, 0.003); d = S.smin(d, S.box(x, y, z, 0, 0.046, 0.037, 0.0098, 0.0066, 0.0048, 0.003), 0.003);
      return S.smin(d, S.box(x, y, z, 0, 0.0035, 0.006, 0.0425, 0.0068, 0.0345, 0.003), 0.0025);
    };
    b.add('wood', { sdf: [f, [-0.05, -0.008, -0.034], [0.05, 0.17, 0.048], 0.0038] }, EBONY, { grime: 0.15, n: 0.22, fn: (x, y, z, n, c) => { const k = sm(0.75, 1, z * 12 + 0.6 * n[2]) * 0.9; c[0] *= 1 + k; c[1] *= 1 + k * 0.85; c[2] *= 1 + k * 0.7; } }); b.add('shine', [turn([[0.0135, 0.0945], [0.0152, 0.0955], [0.0152, 0.0985], [0.0135, 0.0995]], 24).translate(0, -0.003, -0.001)], GOLD_O, { grime: 0.45 });
  }, { up: [1, 1, 1], float: true });
  // (heavy gold: a bowl with a true hollow, a knop, a foot of six leaves; four dull stones, a dent in its lip)
  MODEL.v_chalice = VAL(1.4, 'metal', (b, K) => {
    const g = turn([[0, 0.007], [0.03, 0.005], [0.05, 0], [0.0535, 0.002], [0.0535, 0.006], [0.05, 0.0092], [0.044, 0.0105], [0.03, 0.019], [0.0165, 0.034], [0.0115, 0.05], [0.0105, 0.062], [0.0135, 0.066], [0.0205, 0.073], [0.0215, 0.078], [0.0205, 0.083], [0.0135, 0.09], [0.0108, 0.094], [0.0125, 0.103], [0.026, 0.1115], [0.0405, 0.127], [0.047, 0.147], [0.0482, 0.17], [0.0498, 0.192], [0.0488, 0.1935], [0.0472, 0.1925], [0.0455, 0.17], [0.0442, 0.148], [0.0375, 0.129], [0.022, 0.116], [0, 0.1115]], 48), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { let x = P.getX(i), z = P.getZ(i); const y = P.getY(i), a = Math.atan2(z, x), k = 1 + 0.045 * Math.cos(a * 6) * sm(0.012, 0.004, y) * sm(0.03, 0.05, Math.hypot(x, z)) - 0.13 * sm(0.13, 0.195, y) * Math.pow(Math.max(0, Math.cos(a - 0.7)), 6); x *= k; z *= k; P.setX(i, x); P.setZ(i, z); } g.computeVertexNormals();
    b.add('shine', g, GOLD, { grime: 0.3, n: 0.1, fn: (x, y, z, n, c) => { const r = Math.hypot(x, z); if (n[1] > 0.1 && y > 0.105 && r < 0.047) { c[0] *= 0.55; c[1] *= 0.5; c[2] *= 0.45; } if (y > 0.15 && y < 0.166 && Math.abs(Math.sin(Math.atan2(z, x) * 12 + (y > 0.158 ? 1.57 : 0))) > 0.82) { c[0] *= 0.45; c[1] *= 0.42; c[2] *= 0.4; } } });
    b.add('shine', [0.1475, 0.1685].map((y) => turn([[0.0462 + (y - 0.1475) * 0.06, y - 0.0012], [0.0488 + (y - 0.1475) * 0.06, y], [0.0462 + (y - 0.1475) * 0.06, y + 0.0012]], 48)), GOLD, { grime: 0.2 });
    for (let i = 0; i < 4; i++) { const a = i * HX + 0.4, x = Math.cos(a) * 0.0215, z = Math.sin(a) * 0.0215; b.add('gloss', K.ball(0.0046, [x, 0.078, z], [1, 1, 1]), i % 2 ? 0x0f2c4e : 0x5a0b14, { n: 0.05, grime: 0 }); b.add('shine', new THREE.TorusGeometry(0.0047, 0.0009, 6, 18).rotateY(HX - a).translate(x * 1.04, 0.078, z * 1.04), GOLD); }
  });
  // (a skull lapped in leaf gold: a circlet, a band over the crown, the teeth; a plate with a stone at the brow)
  MODEL.v_skull = VAL(0.9, 'stone', function* (b, K, S) {
    const BS = G.GFX.boneSrc, M2 = G.GFX.Geo.merge, sk = M2([yield* S.meshG(BS.skull, [-0.1, -0.05, -0.115], [0.1, 0.19, 0.11], 0.0062)].concat(BS.teeth(-0.0245, 0.0275, 0.057, 5, false))), jw = M2([yield* S.meshG(BS.jaw, [-0.07, -0.085, -0.012], [0.07, 0.025, 0.105], 0.0056)].concat(BS.teeth(-0.0475, 0.0262, 0.056, 9, true))); yield; const gild = (x, y, z) => { const e = 0.0035 * nz2(x * 120, y * 120, z * 120), band = Math.abs(y - 0.103 - z * 0.12) < 0.0092 + e, crest = Math.abs(x) < 0.0085 + e && y > 0.1, mouth = y < 0.031 && z > 0.035; return band || crest || mouth; };
    const [au, bo] = part2(sk, gild, 0.0009); b.add('bone', bo, 0xb7a684, { grime: 0.45, n: 0.22, fn: (x, y, z, n, c) => { const k = z > 0.04 && y > 0.03 && y < 0.095 ? sm(0.095, 0.06, z) : 0; mixTo(c, 0x1c130c, k * 0.9); } }); b.add('shine', au, GOLD, { grime: 0.24, n: 0.16 });
    const [aj, bj] = part2(jw.translate(0, 0.0125, 0), (x, y, z) => y > -0.052 && z > 0.05 && Math.abs(x) < 0.03 && y < -0.03, 0.0006); b.add('bone', bj, 0xae9c7a, { grime: 0.45 }); if (aj.attributes.position.count) b.add('shine', aj, GOLD_O, { grime: 0.3 });
    b.add('shine', [K.ext([[-0.013, 0.007], [0, 0.017], [0.013, 0.007], [0.01, -0.008], [0, -0.0145], [-0.01, -0.008]], 0.0036, 0.001, null, 2).rotateX(-0.18).translate(0, 0.121, 0.0985), new THREE.TorusGeometry(0.0062, 0.001, 6, 20).rotateX(-0.18).translate(0, 0.1215, 0.1012)], GOLD, { grime: 0.2 }); b.add('gloss', K.ball(0.0056, [0, 0.1215, 0.1008], [1, 1.1, 0.6]), 0x4f0a12, { n: 0 });
  }, { true: false });
  // (a casket of dark wood bound in brass, its lid sprung: gems, a chain and coins heaped to the brim)
  MODEL.v_casket = VAL(2.2, 'wood', (b, K) => {
    const W = 0.085, D = 0.055, H = 0.058, t = 0.006; b.add('wood', [K.rbx(2 * W, H, t, 0.0012, 0, H / 2, D - t / 2), K.rbx(2 * W, H, t, 0.0012, 0, H / 2, -D + t / 2), K.rbx(t, H, 2 * D, 0.0012, W - t / 2, H / 2, 0), K.rbx(t, H, 2 * D, 0.0012, -W + t / 2, H / 2, 0), K.rbx(2 * W, t, 2 * D, 0.0012, 0, t / 2, 0)], 0x3f2416, { grime: 0.35, uv: 1.5 });
    const L = (g) => g.rotateX(-0.62).translate(0, H + 0.001, -D), arc = (r0, r1) => K.arcRing(r0, r1, 0.12, Math.PI - 0.12, 14); const lid = K.ext(arc(D - 0.0065, D).map(([x, y]) => [x, y * 0.62]), 2 * W - 0.004, 0.0008).rotateY(HX).translate(0, 0, D); b.add('wood', L(lid), 0x47291a, { grime: 0.3, uv: 1.5 }); b.add('wood', [-1, 1].map((s) => L(K.ext(Array.from({ length: 13 }, (_, i) => { const a = Math.PI * i / 12; return [Math.cos(a) * (D - 0.003), Math.sin(a) * (D - 0.003) * 0.62]; }), 0.006, 0.0008).rotateY(HX).translate(s * (W - 0.004), 0, D))), 0x3f2416, { grime: 0.3 });
    b.add('metal', [-0.055, 0.055].map((x) => L(K.ext(arc(D - 0.0008, D + 0.0022).map(([q, y]) => [q, y * 0.62]), 0.013, 0.0006).rotateY(HX).translate(x, 0, D))), BRASS, { grime: 0.35, wear: 0.3 }); const m = []; for (const x of [-0.055, 0.055]) m.push(K.rbx(0.013, H + 0.002, 0.0028, 0.0008, x, H / 2, D + 0.0006), K.rbx(0.013, H + 0.002, 0.0028, 0.0008, x, H / 2, -D - 0.0006)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.push(K.rbx(0.016, 0.016, 0.0026, 0.0008, sx * (W - 0.007), 0.009, sz * (D + 0.0006)), K.rbx(0.0026, 0.016, 0.016, 0.0008, sx * (W + 0.0006), 0.009, sz * (D - 0.007)), K.ball(0.0062, [sx * (W - 0.009), -0.003, sz * (D - 0.009)], [1, 0.8, 1]));
    m.push(K.rbx(0.024, 0.022, 0.0032, 0.001, 0, H - 0.014, D + 0.001), K.rbx(2 * W + 0.002, 0.0035, 2.4 * 0.002, 0.0006, 0, H - 0.001, D), K.rbx(2 * W + 0.002, 0.0035, 0.0048, 0.0006, 0, H - 0.001, -D)); b.add('metal', m, BRASS, { grime: 0.35, wear: 0.4 }); b.add('plain', [K.prism(0.0024, 0.001, [0, H - 0.0115, D + 0.0029], [HX, 0, 0], 10), K.rbx(0.002, 0.007, 0.001, 0.0002, 0, H - 0.0165, D + 0.0029)], 0x0c0a08, { n: 0 });
    b.add('wool', K.rbx(2 * W - 2 * t, 0.004, 2 * D - 2 * t, 0.001, 0, 0.034, 0), 0x3a1013, { grime: 0.3 }); const col = [0x6d0c18, 0x0f2f66, 0x134a34, 0x7a5a12, 0x8a8f98, 0x4a1a56]; for (let i = 0; i < 30; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / 30), x = Math.cos(a) * q * (W - 0.018), z = Math.sin(a) * q * (D - 0.016), y = 0.043 + (1 - q) * 0.017 + 0.004 * hsh(i, 1), r = 0.0062 + 0.0045 * hsh(i, 2), g = i % 3 === 0 ? stepCut(r * 1.1, r * 0.8, r * 1.1) : i % 3 === 1 ? brilliant(r) : KT().ball(r * 0.72, [0, 0, 0]); b.add('gloss', g.rotateX(hsh(i, 3) * 1.1 - 0.4).rotateZ(hsh(i, 4) - 0.5).rotateY(a).translate(x, y, z), i % 3 === 2 ? 0xb6ad98 : col[i % 6], { n: 0.1, grime: 0, fn: i % 3 === 2 ? null : deep(i) }); }
    b.add('shine', chainOf([[-0.07, 0.047, 0.01], [-0.04, 0.056, 0.03], [0, 0.063, 0.02], [0.03, 0.06, 0.036], [0.036, 0.062, 0.05], [0.038, 0.052, 0.0585], [0.04, 0.03, 0.0595]], 0.0034, 0.0009, { sides: 5, seg: 10 }), GOLD, { grime: 0.2 }); b.add('shine', [0, 1, 2, 3].map((i) => turn([[0, -0.0009], [0.0105, -0.0009], [0.011, 0], [0.0105, 0.0009], [0, 0.0009]], 20).rotateX(0.4 * hsh(i, 8)).rotateZ(0.5 - hsh(i, 9)).translate(-0.045 + i * 0.031, 0.0515 + 0.004 * hsh(i, 4), -0.02 + 0.03 * hsh(i, 5)))
      , GOLD_O, { grime: 0.25 });
  }, { up: [1, 1, 1] });
  // (a king's crown, bent, the blood of its last wearer dried black down one side; one stone gone from its seat)
  MODEL.v_crown = VAL(1.3, 'metal', (b, K) => {
    const R = 0.083, N = 8, sq = (g) => { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x); P.setXYZ(i, x * 1.06 + 0.1 * y * Math.max(0, Math.cos(a)) * 0.6, y - 0.006 * Math.sin(a * 2 + 1), z * 0.94); } return g; };
    const blood = (x, y, z, n, c) => { const a = Math.atan2(z, x), e = nz2(x * 45, y * 22, z * 45), run = Math.abs(Math.sin(a * 9 + 0.6)) * 0.03, k = sm(0.1, 0.34, Math.cos(a - 1.25) - 0.35 + e * 0.4 - Math.max(0, 0.02 - y + run) * 9); mixTo(c, 0x24070a, k * 0.92); };
    const band = turn([[R - 0.0022, 0], [R + 0.002, 0], [R + 0.0035, 0.002], [R + 0.0035, 0.0055], [R + 0.001, 0.0075], [R + 0.0006, 0.0265], [R + 0.0035, 0.0285], [R + 0.0035, 0.032], [R + 0.002, 0.034], [R - 0.0022, 0.034], [R - 0.0022, 0]], 72); b.add('shine', sq(band), GOLD, { grime: 0.28, n: 0.12, fn: blood });
    const fl = [], sm2 = [], seat = []; for (let i = 0; i < N; i++) { const a = i / N * TAU, big = i % 2 === 0, h = big ? 0.062 : 0.04, O = big ? [[-0.0045, 0], [0.0045, 0], [0.0042, 0.018], [0.0128, 0.0205], [0.0168, 0.0285], [0.0125, 0.0345], [0.0068, 0.0325], [0.0078, 0.046], [0, h], [-0.0078, 0.046], [-0.0068, 0.0325], [-0.0125, 0.0345], [-0.0168, 0.0285], [-0.0128, 0.0205], [-0.0042, 0.018]] : [[-0.007, 0], [0.007, 0], [0.0052, 0.016], [0.0076, 0.024], [0, h], [-0.0076, 0.024], [-0.0052, 0.016]]; const T = (g) => sq(g.rotateX(-0.1).translate(0, 0.031, R).rotateY(HX - a)); fl.push(T(K.ext(O, 0.0034, 0.0009, null, 2)), T(K.ball(0.0034, [0, h + 0.0015, 0]))); const S = (g) => sq(g.translate(0, 0.017, R + 0.002).rotateY(HX - a)); seat.push(S(new THREE.TorusGeometry(0.0068, 0.0012, 6, 20).scale(big ? 1.15 : 0.8, big ? 0.95 : 0.8, 1))); if (i !== 3) sm2.push([S((big ? stepCut(0.0068, 0.0055, 0.0068).rotateX(HX) : K.ball(0.0046, [0, 0, 0], [1, 1, 0.8])).translate(0, 0, 0)), big]); for (const s of [-1, 1]) seat.push(S(K.ball(0.0016, [s * 0.0165, 0, 0]))); }
    b.add('shine', fl.concat(seat), GOLD, { grime: 0.26, n: 0.1, fn: blood }); for (const [g, big] of sm2) b.add('gloss', g, big ? 0x5a0911 : 0x10234a, { n: 0.1, grime: 0, fn: deep(4) }); b.add('wool', turn([[R - 0.0035, 0.003], [R - 0.003, 0.03], [R - 0.012, 0.045], [R - 0.0135, 0.044], [R - 0.0055, 0.029], [R - 0.0055, 0.003]], 48).applyMatrix4(new THREE.Matrix4().makeScale(1.05, 1, 0.94)), 0x32090d, { grime: 0.5, n: 0.3 });
  }, { up: [1, 1, 1] });
  // (a panel from an altar: a saint in a dark hood on a ground of gold, one hand raised; the paint has flaked to the wood, a crack runs down it)
  MODEL.v_icon = VAL(2.4, 'wood', (b, K) => {
    const W = 0.19, H = 0.26, e = (x, y, cx, cy, rx, ry) => 1 - Math.hypot((x - cx) / rx, (y - cy) / ry), crack = (x, y) => Math.abs(x - 0.031 - 0.006 * Math.sin(y * 40) - 0.004 * Math.sin(y * 97)) , lost = (x, y) => sm(0.4, 0.5, nz2(x * 26 + 4, y * 24 + 1, 0.4) + 0.35 * sm(-0.07, -0.13, y) + 0.25 * sm(0.006, 0, crack(x, y)) + 0.12 * nz(x * 190, y * 180, 1));
    const zone = (x, y) => { const face = e(x, y, 0.001, 0.046, 0.021, 0.029), hood = Math.max(e(x, y, 0, 0.044, 0.036, 0.046), y < 0.03 ? e(x, y, 0, -0.125, 0.083, 0.155) : -1), hand = Math.max(e(x, y, 0.029, -0.036, 0.0095, 0.012), y > -0.03 ? Math.max(e(x, y, 0.0258, -0.014, 0.0031, 0.016), e(x, y, 0.0322, -0.013, 0.0031, 0.017)) : -1, e(x, y, 0.0385, -0.031, 0.0032, 0.0095)), robe = y < 0.004 ? 1 - Math.abs(x) / (0.012 + (0.004 - y) * 0.19) : -1, halo = Math.hypot(x, y - 0.047); return { face, hood, hand, robe, halo }; };
    const h = (x, y) => { const q = zone(x, y); let z = 0.0008 * sm(0.062, 0.06, q.halo) + 0.0010 * sm(0.0032, 0, Math.abs(q.halo - 0.059)); z = Math.max(z, 0.0062 * Math.pow(Math.max(0, q.hood), 0.4)); if (q.hood > 0) z += 0.0011 * Math.sin((x * 150 + Math.abs(x) * y * 1400) * (x > 0 ? 1 : -1)) * sm(0.03, 0.0, y) * sm(0, 0.2, q.hood); if (q.face > 0) z = 0.0036 + 0.0044 * Math.pow(q.face, 0.6) + 0.0022 * sm(0.0038, 0, Math.abs(x - 0.001)) * sm(0.03, 0.036, y) * sm(0.058, 0.05, y) - 0.0014 * Math.max(0, e(Math.abs(x - 0.001), y, 0.0085, 0.05, 0.0062, 0.0036)); if (q.hand > 0) z = 0.0075 + 0.0034 * Math.pow(q.hand, 0.5); return z - 0.0009 * lost(x, y) - 0.002 * sm(0.0022, 0, crack(x, y)); };
    const g = relief(W, H, 76, 104, 0.014, h), gold = (x, y) => { const q = zone(x, y); return q.hood < 0 && q.hand < 0 && lost(x, y) < 0.5; }, [au, pa] = part2(g, (x, y, z) => z > -0.003 && gold(x, y), 0);
    const tone = (x, y, z, n, c) => {
      if (z < -0.004 || n[2] < 0.2) { mixTo(c, 0x35210f, 1); return; } const q = zone(x, y); let col = 0x23282f; if (q.hood > 0) { col = 0x20303c; if (q.robe > 0) col = 0x4e1714; if (q.hood < 0.045 || (q.robe > 0 && q.robe < 0.1)) col = 0x7a5a22; if (y < 0.012 && Math.sin(x * 150 + Math.abs(x) * y * 1400) < -0.55) col = 0x121a22; }
      if (q.face > -0.02) { const ax = Math.abs(x - 0.001); col = 0x7d5a3a; if (q.face < 0.13) col = 0x3a2416; else if (e(ax, y, 0.0085, 0.05, 0.0052, 0.0019) > 0) col = 0x120c08; else if (Math.abs(y - 0.0575) < 0.0011 && ax > 0.003 && ax < 0.0145) col = 0x2a180e; else if (Math.abs(y - 0.0318) < 0.0012 && ax < 0.0055) col = 0x4a1c14; else if (ax < 0.0022 && y < 0.055 && y > 0.036) col = 0x94704a; else if (y < 0.029) col = 0x3c2718; } if (q.hand > 0) col = q.hand < 0.2 ? 0x3c2617 : 0x80603e;
      const k = 0.82 + 0.3 * nz2(x * 90, y * 90, 2); mixTo(c, col, 1); c[0] *= k; c[1] *= k; c[2] *= k; const L = lost(x, y); mixTo(c, 0x5a3d22, L * 0.95); mixTo(c, 0x0c0806, sm(0.0024, 0.0008, crack(x, y)));
    };
    b.add('shine', au, 0xb08a38, { grime: 0.36, n: 0.14, fn: (x, y, z, n, c) => { const q = Math.hypot(x, y - 0.047), a = Math.atan2(y - 0.047, x); let k = 0; if (q > 0.044 && q < 0.056) k = Math.abs(Math.sin(a * 22)) > 0.7 ? 0.6 : 0; if (Math.abs(q - 0.0615) < 0.0014) k = 0.7; mixTo(c, 0x1e1408, k + 0.7 * sm(0.0024, 0.0008, crack(x, y))); mixTo(c, 0x5a2414, 0.7 * sm(0.18, 0.42, lost(x, y) + 0.35 * nz2(x * 70, y * 70, 7))); } }); b.add('plain', pa, 0xffffff, { n: 0.1, grime: 0.25, fn: tone });
    const fr = [], w = 0.017; for (const s of [-1, 1]) fr.push(K.rbx(w, H + 2 * w, 0.026, 0.004, s * (W / 2 + w / 2 - 0.001), 0, -0.002), K.rbx(W, w, 0.026, 0.004, 0, s * (H / 2 + w / 2 - 0.001), -0.002)); b.add('wood', fr, 0x4a2c18, { grime: 0.35, wear: 0.2 }); b.add('shine', [-1, 1].flatMap((s) => [K.rbx(0.0035, H, 0.003, 0.001, s * (W / 2 + 0.001), 0, 0.011), K.rbx(W, 0.0035, 0.003, 0.001, 0, s * (H / 2 + 0.001), 0.011)]), 0x9c7a34, { grime: 0.4 });
    const c4 = []; for (const x of [-1, 1]) for (const y of [-1, 1]) c4.push(K.ext([[0, 0], [0.036, 0], [0.036, 0.0165], [0.0165, 0.036], [0, 0.036]], 0.0022, 0.0006).translate(-0.018, -0.018, 0).scale(-x, -y, 1).translate(x * (W / 2 - 0.0005), y * (H / 2 - 0.0005), 0.0118), K.ball(0.0036, [x * (W / 2 + 0.0075), y * (H / 2 + 0.0075), 0.0132], [1, 1, 0.6])); b.add('metal', c4.map((g2) => { const q = g2.index ? g2.toNonIndexed() : g2; q.computeVertexNormals(); return q; }), 0x7a6236, { grime: 0.4 });
  }, { up: [1, 1, 1], float: true });
  // (a heart as it is in the breast, of black glass; it has split along its cracks and deep in them there is still heat)
  MODEL.v_heart = VAL(1.8, 'glass', (b, K) => {
    const shape = (x, y, z) => { const t = clamp((y + 1) / 2, 0, 1), w = 0.3 + 0.78 * Math.pow(t, 0.62) * (1 - 0.32 * Math.pow(t, 5)); return [x * w + 0.3 * (1 - t) * (1 - t) + 0.05 * Math.sin(z * 4), y * 1.12 - 0.2 * sm(0.5, 1, y) * sm(0.4, 0, Math.abs(x + 0.1)), z * w * 0.8]; };
    const g0 = new THREE.IcosahedronGeometry(1, 5), P = (g0.index ? g0.toNonIndexed() : g0).attributes.position, S1 = 0.052, seeds = []; for (let i = 0; i < 15; i++) { const y = 1 - 2 * (i + 0.5) / 15, a = i * 2.39996 + hsh(i, 3), q = Math.sqrt(1 - y * y); seeds.push(V(Math.cos(a) * q, y, Math.sin(a) * q)); }
    const pos = [], by = seeds.map(() => []); const m = V(); for (let i = 0; i + 2 < P.count; i += 3) { m.set(0, 0, 0); for (let j = 0; j < 3; j++) m.add(V().fromBufferAttribute(P, i + j)); m.normalize(); let bi = 0, bd = -2; seeds.forEach((s, k) => { const d = m.dot(s) + 0.05 * nz(m.x * 5, m.y * 5, m.z * 5 + k); if (d > bd) { bd = d; bi = k; } }); by[bi].push(i); }
    by.forEach((l, k) => { const s = seeds[k], edge = V(); for (const i of l) for (let j = 0; j < 3; j++) { const v = V().fromBufferAttribute(P, i + j).normalize(); edge.copy(s).multiplyScalar(v.dot(s)); v.lerp(edge, 0.042); const bump = 1 + 0.07 * nz2(v.x * 2.4 + 1, v.y * 2.4, v.z * 2.4) + 0.035 * hsh(k, 6), q = shape(v.x * bump, v.y * bump, v.z * bump); pos.push(q[0] * S1, q[1] * S1, q[2] * S1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); flat(g); const N = g.attributes.normal, Q = g.attributes.position, n1 = V(); for (let i = 0; i < N.count; i++) { n1.set(Math.round(N.getX(i) * 3.2) / 3.2, Math.round(N.getY(i) * 3.2) / 3.2, Math.round(N.getZ(i) * 3.2) / 3.2).normalize(); if (n1.lengthSq() > 0.5) N.setXYZ(i, n1.x, n1.y, n1.z); } void Q;
    b.add('gloss', g, 0x101014, { n: 0.5, grime: 0, fn: (x, y, z, n, c) => { const k = 0.7 + 0.8 * hsh(Math.round(n[0] * 9), Math.round(n[1] * 9) + Math.round(n[2] * 9) * 5); c[0] *= k; c[1] *= k; c[2] *= k; } });
    const core = new THREE.IcosahedronGeometry(1, 3), C = core.attributes.position; for (let i = 0; i < C.count; i++) { const x = C.getX(i), y = C.getY(i), z = C.getZ(i), q = shape(x, y, z); C.setXYZ(i, q[0] * S1 * 0.93, q[1] * S1 * 0.94, q[2] * S1 * 0.92); } b.add('hot', core, 0);
    const tb = (pts, r) => { const q = K.tubeR(pts, r, 9, 14).toNonIndexed(); q.computeVertexNormals(); return q; }; b.add('gloss', [tb([[-0.006, 0.03, 0], [-0.01, 0.062, 0.002], [0.002, 0.079, 0.002], [0.021, 0.078, -0.002], [0.029, 0.064, -0.006]], (t) => 0.0128 - 0.0035 * t), tb([[0.012, 0.036, 0.012], [0.013, 0.058, 0.0135], [0.026, 0.069, 0.007]], (t) => 0.0098 - 0.002 * t), tb([[-0.029, 0.03, -0.004], [-0.031, 0.062, -0.008]], (t) => 0.0082 - 0.0008 * t), tb([[0.0, 0.077, 0.002], [-0.002, 0.092, 0.003]], (t) => 0.0052 - 0.001 * t), tb([[0.012, 0.079, 0], [0.013, 0.091, -0.002]], (t) => 0.0046 - 0.001 * t)], 0x141318, { n: 0.4, grime: 0 });
    b.add('hot', [[0.029, 0.0637, -0.0062, 0.0064, [0.9, 0, 0.2]], [-0.0021, 0.0922, 0.003, 0.0028, [0, 0, 0]]].map(([x, y, z, r, q]) => K.ball(r, [x, y, z], [1, 0.25, 1]).toNonIndexed()), 0);
  }, { up: [1, 1, 1] });
  // a cloth in folds: a line (x, y) pushed along z, w wide, th thick, its face stirred by off(s, z)
  function folds(line, w, nz1, th, off) {
    const P = new THREE.SplineCurve(line.map((p) => new THREE.Vector2(p[0], p[1]))).getSpacedPoints(line.length * 5), n = P.length, pos = [], idx = []; for (const s of [1, -1]) for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l; for (let j = 0; j <= nz1; j++) { const z = (j / nz1 - 0.5) * w, o = off(i / (n - 1), j / nz1); pos.push(P[i].x + nx * th / 2 * s + o[0], P[i].y + ny * th / 2 * s + o[1], z + o[2]); } }
    const R = nz1 + 1, O = n * R; for (let i = 0; i + 1 < n; i++) for (let j = 0; j < nz1; j++) { const a = i * R + j, c = a + R; idx.push(a, a + 1, c, a + 1, c + 1, c, O + a, O + c, O + a + 1, O + a + 1, O + c, O + c + 1); } for (let i = 0; i + 1 < n; i++) for (const j of [0, nz1]) { const a = i * R + j, c = a + R; if (j) idx.push(a, O + a, c, c, O + a, O + c); else idx.push(a, c, O + a, c, O + c, O + a); } for (const i of [0, n - 1]) for (let j = 0; j < nz1; j++) { const a = i * R + j; if (i) idx.push(a, a + 1, O + a, a + 1, O + a + 1, O + a); else idx.push(a, O + a, a + 1, a + 1, O + a, O + a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // (the shroud: folded over itself many times, bound with a cord and sealed; the shadow of a face on it, burns at its folds)
  MODEL.v_relic = VAL(0.8, 'cloth', (b, K) => {
    const L = [], X1 = 0.15, dy = 0.0105; for (let i = 0; i < 6; i++) { const s = i % 2 ? -1 : 1, y = i * dy, e0 = X1 * (1 - 0.05 * hsh(i, 2)), e1 = X1 * (1 - 0.05 * hsh(i, 3)); for (const t of [-0.92, -0.5, 0, 0.5, 0.92]) L.push([s * t * (t < 0 ? e0 : e1), y + 0.0012 * Math.sin(t * 5 + i)]); if (i < 5) L.push([s * (e1 + 0.006), y + dy / 2]); }
    const g = folds(L, 0.205, 26, 0.0034, (s, z) => { const u = z - 0.5; return [0.003 * Math.sin(z * 9 + s * 30), (0.0042 * nz2(s * 40, z * 6, 1) + 0.002 * Math.sin(z * 21 + s * 60)) * sm(0, 0.3, s) - 0.012 * Math.pow(Math.abs(u) * 2, 5) * s, 0.004 * Math.sin(s * 47)]; }), top = 5 * dy;
    b.add('weave', g, 0xa8997c, { grime: 0.3, n: 0.14, sc: 2, fn: (x, y, z, n, c) => { if (y > top - 0.006 && n[1] > 0.1) { const X = z, Y = -x + 0.02, f = 1 - Math.hypot(X / 0.045, Y / 0.066), ey = Math.max(0, 1 - Math.hypot((Math.abs(X) - 0.017) / 0.0095, (Y - 0.012) / 0.0062)), no = sm(0.006, 0.001, Math.abs(X)) * sm(-0.024, -0.016, Y) * sm(0.016, 0.004, Y), mo = sm(0.0045, 0.001, Math.abs(Y + 0.034)) * sm(0.017, 0.01, Math.abs(X)); mixTo(c, 0x5a3f26, 0.62 * sm(0, 0.35, f) * (0.7 + 0.3 * nz2(x * 40, 1, z * 40)) + 0.0); mixTo(c, 0x2a1a10, 0.75 * Math.max(sm(0.1, 0.6, ey), no * 0.6, mo * 0.8)); } const bn = sm(0.55, 0.75, nz2(x * 21 + 2, y * 9, z * 24 + 1) + 0.3 * sm(0.13, 0.155, Math.abs(x))); mixTo(c, 0x130c07, bn * 0.95); } });
    const cord = (pts) => K.tubeR(pts, 0.0024, 7, 60); b.add('weave', [cord([[-0.062, -0.004, -0.112], [-0.064, 0.03, -0.113], [-0.066, top + 0.0045, -0.09], [-0.068, top + 0.0052, 0], [-0.066, top + 0.0045, 0.09], [-0.064, 0.03, 0.113], [-0.062, -0.004, 0.112]]), cord([[0.076, -0.004, -0.112], [0.078, 0.03, -0.113], [0.08, top + 0.0045, -0.09], [0.079, top + 0.0055, 0], [0.08, top + 0.0045, 0.09], [0.078, 0.03, 0.113], [0.076, -0.004, 0.112]])], 0x6a4a28, { n: 0.3 });
    b.add('weave', [K.tubeR([[0.079, top + 0.006, 0.02], [0.094, top + 0.0065, 0.034], [0.11, top + 0.005, 0.026], [0.128, top + 0.004, 0.042]], 0.0019, 6, 20), K.tubeR([[0.079, top + 0.006, 0.02], [0.088, top + 0.0065, 0.006], [0.108, top + 0.0055, 0.006], [0.12, top + 0.0045, -0.012]], 0.0019, 6, 20)], 0x6a4a28, { n: 0.3 }); b.add('plain', K.lump(0.0135, 2, 0.1, 4, [0.08, top + 0.0075, 0.02], [1, 0.32, 1.05]), 0x4c1012, { n: 0.2, grime: 0.2 }); b.add('plain', new THREE.TorusGeometry(0.0072, 0.0009, 5, 22).rotateX(HX).translate(0.08, top + 0.0118, 0.02), 0x5e1618);
  }, { up: [1, 1, 1], float: true });

  // ---- the odd-shaped ones ----
  // a key of the old kind: a bow, a collared shank, the bit cut with wards. Along +x from its bow
  const keyOf = (L, r, bow, teeth) => { const K = KT(), l = [new THREE.TorusGeometry(bow, r * 0.95, 8, 24).scale(1.15, 0.92, 1), K.prism(r, L, [bow + L / 2, 0, 0], [0, 0, HX], 10), turn([[r, -0.003], [r * 1.55, -0.002], [r * 1.55, 0.002], [r, 0.003]], 12).rotateZ(HX).translate(bow + 0.006, 0, 0), turn([[r, -0.002], [r * 1.35, -0.001], [r * 1.35, 0.001], [r, 0.002]], 12).rotateZ(HX).translate(bow + 0.013, 0, 0), K.prism(r * 0.62, 0.005, [bow + L + 0.0025, 0, 0], [0, 0, HX], 8)]; l.push(K.ext(teeth.map(([x, y]) => [bow + L - x, -r * 0.5 - y]), r * 0.95, 0.0005)); return l; };
  const BIT = [[[0.001, 0], [0.001, 0.013], [0.0045, 0.013], [0.0045, 0.0075], [0.007, 0.0075], [0.007, 0.015], [0.0105, 0.015], [0.0105, 0.009], [0.0128, 0.009], [0.0128, 0.0135], [0.0165, 0.0135], [0.0165, 0]], [[0.001, 0], [0.001, 0.011], [0.009, 0.011], [0.009, 0.0055], [0.0115, 0.0055], [0.0115, 0.011], [0.0145, 0.011], [0.0145, 0]], [[0.001, 0], [0.001, 0.01], [0.0035, 0.01], [0.0035, 0.004], [0.0055, 0.004], [0.0055, 0.01], [0.008, 0.01], [0.008, 0.004], [0.01, 0.004], [0.01, 0.01], [0.0125, 0.01], [0.0125, 0]]];
  const turnOver = (l) => l.map((g) => { const q = g.index ? g.toNonIndexed() : g; return q; });
  MODEL.r_keys = VAL(0.6, 'metal', (b) => {
    const rust = { rust: 0.45, wear: 0.4, n: 0.25 }; b.add('metal', new THREE.TorusGeometry(0.05, 0.0036, 9, 48).scale(1.04, 0.97, 1), 0x4e4842, rust);
    const T = (l, a, dz, tilt) => turnOver(l).map((g) => g.rotateX(tilt).rotateZ(a).translate(Math.cos(a) * 0.044, Math.sin(a) * 0.044, dz)); b.add('metal', T(keyOf(0.092, 0.0044, 0.0165, BIT[0]), 0.12, 0.003, 0.35), 0x5c554c, rust); b.add('metal', T(keyOf(0.075, 0.0036, 0.0135, BIT[1]), -0.42, -0.002, -0.3), 0x7a6136, { rust: 0.15, grime: 0.4, wear: 0.4 }); b.add('metal', T(keyOf(0.082, 0.004, 0.0145, BIT[2]), -1.25, 0.002, 0.28), 0x56504a, rust); b.add('metal', T(keyOf(0.056, 0.003, 0.011, BIT[1]), -1.72, -0.002, -0.4), 0x4a443e, rust); b.add('metal', T(keyOf(0.05, 0.0026, 0.0095, BIT[2]), 0.75, -0.001, 0.4), 0x6a6054, rust);
  }, { up: [1, 1, 1] });
  // (a headsman's axe: a broad beard of iron, notched along its edge, on a haft bound and bound again with hide)
  MODEL.r_axe = VAL(3.2, 'metal', (b, K) => {
    const edge = []; for (let i = 0; i <= 22; i++) { const t = i / 22, y = 0.128 - 0.262 * t, nick = (i === 6 ? 0.007 : i === 7 ? 0.0035 : i === 14 ? 0.009 : i === 15 ? 0.0055 : i === 19 ? 0.004 : 0) + 0.0012 * hsh(i, 1); edge.push([0.172 + 0.026 * Math.sin(t * Math.PI) - nick, y]); }
    const inner = edge.map(([x, y]) => [x - 0.022, y * 0.965]), body = [[0.0, 0.034], [0.05, 0.04], [0.095, 0.07], [0.14, 0.123]].concat(inner, [[0.138, -0.13], [0.105, -0.085], [0.06, -0.044], [0.0, -0.036]]);
    b.add('metal', K.ext(body, 0.013, 0.004, null, 2), 0x56524c, { rust: 0.24, wear: 0.4, n: 0.3 }); const pos = [], tri = (a, c, d) => pos.push(...a, ...c, ...d); for (let i = 0; i < 22; i++) { const p = [inner[i][0] - 0.001, inner[i][1]], q = [inner[i + 1][0] - 0.001, inner[i + 1][1]], e0 = edge[i], e1 = edge[i + 1], zt = 0.0042; tri([p[0], p[1], zt], [q[0], q[1], zt], [e0[0], e0[1], 0]); tri([q[0], q[1], zt], [e1[0], e1[1], 0], [e0[0], e0[1], 0]); tri([p[0], p[1], -zt], [e0[0], e0[1], 0], [q[0], q[1], -zt]); tri([q[0], q[1], -zt], [e0[0], e0[1], 0], [e1[0], e1[1], 0]); } const bl = new THREE.BufferGeometry(); bl.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bl.computeVertexNormals(); b.add('metal', bl, 0x8d8a84, { grime: 0.35, rust: 0.08, fn: (x, y, z, n, c) => { const k = sm(0.35, 0.6, nz2(x * 40, y * 26, 5)); mixTo(c, 0x2a0c0a, k * 0.6); } });
    b.add('metal', [K.rbx(0.05, 0.086, 0.042, 0.006, -0.004, 0, 0), K.rbx(0.03, 0.05, 0.034, 0.005, -0.036, 0, 0)], 0x4a4640, { rust: 0.28, wear: 0.5 }); b.add('wood', K.tubeR([[0, 0.062, 0], [0, 0, 0], [0.004, -0.2, 0], [0, -0.42, 0], [-0.004, -0.56, 0], [0, -0.6, 0]], (t) => 0.0152 + 0.003 * t * t + (t > 0.97 ? 0.002 : 0), 12, 40), 0x5a3c26, { grime: 0.45, n: 0.3 }); b.add('metal', K.rbx(0.02, 0.006, 0.006, 0.001, 0, 0.062, 0), IRON_D);
    b.add('lea', [coil(0.0186, 0.0032, -0.56, -0.4, 21, 5).translate(-0.001, 0, 0), coil(0.0182, 0.003, -0.335, -0.27, 9, 5).translate(0.003, 0, 0)], 0x2c1d13, { grime: 0.5, n: 0.3 }); b.add('lea', K.tubeR([[0.014, -0.4, 0.012], [0.026, -0.42, 0.018], [0.03, -0.45, 0.014], [0.036, -0.475, 0.02]], (t) => 0.0028 - 0.001 * t, 5, 12), 0x2c1d13);
  }, { fwd: [1, -1, 1] });
  // (a branch of a chapel's candlestick folded over at its root by the roof that fell on it)
  MODEL.r_candle = VAL(1.5, 'metal', (b, K) => {
    const arm = K.tubeR([[0, 0.3, 0], [0.002, 0.2, 0], [-0.004, 0.1, 0.002], [0.004, 0.045, 0.004], [0.03, 0.012, 0.002], [0.08, 0.002, 0], [0.14, 0.004, -0.002], [0.178, 0.004, 0]], (t) => 0.0074 - 0.0008 * Math.sin(t * Math.PI), 12, 60); b.add('metal', arm, 0x7d6334, { grime: 0.45, rust: 0.05, wear: 0.2 }); const kn = (g, p, r) => xf(g, p, r);
    b.add('metal', [kn(turn([[0.0066, -0.009], [0.0125, -0.005], [0.0138, 0], [0.0125, 0.005], [0.0066, 0.009]], 18), [0.001, 0.215, 0]), kn(turn([[0.0066, -0.009], [0.0125, -0.005], [0.0138, 0], [0.0125, 0.005], [0.0066, 0.009]], 18), [-0.003, 0.12, 0.002]), kn(turn([[0.0066, -0.007], [0.0118, -0.004], [0.0118, 0.004], [0.0066, 0.007]], 18), [0.1, 0.002, 0], [0, 0, HX])], 0x86693a, { grime: 0.4, wear: 0.3 });
    const cup = () => turn([[0, 0], [0.008, 0], [0.0135, 0.006], [0.034, 0.013], [0.0365, 0.0155], [0.0365, 0.0185], [0.0345, 0.0185], [0.0155, 0.0145], [0.0145, 0.015], [0.0145, 0.03], [0.0165, 0.032], [0.0165, 0.034], [0.0128, 0.034], [0.0128, 0.02], [0, 0.02]], 26); b.add('metal', [cup().translate(0, 0.297, 0), cup().rotateZ(0.34).translate(0.176, 0.002, 0), new THREE.TorusGeometry(0.0235, 0.0038, 8, 22).scale(1, 0.8, 1).translate(0.036, 0.047, 0.006)], 0x86693a, { grime: 0.4, wear: 0.3 });
    stump(b, 0, 0.317, 0, 0.0126, 0.05, 2.2); const c2 = bench(); stump(c2, 0, 0.02, 0, 0.0126, 0.034, 0.5); for (const p of c2.L) b.add('plain', p.g.rotateZ(0.34).translate(0.176, 0.002, 0), p.hex, p.o); b.add('metal', [K.spike(0.0085, 0.02, [0.0065, 0.028, -0.004], [0.4, 0, 2.2]), K.spike(0.006, 0.014, [-0.0055, 0.056, 0.004], [0, 0.5, 1.4])], 0x5e4a28, { rust: 0.1 });
  });
  // (a ritual maul: a block of iron hooped in bronze, a closed eye in a ring on either side of it, the faces beaten smooth)
  MODEL.r_hammer = VAL(6, 'metal', (b, K) => {
    b.add('metal', [K.ext([[-0.038, -0.029], [-0.029, -0.038], [0.029, -0.038], [0.038, -0.029], [0.038, 0.029], [0.029, 0.038], [-0.029, 0.038], [-0.038, 0.029]], 0.24, 0.003).rotateY(HX), K.ext([[-0.044, -0.034], [-0.034, -0.044], [0.034, -0.044], [0.044, -0.034], [0.044, 0.034], [0.034, 0.044], [-0.034, 0.044], [-0.044, 0.034]], 0.03, 0.006, null, 2).rotateY(HX).translate(0.128, 0, 0), K.ext([[-0.044, -0.034], [-0.034, -0.044], [0.034, -0.044], [0.044, -0.034], [0.044, 0.034], [0.034, 0.044], [-0.034, 0.044], [-0.044, 0.034]], 0.03, 0.006, null, 2).rotateY(HX).translate(-0.128, 0, 0)], 0x4f4b46, { rust: 0.14, wear: 0.6, n: 0.25, fn: (x, y, z, n, c) => { if (Math.abs(n[0]) > 0.8) { c[0] = c[0] * 1.9 + 0.02; c[1] *= 1.7; c[2] *= 1.6; } } });
    b.add('metal', [-0.075, 0.075].map((x) => K.ext([[-0.042, -0.032], [-0.032, -0.042], [0.032, -0.042], [0.042, -0.032], [0.042, 0.032], [0.032, 0.042], [-0.032, 0.042], [-0.042, 0.032]], 0.016, 0.002).rotateY(HX).translate(x, 0, 0)), BRONZE, { grime: 0.35, wear: 0.4 }); const eye = []; for (const s of [-1, 1]) { eye.push(new THREE.TorusGeometry(0.0225, 0.0032, 8, 30).translate(0, 0, s * 0.0385), K.ball(0.0125, [0, 0, s * 0.037], [1.15, 0.85, 0.42]), K.tubeR([[-0.0165, 0.001, s * 0.0395], [0, -0.0035, s * 0.043], [0.0165, 0.001, s * 0.0395]], 0.0014, 5, 14)); for (let i = 0; i < 5; i++) { const q = (i - 2) * 0.0052; eye.push(K.tubeR([[q, -0.0032 + Math.abs(i - 2) * 0.0006, s * 0.0425], [q * 1.4, -0.0102, s * 0.0398]], 0.0008, 4, 5)); } } b.add('metal', eye, BRONZE, { grime: 0.3, wear: 0.3 });
    b.add('wood', K.tubeR([[0, 0.05, 0], [0, 0, 0], [0, -0.2, 0], [0, -0.36, 0]], (t) => 0.0155 + 0.0012 * Math.sin(t * 9), 14, 26), 0x46301f, { grime: 0.45 }); b.add('metal', [turn([[0.014, 0.036], [0.021, 0.037], [0.021, 0.046], [0.0165, 0.051], [0, 0.052]], 20), turn([[0.014, -0.05], [0.0205, -0.049], [0.0225, -0.036], [0.014, -0.035]], 20)].concat([-0.2, -0.226, -0.252].map((y) => turn([[0.014, y - 0.0045], [0.0185, y - 0.003], [0.0185, y + 0.003], [0.014, y + 0.0045]], 20)), [turn([[0, -0.402], [0.009, -0.4], [0.0185, -0.391], [0.021, -0.38], [0.0185, -0.369], [0.0165, -0.362], [0.0165, -0.354], [0, -0.353]], 22)]), BRONZE, { grime: 0.35, wear: 0.4 }); b.add('lea', coil(0.0168, 0.0022, -0.345, -0.262, 17, 5), 0x2a1b12, { grime: 0.5 });
  });
  // (nailed to a church door once: a cross of forged iron, its arms spreading, a ring over it, four square holes; nothing on it is straight)
  MODEL.r_sigil = VAL(2.4, 'metal', (b, K) => {
    const O = []; for (let k = 0; k < 4; k++) { const a = k * HX, R = (x, y) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; for (const p of [[0.0235, -0.0235], [0.1, -0.0205], [0.142, -0.027], [0.172, -0.043], [0.166, -0.016], [0.176, 0], [0.166, 0.016], [0.172, 0.043], [0.142, 0.027], [0.1, 0.0205]]) O.push(R(p[0] + 0.0022 * (hsh(k, p[0] * 100) - 0.5), p[1])); }
    const H = [0, 1, 2, 3].map((k) => { const a = k * HX, x = Math.cos(a) * 0.137, y = Math.sin(a) * 0.137; return [[x - 0.0055, y - 0.0055], [x - 0.0055, y + 0.0055], [x + 0.0055, y + 0.0055], [x + 0.0055, y - 0.0055]]; }), rough = (g) => { const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) + 0.0016 * nz2(P.getX(i) * 30, P.getY(i) * 30, 1) + 0.004 * Math.sin(P.getX(i) * 9)); g.computeVertexNormals(); return g; };
    b.add('metal', rough(K.ext(O, 0.012, 0.0032, H, 2)), 0x56514a, { rust: 0.26, wear: 0.6, n: 0.3 }); const ring = K.ext(K.arcRing(0.058, 0.074, 0, TAU - 0.0001, 48), 0.011, 0.0028, null, 2).translate(0, 0, 0.0065); b.add('metal', rough(ring), 0x676259, { rust: 0.16, wear: 0.5 });
    b.add('metal', [turn([[0, -0.002], [0.027, -0.002], [0.0285, 0.001], [0.025, 0.005], [0.0165, 0.0065], [0.0145, 0.0105], [0.007, 0.0135], [0, 0.014]], 28).rotateX(HX).translate(0, 0, 0.007)].concat([0, 1, 2, 3].map((k) => { const a = k * HX + 0.785; return K.ball(0.0052, [Math.cos(a) * 0.066, Math.sin(a) * 0.066, 0.0125], [1, 1, 0.6]); })), BRONZE, { grime: 0.4, wear: 0.2 }); const st = []; for (let k = 0; k < 4; k++) for (const u of [0.09, 0.112]) { const a = k * HX; st.push(xf(K.rbx(0.0022, 0.026, 0.0016, 0.0005, 0, 0, 0), [Math.cos(a) * u, Math.sin(a) * u, 0.0065 + 0.004 * Math.sin(Math.cos(a) * u * 9)], [0, 0, a])); } b.add('metal', st, 0x34302b, { n: 0 }); b.add('metal', [xf(turn([[0, 0.004], [0.0075, 0.003], [0.008, 0], [0.0035, -0.001], [0.0028, -0.03], [0, -0.034]], 4).rotateX(HX), [Math.cos(HX) * 0.137, 0.137, 0.0088], [0.25, 0.1, 0])], 0x453a30, { rust: 0.4 });
  }, { up: [1, 1, 1] });
  // (torn from a cell's wall: a bar, two hinged cuffs worn bright inside, the last links of the chain and the broken staple)
  MODEL.r_shackle = VAL(3.4, 'metal', (b, K) => {
    const ir = { rust: 0.3, wear: 0.5, n: 0.28 }; b.add('metal', [K.rbx(0.36, 0.034, 0.016, 0.004, 0, 0.062, 0)], 0x55504a, ir); b.add('metal', [-0.14, 0, 0.14].map((x) => turn([[0, 0.006], [0.005, 0.0052], [0.0082, 0.002], [0.009, 0]], 14).rotateX(HX).translate(x, 0.062, 0.0075)), 0x6e675e, { wear: 0.5 });
    for (const s of [-1, 1]) { const x = s * 0.13; b.add('metal', [K.ext(K.arcRing(0.037, 0.0435, HX + 0.05, HX + TAU - 0.05, 34), 0.03, 0.002).translate(x, -0.012, 0), K.rbx(0.03, 0.036, 0.018, 0.003, x, 0.036, 0), K.prism(0.0065, 0.036, [x - s * 0.043, -0.012, 0], [HX, 0, 0], 12), K.rbx(0.014, 0.018, 0.024, 0.003, x + s * 0.0475, -0.012, 0)], 0x59534c, Object.assign({}, ir, { fn: (px, py, pz, n, c) => { const dx = px - x, dy = py + 0.012; if (n[0] * dx + n[1] * dy < 0 && Math.hypot(dx, dy) < 0.039) { const k = sm(0.013, 0.004, Math.abs(pz)); c[0] += (0.2 - c[0]) * k; c[1] += (0.195 - c[1]) * k; c[2] += (0.185 - c[2]) * k; } } })); b.add('metal', K.prism(0.0034, 0.034, [x + s * 0.0475, -0.012, 0], [HX, 0, 0], 8), 0x77716a, { wear: 0.4 }); }
    b.add('metal', chainOf([[0, 0.079, 0.0], [0.006, 0.105, 0.002], [0.034, 0.128, 0], [0.07, 0.126, 0.001]], 0.0118, 0.0033, { long: 1.45, flat: true, sides: 7, seg: 16 }), 0x514b45, ir); b.add('metal', K.tubeR([[0.078, 0.114, 0], [0.09, 0.128, 0], [0.108, 0.13, 0.002], [0.126, 0.124, 0.001]], (t) => 0.0052 - 0.0026 * t, 7, 16), 0x4c463f, ir);
  }, { up: [1, 1, 1] });
  // (the lower jaw of something large: a long body of bone either side, the joints at its back, teeth like chisels before and tearing ones behind)
  MODEL.r_jaw = VAL(3, 'stone', (b, K, S) => {
    const f = (x0, y, z) => { const x = Math.abs(x0), Y = y * 0.62; let d = S.cone(x, Y, z, 0.012, 0.004, 0.225, 0.052, 0.002, 0.15, 0.0165, 0.0185); d = S.smin(d, S.cone(x, Y, z, 0.052, 0.002, 0.15, 0.086, 0.003, 0.0, 0.0185, 0.0205), 0.012); d = S.smin(d, S.cone(x, Y, z, 0.086, 0.003, 0.0, 0.108, 0.01, -0.11, 0.0205, 0.0165), 0.012); d = S.smin(d, S.cone(x, y, z, 0.108, 0.012, -0.112, 0.112, 0.082, -0.148, 0.018, 0.0135), 0.018); d = S.smin(d, S.ell(x, y, z, 0.112, 0.092, -0.152, 0.0225, 0.0115, 0.0135), 0.01); d = S.smin(d, S.cone(x, y, z, 0.106, 0.02, -0.075, 0.106, 0.075, -0.088, 0.0125, 0.0055), 0.018); d = S.cut(d, S.ell(x, y, z, 0.1, 0.018, -0.1, 0.0075, 0.013, 0.014), 0.005); return S.cut(d, S.ell(x, y, z, 0.079, -0.004, 0.1, 0.012, 0.0038, 0.0055), 0.003) + 0.0011 * nz2(x0 * 60, y * 60, z * 40); };
    b.add('bone', { sdf: [f, [-0.145, -0.055, -0.18], [0.145, 0.115, 0.255], 0.0078] }, 0xb8a681, { grime: 0.5, n: 0.28, sc: 2 }); const T = []; const tooth = (x, y, z, r, h, lean, ya) => { const P = []; for (let i = 0; i <= 5; i++) { const t = i / 5; P.push([0, -0.012 + (h + 0.012) * t, -lean * t * t]); } return xf(K.tubeR(P, (t) => r * (t < 0.25 ? 0.86 + 0.14 * t * 4 : Math.pow(1 - (t - 0.25) / 0.75, 0.62) + 0.02), 8, 12).scale(1, 1, 1.35), [x, y, z], [0, ya, 0]); };
    for (const s of [-1, 1]) { T.push(tooth(s * 0.012, 0.028, 0.232, 0.0072, 0.026, -0.006, 0), tooth(s * 0.032, 0.029, 0.206, 0.0112, 0.058, 0.02, s * 0.3)); for (let i = 0; i < 6; i++) { if (s > 0 && i === 3) continue; const t = i / 5, z = 0.165 - 0.205 * t, x = 0.048 + 0.047 * t; T.push(tooth(s * x, 0.03, z, 0.0085 + 0.0032 * Math.sin(t * 3), 0.026 + 0.011 * Math.sin(t * 3.1), 0.006, s * 0.25)); } } b.add('bone', T, 0xd0c3a0, { grime: 0.25, n: 0.15, fn: (x, y, z, n, c) => { mixTo(c, 0x4a341c, 0.6 * sm(0.042, 0.03, y)); } });
  }, { up: [1, 1, 1] });
  // (a small cross from over a grave, its foot broken from the plinth, the name chiselled off; a dead wreath wired to it)
  MODEL.r_grave = VAL(9, 'stone', (b, K) => {
    const O = [[-0.034, 0.21], [-0.026, 0.222], [0.026, 0.222], [0.034, 0.21], [0.031, 0.118], [0.031, 0.105], [0.128, 0.108], [0.142, 0.1], [0.142, 0.04], [0.128, 0.032], [0.031, 0.036], [0.031, 0.02], [0.036, -0.2], [0.05, -0.215], [0.056, -0.262], [0.03, -0.271], [0.006, -0.256], [-0.02, -0.274], [-0.056, -0.258], [-0.05, -0.215], [-0.036, -0.2], [-0.031, 0.02], [-0.031, 0.036], [-0.128, 0.032], [-0.142, 0.04], [-0.142, 0.086], [-0.126, 0.106], [-0.031, 0.105], [-0.031, 0.118]]; const g = K.ext(O, 0.052, 0.007, null, 1), wd = [];
    const chisel = (x, y, z, n, c) => { const moss = sm(0.2, 0.5, nz2(x * 22, y * 18, z * 22 + 3) + 0.2 * sm(0, -0.2, y)); mixTo(c, 0x30331d, moss * 0.55); }; b.add('stone', g, 0x5b5850, { n: 0.35, grime: 0.35, uv: 1.4, fn: chisel }); b.add('stone', [K.rbx(0.056, 0.012, 0.004, 0.001, 0, -0.06, 0.0262), K.rbx(0.05, 0.012, 0.004, 0.001, 0.001, -0.08, 0.0262), K.rbx(0.053, 0.012, 0.004, 0.001, -0.001, -0.1, 0.0262)], 0x47443e, { n: 0.4 }); for (let i = 0; i < 22; i++) wd.push(xf(K.rbx(0.012, 0.0014, 0.0012, 0.0003, 0, 0, 0), [(hsh(i, 1) - 0.5) * 0.042, -0.055 - hsh(i, 2) * 0.05, 0.0284], [0, 0, hsh(i, 3) * 1.4 - 0.4])); b.add('stone', wd, 0x7a766c, { n: 0.2 });
    const vine = []; for (let k = 0; k < 3; k++) { const p = []; for (let i = 0; i <= 44; i++) { const a = i / 44 * TAU; p.push([Math.cos(a) * (0.066 + 0.0045 * Math.sin(a * 7 + k * 2.1)), 0.07 + Math.sin(a) * (0.062 + 0.0045 * Math.sin(a * 7 + k * 2.1)), 0.033 + 0.0045 * Math.cos(a * 7 + k * 2.1)]); } vine.push(K.tubeR(p, 0.0026, 5, false)); } b.add('wood', vine, 0x3c2a1a, { n: 0.3, grime: 0.4 });
    const lf = []; for (let i = 0; i < 46; i++) { const a = i / 46 * TAU + hsh(i, 5) * 0.12, r = 0.066 + (hsh(i, 6) - 0.5) * 0.016, L = 0.024 + 0.011 * hsh(i, 7), q = K.sheet(0, L, (v) => 0.0068 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.96 + 0.03)), 0.8), (x, v) => 0.006 * v * v + Math.abs(x) * 0.7, 4, 2, 0.0007); lf.push(q.rotateY(hsh(i, 8) * 1.6 - 0.8).rotateX(0.25 + 0.5 * hsh(i, 9)).rotateZ(a - 0.5 + 1.1 * (hsh(i, 10) - 0.5)).translate(Math.cos(a) * r, 0.07 + Math.sin(a) * r * 0.94, 0.036)); } b.add('plain', lf, 0x4a3d20, { n: 0.5, grime: 0.35 }); const fw = []; for (let i = 0; i < 4; i++) { const a = -1.9 + i * 0.62; fw.push(K.lump(0.0115, 2, 0.4, i + 2, [Math.cos(a) * 0.068, 0.07 + Math.sin(a) * 0.063, 0.045], [1, 1, 0.75])); } b.add('plain', fw.map(facet), 0x46201c, { n: 0.5 });
    b.add('metal', [[-0.066, 0.07, 1], [0.067, 0.066, -1], [0.002, 0.132, 0]].map(([x, y, s]) => new THREE.TorusGeometry(0.036, 0.0011, 5, 22).scale(1, 0.98, 1).rotateY(HX).rotateZ(s ? 0 : HX).scale(1, 1, 0.98).translate(x, y, 0.003)), 0x5a4636, { rust: 0.4 });
  }, { up: [1, 1, 1] });
  // (a string of backbones on a hide thong, dyed, with a knot between each: worn about a neck)
  MODEL.r_spine = VAL(0.7, 'stone', function* (b, K, S) {
    const f = (x0, y, z) => { const x = Math.abs(x0); let d = S.smax(Math.hypot(x, (z - 0.004) * 1.15) - 0.0125, Math.abs(y) - 0.0085, 0.004); d += 0.0016 * sm(0.0075, 0, Math.abs(y)); d = S.smin(d, S.cone(x, y, z, 0.008, 0.001, -0.008, 0.0255, 0.0015, -0.0145, 0.0042, 0.0029), 0.004); d = S.smin(d, S.cone(x, y, z, 0.004, 0, -0.016, 0, -0.003, -0.034, 0.0045, 0.003), 0.005); d = S.smin(d, S.cone(x, y, z, 0.0085, 0.002, -0.0065, 0.004, 0.001, -0.017, 0.0042, 0.0042), 0.003); return S.cut(d, S.cone(x, y, z, 0, -0.02, -0.009, 0, 0.02, -0.009, 0.0045, 0.0045), 0.002); };
    const g = (yield* S.meshG(f, [-0.031, -0.0125, -0.04], [0.031, 0.0125, 0.019], 0.0029)).toNonIndexed(), c = new THREE.CatmullRomCurve3([[-0.115, 0.135, 0], [-0.1, 0.075, 0], [-0.072, 0.025, 0], [-0.015, 0.004, 0], [0.045, -0.006, 0], [0.085, -0.042, 0], [0.1, -0.095, 0], [0.12, -0.14, 0]].map((p) => V(...p))), n = 11, kn = [];
    for (let i = 0; i < n; i++) { const t = (i + 0.7) / (n + 0.4), p = c.getPointAt(t), d = c.getTangentAt(t), k = 0.78 + 0.34 * Math.sin((i + 1) / (n + 1) * Math.PI), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d); yield; b.add('bone', g.clone().scale(k, k, k).rotateY(0.9 * Math.sin(i * 2.1) + (i % 2 ? 0.4 : 0)).applyQuaternion(q).translate(p.x, p.y, p.z), i % 4 === 2 ? 0x9c8558 : 0xbfae8a, { grime: 0.45, n: 0.2, seed: i, uv: 2 }); if (i < n - 1) { const e = c.getPointAt((i + 1.2) / (n + 0.4)); kn.push(K.lump(0.0048, 1, 0.3, i, [e.x, e.y, 0.001])); } }
    b.add('lea', kn, 0x4a1c16, { n: 0.3 }); b.add('lea', [K.tubeR(Array.from({ length: 40 }, (_, i) => { const p = c.getPointAt(i / 39); return [p.x, p.y, -0.001]; }), 0.0021, 6, false), K.tubeR([[0.12, -0.14, 0], [0.128, -0.158, -0.003], [0.145, -0.165, -0.008]], (t) => 0.0021 - 0.001 * t, 5, 10), K.tubeR([[-0.115, 0.135, 0], [-0.124, 0.152, -0.004], [-0.116, 0.168, -0.009]], (t) => 0.0021 - 0.001 * t, 5, 10)], 0x4a1c16, { n: 0.3 });
  }, { up: [1, 1, 1] });
  // (great links that held a bridge, a number struck in each)
  MODEL.r_chain = VAL(5, 'metal', (b, K) => {
    const pts = [[-0.2, 0.13, 0], [-0.195, 0.05, 0], [-0.15, 0.012, 0], [-0.06, 0.006, 0], [-0.012, -0.03, 0], [0.0, -0.09, 0], [0.05, -0.115, 0], [0.19, -0.108, 0]]; b.add('metal', chainOf(pts, 0.0265, 0.0082, { long: 1.55, flat: true, sides: 9, seg: 26 }), 0x524d47, { rust: 0.34, wear: 0.4, n: 0.3, sc: 1.6 });
    const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), L = c.getLength(), st = (0.0265 - 0.0082) * 2 * 1.55 * 0.98, n = Math.round(L / st), tag = []; for (let i = 0; i < n; i++) { const p = c.getPointAt((i + 0.5) / n), d = c.getTangentAt((i + 0.5) / n), a = Math.atan2(d.y, d.x); for (let k = 0; k < 2 + (i % 2); k++) tag.push(xf(K.rbx(0.0012, 0.006, 0.0008, 0.0002, 0, 0, 0), [p.x + Math.cos(a) * (k - 0.8) * 0.0034 - Math.sin(a) * 0.0265, p.y + Math.sin(a) * (k - 0.8) * 0.0034 + Math.cos(a) * 0.0265, 0.0082 * 0.99 + (i % 2 ? 0.004 : -0.0005)], [0, 0, a + (k === 1 ? 0.5 : 0)])); } void tag;
  }, { up: [1, 1, 1] });
  // (a crown that is a ring of black iron, broad and flat, four horns out of it, the stones about it gone the colour of old blood)
  MODEL.r_crown = VAL(2.4, 'metal', (b, K) => {
    const D = 0.017, dam = { rust: 0.12, wear: 0.7, n: 0.25 }; b.add('metal', turn([[0.076, -D / 2], [0.122, -D / 2 + 0.002], [0.126, 0], [0.122, D / 2 - 0.003], [0.112, D / 2], [0.106, D / 2 - 0.0025], [0.09, D / 2 - 0.0025], [0.084, D / 2 + 0.001], [0.076, D / 2], [0.073, 0], [0.076, -D / 2]], 72).rotateX(HX), 0x3c3935, dam);
    b.add('metal', [[0.114, 0.0028, D / 2 - 0.0004], [0.081, 0.0024, D / 2 + 0.0004]].map(([r, q, z]) => new THREE.TorusGeometry(r, q, 7, 72).translate(0, 0, z)), 0x6d5630, { grime: 0.4, wear: 0.2 }); const h = []; for (let i = 0; i < 4; i++) { const a = i * HX + 0.785; h.push(xf(K.tubeR([[0.112, 0, 0], [0.142, 0.004, 0.001], [0.166, 0.013, 0.003], [0.182, 0.027, 0.005]], (t) => 0.0125 * Math.pow(1 - t, 0.75) + 0.0007, 8, 18).scale(1, 1, 0.75), [0, 0, 0], [0, 0, a])); const b2 = i * HX; h.push(xf(K.ext([[0.12, -0.0125], [0.143, 0], [0.12, 0.0125]], 0.009, 0.002), [0, 0, 0], [0, 0, b2])); } b.add('metal', h, 0x35322f, dam);
    const st = [], se = []; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + Math.PI / 8, x = Math.cos(a) * 0.098, y = Math.sin(a) * 0.098; if (i !== 5) st.push(K.ball(0.0078, [x, y, D / 2 - 0.0012], [1, 1, 0.55])); se.push(new THREE.TorusGeometry(0.0084, 0.0014, 6, 20).translate(x, y, D / 2 - 0.0016)); } b.add('gloss', st, 0x3a0c0f, { n: 0.35, grime: 0.2 }); b.add('metal', se, 0x6d5630, { grime: 0.4 }); const ru = []; for (let i = 0; i < 24; i++) { if (i % 3 === 1) continue; const a = i / 24 * TAU; ru.push(xf(K.rbx(0.0065, 0.0016, 0.0012, 0.0004, 0, 0, 0), [Math.cos(a) * 0.098, Math.sin(a) * 0.098, D / 2 - 0.002], [0, 0, a + (i % 2 ? 0.6 : -0.4)])); } b.add('metal', ru, 0x77706a, { n: 0 });
  }, { up: [1, 1, 1] });
  // (a frame that held a relic to an altar: bars of iron pinned at the corners through discs of bone, a plate of bronze where a name was, its glass gone but for splinters)
  MODEL.r_altar = VAL(4.2, 'metal', (b, K) => {
    const W = 0.142, H = 0.19, w = 0.034, ir = { rust: 0.24, wear: 0.5, n: 0.28 }, bar = (x, y, sx, sy) => K.rbx(sx, sy, 0.018, 0.0035, x, y, 0); b.add('metal', [bar(-W, 0, w, 2 * H + w), bar(W, 0, w, 2 * H + w), bar(0, H, 2 * W - w + 0.002, w), bar(0, -H, 2 * W - w + 0.002, w)], 0x534e47, ir); const lip = [], q = 0.0075; for (const s of [-1, 1]) lip.push(K.rbx(q, 2 * H - w, 0.008, 0.0018, s * (W - w / 2 - q / 2 + 0.002), 0, 0.0055), K.rbx(2 * W - w, q, 0.008, 0.0018, 0, s * (H - w / 2 - q / 2 + 0.002), 0.0055), K.rbx(0.005, 2 * H + w * 0.6, 0.006, 0.0015, s * (W + w * 0.33), 0, 0.0095), K.rbx(2 * W + w * 0.6, 0.005, 0.006, 0.0015, 0, s * (H + w * 0.33), 0.0095)); b.add('metal', lip, 0x6a635a, ir);
    for (const x of [-1, 1]) for (const y of [-1, 1]) { b.add('bone', turn([[0, 0.0055], [0.0135, 0.005], [0.0185, 0.003], [0.0195, 0], [0.0185, -0.002]], 22).rotateX(HX).translate(x * W, y * H, 0.0115), 0xb8a681, { grime: 0.45, n: 0.25 }); b.add('metal', turn([[0, 0.005], [0.0045, 0.0042], [0.0068, 0.001], [0.0068, 0]], 12).rotateX(HX).translate(x * W, y * H, 0.0165), 0x6b5530); }
    const rv = []; for (const x of [-1, 1]) for (const y of [-0.055, 0.055]) rv.push(turn([[0, 0.0045], [0.0042, 0.0038], [0.0062, 0]], 12).rotateX(HX).translate(x * W, y, 0.0088)); for (const x of [-0.052, 0.052]) rv.push(turn([[0, 0.0045], [0.0042, 0.0038], [0.0062, 0]], 12).rotateX(HX).translate(x, -H, 0.0088)); b.add('metal', rv, 0x7d756a, { wear: 0.5 }); b.add('metal', [K.rbx(0.082, 0.024, 0.0035, 0.001, 0, H, 0.0105), K.ball(0.0028, [-0.035, H, 0.0125]), K.ball(0.0028, [0.035, H, 0.0125])], BRONZE, { grime: 0.4, wear: 0.4 }); b.add('metal', [-0.018, -0.006, 0.006, 0.018].map((x, i) => K.rbx(0.0016, 0.0105, 0.0008, 0.0002, x, H, 0.0124, [0, 0, (i % 2 ? 0.4 : -0.2)])), 0x2e2413, { n: 0 });
    const sp = (P) => K.ext(P, 0.003, 0.0004); b.add('gloss', [sp([[-W + 0.018, -H + 0.018], [-W + 0.05, -H + 0.018], [-W + 0.018, -H + 0.075]]), sp([[W - 0.018, H - 0.018], [W - 0.018, H - 0.062], [W - 0.032, H - 0.03], [W - 0.066, H - 0.018]])].map(facet), 0x39413c, { n: 0.2 }); b.add('wool', K.sheet(-0.018, 0.02, (v) => 0.012 - 0.004 * v, (x) => 0.002 * Math.sin(x * 400), 6, 6, 0.0016, (u) => 0.008 * Math.sin(u * 9)).rotateZ(0.2).translate(W - 0.024, -H + 0.04, 0.003), 0x3c1214, { n: 0.35, grime: 0.4 });
  }, { up: [1, 1, 1] });

  // a drop of healing (combat.js 'orb'): a thumb-sized phial, square-shouldered, corked and tied, dark red inside
  MODEL.drop = (b) => {
    const K = KT(), o = { grime: 0.05, n: 0.1 };
    b.add('gloss', turn([[0, -0.0355], [0.0135, -0.0355], [0.0155, -0.033], [0.0155, 0.006], [0, 0.0075]], 18), 0x6a0f0a, o);
    b.add('glass', turn([[0, -0.039], [0.0165, -0.039], [0.0185, -0.036], [0.0185, 0.012], [0.0165, 0.018], [0.0085, 0.0225], [0.0078, 0.031], [0.0105, 0.0325], [0.0105, 0.0355], [0.0072, 0.036]], 20));
    b.add('wood', turn([[0, 0.0245], [0.0068, 0.0245], [0.0078, 0.041], [0.007, 0.0425], [0, 0.0425]], 12), 0x8e6c48, { grime: 0.3 });
    const r = []; for (let i = 0; i < 3; i++) r.push(new THREE.TorusGeometry(0.0089 + (i % 2) * 0.0004, 0.0009, 5, 18).rotateX(HX + 0.08 * (i - 1)).translate(0, 0.0245 + i * 0.0017, 0)); r.push(K.tubeR([[0.0088, 0.026, 0], [0.014, 0.018, 0.004], [0.0195, 0.004, 0.003], [0.0202, -0.012, 0.0055]], 0.0009, 5, 14)); b.add('weave', r, CORD, { grime: 0.3 });
    return { mass: 0.1, mat: 'glass' };
  };

  // ================================================================================================================
  // ---- armour: the very pieces worn on a figure (armorlook.js built), off it: cloth and mail fallen in on themselves, a cuirass on its
  // back, a helm on its side, gloves and boots by the pair. A broken one is broken: torn or holed, a piece out of it lying by ----
  const AJ = { dressCls: 'soldier' };   // (whose stuffing shows at the edges: matOf asks)
  const AOFF = { H: [0, 1.65, 0], C: [0, 1.07, 0], B: [0, 0.95, 0], S: [0.25, 1.55, 0], E: [0.25, 1.25, 0], N: [0.25, 0.95, 0], T: [0.1, 0.89, 0], K: [0.1, 0.46, 0] };
  // what the hand and the foot of the one who wears it are clad in, in each material: [which material, its colour]
  const GLOVE = { cloth: ['cloth', 0x6e6250], leather: ['lea', 0x56402c], scale: ['lea', 0x30231a], chain: ['mail', 0x8c9096], plate: ['lea', 0x30231a] };
  const SHOE = { cloth: ['cloth', 0x3a3028], leather: ['lea', 0x56402c], scale: ['lea', 0x30231a], chain: ['mail', 0x8c9096], plate: ['lea', 0x30231a] };
  const AUV = { cloth: 4, lea: 5, mail: 9, trim: 5 };
  // a shape moved by f(v) (in place), its normals turned with it (from how f bends the space about each corner)
  function warp(g, f) {
    const P = g.attributes.position, N = g.attributes.normal, n = P.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), o = V(), a = V(), b = V(), c = V(), bc = V(), ca = V(), ab = V(), e = 1.5e-3; let det = 0;
    for (let i = 0; i < n; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i); f(o.set(x, y, z)); f(a.set(x + e, y, z)); f(b.set(x, y + e, z)); f(c.set(x, y, z + e)); a.sub(o); b.sub(o); c.sub(o);
      bc.crossVectors(b, c); ca.crossVectors(c, a); ab.crossVectors(a, b); const d = a.dot(bc), s = d < 0 ? -1 : 1, nx = N.getX(i), ny = N.getY(i), nz1 = N.getZ(i); det += s;
      bc.multiplyScalar(nx).addScaledVector(ca, ny).addScaledVector(ab, nz1).multiplyScalar(s).normalize(); pos[i * 3] = o.x; pos[i * 3 + 1] = o.y; pos[i * 3 + 2] = o.z; nor[i * 3] = bc.x; nor[i * 3 + 1] = bc.y; nor[i * 3 + 2] = bc.z;
    }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(pos, 3)); q.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); for (const k of ['uv', 'color']) if (g.attributes[k]) q.setAttribute(k, g.attributes[k]);
    const I = g.index ? g.index.array.slice() : Uint32Array.from({ length: n }, (_, i) => i); if (det < 0) for (let i = 0; i + 2 < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } q.setIndex(new THREE.BufferAttribute(I, 1)); return q;
  }
  // fewer corners: those that share a cell of this size become one
  function thin(g, cell) {
    const P = g.attributes.position, n = P.count, map = new Map(), re = new Uint32Array(n), S1 = []; for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = (Math.round(x / cell) + 512) * 1048576 + (Math.round(y / cell) + 512) * 1024 + Math.round(z / cell) + 512; let u = map.get(k); if (u === undefined) { u = S1.length; S1.push([0, 0, 0, 0]); map.set(k, u); } const s = S1[u]; s[0] += x; s[1] += y; s[2] += z; s[3]++; re[i] = u; }
    const I = g.index, m = I ? I.count : n, idx = [], seen = new Set(); for (let i = 0; i + 2 < m; i += 3) { const a = re[I ? I.getX(i) : i], b = re[I ? I.getX(i + 1) : i + 1], c = re[I ? I.getX(i + 2) : i + 2]; if (a === b || b === c || a === c) continue; const lo = Math.min(a, b, c), hi = Math.max(a, b, c), k = lo + ',' + (a + b + c - lo - hi) + ',' + hi; if (seen.has(k)) continue; seen.add(k); idx.push(a, b, c); }
    const q = new THREE.BufferGeometry(), pos = new Float32Array(S1.length * 3); S1.forEach((s, i) => { for (let k = 0; k < 3; k++) pos[i * 3 + k] = s[k] / s[3]; }); q.setAttribute('position', new THREE.BufferAttribute(pos, 3)); q.setIndex(idx); q.computeVertexNormals(); return q;
  }
  // a piece of my own among the armour's: mapped and coloured as they are
  function* own(g0, role, hex, o) { let g = g0.index ? g0.toNonIndexed() : g0; if (!g.attributes.normal) g.computeVertexNormals(); for (const k in g.attributes) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); mapTri(g, AUV[role] || 5); g = G.GFX.Geo.weld(g); yield* paint(g, hex, o || { grime: 0.3, n: 0.2 }); return g; }
  // an empty glove (the hands' own mesh, hand.js: the back of the hand up along z, the fingers down y, the thumb inwards)
  let GLV = null, BOOT = {};
  function* gloveOf() {
    if (GLV) return GLV; const M = G.GFX.Hand.mesh(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(M.pos, 3)); const idx = [...M.ix.hand.array, ...M.ix.strap.array]; g.setIndex(idx); yield; const t = thin(g, 0.0046); yield;
    return (GLV = warp(t, (v) => { const x = v.x, y = v.y, z = v.z, tip = sm(-0.075, -0.19, z), k = 0.86, cu = 0.055 * tip * tip * (1 + 0.6 * Math.sin(x * 70 + 0.6)); v.set((x * (1 - 0.14 * tip) + 0.012 * tip * Math.sin(z * 60)) * k, z * k * (1 - 0.08 * tip), (y * 0.6 - cu + 0.004 * nz(x * 45, 1, z * 45)) * k); }));
  }
  const footD = (x, y, z) => { const S = S3(), w = x + 0.006 * sm(0, 0.15, z); let d = S.ell(w, y, z, 0.002, -0.424, 0.082, 0.05, 0.04, 0.087); d = S.smin(d, S.box(w, y, z, 0, -0.42, -0.012, 0.043, 0.034, 0.05, 0.022), 0.02); return S.smin(d, S.ell(w, y, z, 0, -0.392, 0.03, 0.043, 0.045, 0.066), 0.02); };
  // (the boot's outside: the foot and the shaft, creased)
  const TOPY = (soft) => (soft ? -0.262 : -0.205);
  const shaftD = (x, y, z, k, top) => { const t = (0.15 + top + 0.46) / (top + 0.46); return S3().cone(x * 1.04, y, z, 0, -0.41, -0.006, 0, -0.41 + (top + 0.46) * t, -0.006 + 0.004 * t, 0.05 - k, 0.05 + 0.0125 * t - k); };
  const shoeD = (x, y, z, top) => S3().smin(footD(x, y, z), shaftD(x, y, z, 0, top), 0.03) - 0.0022 * nz(x * 24, y * 52 + z * 20, z * 18) * sm(-0.44, -0.39, y);
  // (what is worn over it lies on the boot there is here, not on the figure's own foot: nothing sinks in, nothing stands off)
  const shod = (v, top) => { const d = shoeD(v.x, v.y, v.z, top), D = 0.0045, w = d < D ? D + (d - D) * 0.12 : D + (d - D) * (1 - 0.72 * sm(-0.31, -0.36, v.y)), m = d - w; if (Math.abs(m) < 1e-5) return; const e = 1e-3, x = shoeD(v.x + e, v.y, v.z, top) - d, y = shoeD(v.x, v.y + e, v.z, top) - d, z = shoeD(v.x, v.y, v.z + e, top) - d, l = Math.hypot(x, y, z) || 1; v.x -= x / l * m; v.y -= y / l * m; v.z -= z / l * m; };
  // a boot, open at its top, its sole beside it. soft: a low shoe of cloth
  function* bootOf(soft) {
    const kk = soft ? 's' : 'b'; if (BOOT[kk]) return BOOT[kk]; const S = S3(), top = TOPY(soft);
    const body = (x, y, z) => { let d = shoeD(x, y, z, top); d = S.smax(d, -(y + 0.449), 0.004); d = S.smax(d, y - top - 0.006 * Math.sin(z * 30), 0.003); return Math.max(d, -Math.min(shaftD(x, y, z, 0.0128, top), Math.max(footD(x, y, z) + 0.015, z - 0.075))); };
    const sole = (x, y, z) => { const heel = sm(-0.012, -0.02, z) * 0.008, f = footD(x, -0.424, z) + 0.0015; return S.smax(f, Math.abs(y + 0.4535 + heel / 2) - 0.0052 - heel / 2, 0.003); };
    const g = yield* S.meshG(body, [-0.075, -0.462, -0.085], [0.075, -0.19, 0.18], 0.0085), s = yield* S.meshG(sole, [-0.07, -0.47, -0.085], [0.07, -0.436, 0.185], 0.0062); return (BOOT[kk] = { body: g, sole: s });
  }
  // (the stuffing at its edges: plain linen, soiled)
  const dim = (g, k) => { const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(g.index); const c = g.attributes.color, a = new Float32Array(c.array.length); for (let i = 0; i < a.length; i++) a[i] = c.array[i] * k * [1, 0.92, 0.78][i % 3]; q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; };
  // (without the sole the figure's own foot stands on: the boot here has its own)
  const soleOff = (g, y) => { const P = g.attributes.position, I = g.index, k = []; for (let i = 0; i + 2 < I.count; i += 3) if (Math.max(P.getY(I.getX(i)), P.getY(I.getX(i + 1)), P.getY(I.getX(i + 2))) > y) k.push(I.getX(i), I.getX(i + 1), I.getX(i + 2)); const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(k); return q; };
  // (fallen in on itself: what is near its middle most, the front and the back moved as they are, so that a strap stays on what it goes round)
  const zq = (k, z1) => (v) => { const a = Math.abs(v.z), q = a < z1 ? a * k : z1 * k + a - z1; v.z = v.z < 0 ? -q * 0.86 : q; };
  // (cut finer: every edge longer than d in two, over again, the two sides of an edge alike so that nothing opens)
  const finer = (g, d, times) => {
    const N = ['position', 'normal', 'uv', 'color'].filter((k) => g.attributes[k]), A = N.map((k) => Array.from(g.attributes[k].array)), Z = N.map((k) => g.attributes[k].itemSize), P = A[0]; let I = Array.from(g.index.array);
    for (let t = 0; t < times; t++) {
      const mid = new Map(), out = [], cut = (a, b) => { const k = a < b ? a * 1048576 + b : b * 1048576 + a; let m = mid.get(k); if (m !== undefined) return m; m = -1; if (Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) > d) { m = P.length / 3; for (let q = 0; q < A.length; q++) for (let j = 0; j < Z[q]; j++) A[q].push((A[q][a * Z[q] + j] + A[q][b * Z[q] + j]) / 2); } mid.set(k, m); return m; };
      for (let i = 0; i + 2 < I.length; i += 3) { let [a, b, c] = [I[i], I[i + 1], I[i + 2]], x = cut(a, b), y = cut(b, c), z = cut(c, a); const n = (x >= 0) + (y >= 0) + (z >= 0); if (!n) { out.push(a, b, c); continue; } if (n === 3) { out.push(a, x, z, x, b, y, z, y, c, x, y, z); continue; } while (n === 1 ? x < 0 : z >= 0) { [a, b, c] = [b, c, a]; [x, y, z] = [y, z, x]; } if (n === 1) out.push(a, x, c, x, b, c); else out.push(x, b, y, a, x, y, a, y, c); }
      I = out;
    }
    const q = new THREE.BufferGeometry(); N.forEach((k, i) => q.setAttribute(k, new THREE.BufferAttribute(new Float32Array(A[i]), Z[i]))); q.setIndex(I); return q;
  };
  // (the outer of its two skins)
  const outer = (g) => { const P = g.attributes.position, N = g.attributes.normal, I = g.index, k = []; for (let i = 0; i + 2 < I.count; i += 3) { let d = 0; for (let j = 0; j < 3; j++) { const q = I.getX(i + j), h = Math.hypot(P.getX(q), P.getZ(q)) || 1; d += (N.getX(q) * P.getX(q) + N.getZ(q) * P.getZ(q)) / h + 0.8 * N.getY(q); } if (d > 0) k.push(I.getX(i), I.getX(i + 1), I.getX(i + 2)); } const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(k); return q; };
  // (and the inside of it, a little within, dark: what is seen through the opening of a helm)
  const lining = (g0, d, k) => { const g = outer(g0), P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, n = P.count, p = new Float32Array(n * 3), m = new Float32Array(n * 3), c = new Float32Array(n * 3), I = Array.from(g.index.array); for (let i = 0; i < n; i++) { const x = N.getX(i), y = N.getY(i), z = N.getZ(i); p[i * 3] = P.getX(i) - x * d; p[i * 3 + 1] = P.getY(i) - y * d; p[i * 3 + 2] = P.getZ(i) - z * d; m[i * 3] = -x; m[i * 3 + 1] = -y; m[i * 3 + 2] = -z; c[i * 3] = C ? C.getX(i) * k : k; c[i * 3 + 1] = C ? C.getY(i) * k : k; c[i * 3 + 2] = C ? C.getZ(i) * k : k; } for (let i = 0; i + 2 < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } const q = new THREE.BufferGeometry(); for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.BufferAttribute(m, 3)); q.setAttribute('color', new THREE.BufferAttribute(c, 3)); q.setIndex(I); return q; };
  // (folded flat, where there is no telling how each corner looks from how space was bent about it: the way its faces look, put together)
  const folded = (g0, f) => {
    const g = new THREE.BufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, k === 'position' || k === 'normal' ? g0.attributes[k].clone() : g0.attributes[k]); g.setIndex(g0.index); const P = g.attributes.position, N = g.attributes.normal, I = g.index, by = new Map(), at = [], P0 = g0.attributes.position, v = V(), a = V(), b = V(), c = V();
    for (let i = 0; i < P.count; i++) { const k = Math.round(P0.getX(i) * 4e3) + ',' + Math.round(P0.getY(i) * 4e3) + ',' + Math.round(P0.getZ(i) * 4e3); let q = by.get(k); if (!q) by.set(k, (q = V())); at.push(q); f(v.fromBufferAttribute(P, i)); P.setXYZ(i, v.x, v.y, v.z); }
    for (let i = 0; i + 2 < I.count; i += 3) { a.fromBufferAttribute(P, I.getX(i)); b.fromBufferAttribute(P, I.getX(i + 1)).sub(a); c.fromBufferAttribute(P, I.getX(i + 2)).sub(a); b.cross(c); for (let j = 0; j < 3; j++) at[I.getX(i + j)].add(b); }
    for (let i = 0; i < P.count; i++) { v.copy(at[i]).normalize(); N.setXYZ(i, v.x, v.y, v.z); } return g;
  };
  const swing = (v, cx, cy, a) => { const x = v.x - cx, y = v.y - cy, c = Math.cos(a), s = Math.sin(a); v.x = cx + x * c - y * s; v.y = cy + x * s + y * c; };
  // where each bone's pieces go: [{ g, role, f }] about one another, z the way that will look up
  // (up: not laid out at all, but as it is worn by one who stands, his feet on the ground at 0 - for a dummy, GL.wear)
  const PAIRED = { S: 1, E: 1, N: 1, T: 1, K: 1 };
  // (a hood's or a helm's mantle falls over the dummy's shoulders, narrower than a fighter's)
  const drape = (v) => { const t = sm(1.69, 1.6, v.y), x = Math.abs(v.x), q = Math.hypot(v.x, v.z), k = q > 0.11 ? 1 + ((0.11 + (q - 0.11) * 0.44) / q - 1) * t : 1; v.x *= k; v.z *= k; v.y -= t * (0.07 * sm(0.06, 0.14, q) + 0.8 * Math.max(0, x - 0.14)); };
  function* laid(slot, mat, broken, up) {
    const L = [], A = G.ArmorLook.built(slot, mat, broken).list, soft = mat === 'cloth' || mat === 'chain', put1 = (q, side, f) => { const o = AOFF[q.bone]; L.push({ bone: q.bone, side, solid: q.solid, flat: q.flat, g: q.role === 'pad' ? dim(q.g, 0.42) : q.g, role: q.role === 'pad' ? 'lin' : q.role, f: (v) => { v.x += o[0]; v.y += o[1]; v.z += o[2]; if (side < 0) v.x = -v.x; f(v, side); } }); };
    if (up && slot !== 'hands' && slot !== 'feet') { for (const q of A) for (const s of PAIRED[q.bone] ? [1, -1] : [1]) put1(q, s, slot === 'head' ? drape : () => {}); } else if (slot === 'chest') {
      const k = { cloth: 0.26, leather: 0.52, scale: 0.4, chain: 0.24, plate: 0.86 }[mat], sq = zq(k, 0.09), am = soft ? 0.012 : mat === 'leather' ? 0.004 : 0;
      const last = (v) => { sq(v); if (k < 0.8) { v.x *= 1 + (1 - k) * 0.14; v.z += am * (nz(v.x * 13, v.y * 10, 1) + 0.7 * nz(v.x * 5, v.y * 21, 4)); } v.y += 0.05 * v.x * (mat === 'plate' ? 0 : 1); };
      for (const q of A) { if (q.bone === 'S') for (const s of [-1, 1]) put1(q, s, (v) => { swing(v, s * 0.24, 1.53, s * (s > 0 ? 0.62 : 0.34) * (mat === 'plate' ? 0.35 : 1)); if (soft) v.z -= 0.02 * sm(0.3, 0.45, Math.abs(v.x)); last(v); }); else if (q.bone === 'T') for (const s of [-1, 1]) put1(q, s, last); else put1(q, 1, last); }
    } else if (slot === 'legs') {
      const k = { cloth: 0.3, leather: 0.76, scale: 0.52, chain: 0.28, plate: 0.9 }[mat], sq = zq(k, 0.055), am = soft ? 0.011 : 0;
      const pose = (v, s, kn) => { if (kn) swing(v, s * 0.1, 0.47, s > 0 ? -0.62 : 0.2); swing(v, s * 0.1, 0.89, s * (s > 0 ? 0.24 : 0.1)); sq(v); v.z += am * (nz(v.x * 15, v.y * 11, 2) + 0.7 * nz(v.x * 6, v.y * 23, 5)); };
      for (const q of A) { if (q.bone === 'B') put1(q, 1, (v) => { if (!soft && v.y > 0.94) { v.y -= 0.075; v.z *= 0.55; v.y += 0.05 * v.x; } sq(v); v.z += am * nz(v.x * 15, v.y * 11, 2); }); else for (const s of [-1, 1]) put1(q, s, (v, s1) => pose(v, s1, q.bone === 'K')); }
    } else if (slot === 'head') {
      const cape = (v) => { const a = Math.atan2(v.z, v.x), r = Math.hypot(v.x, v.z), t = sm(1.66, 1.47, v.y), q = r * (1 - 0.36 * t) * (1 + 0.09 * t * Math.sin(a * 6 + 1)); v.x = Math.cos(a) * q; v.z = Math.sin(a) * q * (1 + 0.25 * t); v.y += 0.012 * t * Math.sin(a * 6 + 2.4); };
      const heap = (v) => { cape(v); const t = clamp((v.y - 1.52) / 0.42, 0, 1); v.y = 1.5 + (v.y - 1.5) * (0.62 - 0.12 * t); v.z = v.z * (1 + 0.1 * t) - 0.075 * t * t; v.x += 0.045 * t * t + 0.012 * Math.sin(v.y * 40 + v.z * 14) * t; v.y += 0.012 * nz(v.x * 17, 1, v.z * 17) * t; };
      const stiff = (v) => { const t = sm(1.63, 1.5, v.y); if (t > 0) { const a = Math.atan2(v.z, v.x), q = Math.hypot(v.x, v.z) * (1 - 0.52 * t) * (1 + 0.1 * t * Math.sin(a * 5)); v.x = Math.cos(a) * q; v.z = Math.sin(a) * q; v.y = v.y < 1.6 ? 1.6 + (v.y - 1.6) * 0.45 : v.y; } };
      // (a helm lies on its back, the mail that hung from it run out flat from under it)
      const spill = (v) => {
        const c0 = 1 - 0.13 * sm(1.545, 1.6, v.y) * spill.C, a = Math.atan2(v.z, v.x), q = Math.hypot(v.x, v.z) * c0, s = Math.max(0, 1.6 - v.y) + spill.C * Math.max(0, Math.hypot(v.x * 0.72, v.z) * c0 - 0.1), t = sm(0, 0.12, s), f = v.z / Math.hypot(v.z, 0.045), w = sm(0.05, 0.2, s);
        const x = Math.cos(a) * (Math.min(q, 0.115) + 0.42 * s), y = 1.59 - 0.8 * s + 0.014 * w * nz(x * 9, 3, 1), z = -0.137 + 0.024 * (f + 1) * (1 - 0.35 * w) + 0.012 * w * (nz(x * 17, y * 12, 2) + 0.6) + f * (spill.E + 0.07 * (q + v.y - 1.62));   /* (its outer side stays outside) */ v.x = v.x * c0 + (x - v.x * c0) * t; v.y += (y - v.y) * t; v.z = v.z * c0 + (z - v.z * c0) * t;
      };
      if (mat === 'plate') for (const q of A) if (q.bone === 'H' && (q.role === 'steel' || q.role === 'mail')) put1({ bone: 'H', role: q.role, solid: 1, g: lining(q.g, 0.006, 0.3) }, 1, (v) => { spill.C = spill.E = 0; spill(v); });
      for (const q of A) put1(mat === 'plate' && q.bone === 'C' ? { bone: 'C', role: q.role, flat: 1, g: finer(outer(q.g), 0.014, 3) } : q, 1, soft ? heap : mat === 'plate' ? (v) => { spill.C = q.bone === 'C' ? 1 : 0; spill.E = q.role === 'lea' ? 0.004 : 0; spill(v); } : stiff);
    } else if (slot === 'hands') {
      const g0 = yield* gloveOf(), W = GLOVE[mat], g = yield* own(g0, W[0], W[1], { grime: 0.35, n: 0.2 }), k = mat === 'plate' ? 0.95 : mat === 'leather' || mat === 'scale' ? 0.62 : 0.46;
      const pair = up ? (s) => (v) => { v.x += s * 0.05; } : (s) => (v) => { v.x -= s * 0.25; v.y -= 0.95; v.z *= k; if (s < 0) { v.z = -v.z; v.x = -v.x; } swing(v, 0, 0.05, s > 0 ? 0.2 : -0.34); v.x += s > 0 ? 0.075 : -0.085; v.y += s > 0 ? 0 : 0.045; };
      for (const s of [-1, 1]) { for (const q of A) put1(q, s, pair(s)); put1({ g, role: W[0], bone: 'N', solid: 1 }, s, pair(s)); }
    } else {
      const B = yield* bootOf(mat === 'cloth'), W = SHOE[mat], K = KT(), g = yield* own(B.body, W[0], W[1], { grime: 0.45, n: 0.22, fn: (x, y, z, n, c) => { const m = sm(-0.385, -0.44, y) * (0.55 + 0.35 * nz2(x * 17, y * 24, z * 17)); mixTo(c, 0x2b2118, m); if (y > -0.438 && shoeD(x, y, z, TOPY(mat === 'cloth')) < -0.005) { c[0] *= 0.35; c[1] *= 0.35; c[2] *= 0.35; } } }), so = yield* own(B.sole, 'lea', 0x1c1611, { grime: 0.4, n: 0.3 }), ex = [[so, 'lea']];
      if (mat === 'leather') { const lc = []; for (let i = 0; i < 5; i++) { const t = i / 4, y = -0.375 + 0.115 * t, z = 0.066 - 0.018 * t; for (const s of [-1, 1]) lc.push(K.tubeR([[-s * 0.019, y, z - 0.008], [0, y + 0.012, z + 0.0025], [s * 0.019, y + 0.024, z - 0.011]], 0.0018, 5, 8)); } ex.push([yield* own(G.GFX.Geo.merge(lc), 'lea', 0x1a130d), 'lea']); }
      const pair = up ? () => (v) => { v.y += 0.106; } : (s) => (v) => { v.x -= s * 0.1; v.y -= 0.46; v.y += 0.33; const x = v.x; v.x = v.z; v.z = s > 0 ? x : -x; if (s < 0) { v.x = -v.x; } swing(v, 0, 0, s > 0 ? 0.12 : -0.42); v.x += s > 0 ? -0.045 : 0.06; v.y += s > 0 ? -0.075 : 0.085; if (s < 0) v.z += 0.004; };
      for (const s of [-1, 1]) { for (const q of A) put1(mat === 'chain' && q.role === 'lea' ? { bone: 'K', role: 'lea', g: soleOff(q.g, -0.44) } : q, s, (v) => { v.x = s * v.x - 0.1; v.y -= 0.46; shod(v, TOPY(mat === 'cloth')); v.x = s * (v.x + 0.1); v.y += 0.46; pair(s)(v); }); put1({ g, role: W[0], bone: 'K' }, s, pair(s)); for (const [h, r] of ex) put1({ g: h, role: r, bone: 'K' }, s, pair(s)); }
    }
    return L;
  }
  // where a broken piece has been struck (in the space it is laid out in), how wide, and whether what came out of it is metal
  const BITE = { head: [[0.06, 1.87, 0.085, 0.045]], hood: [[0.05, 1.7, 0.0, 0.075], [-0.2, 1.53, 0.05, 0.05]], chest: [[0.1, 1.42, 0.09, 0.085], [-0.13, 1.08, 0.08, 0.045]], legs: [[-0.09, 0.62, 0.05, 0.075], [0.13, 0.75, 0.05, 0.05]], hands: [[0.09, 0.03, 0.03, 0.045]], feet: [[0.03, -0.09, 0.03, 0.05]] };
  const HARD = { steel: 1, scale: 1, fit: 1 };
  // the inside of its far wall, seen through its openings and its holes: what looks down, turned over, a little within, dark
  const BODY = { cloth: ['cloth'], leather: ['lea', 'cloth'], scale: ['scale', 'steel', 'lea'], chain: ['mail'], plate: ['steel', 'mail', 'lin'] }, WITHIN = { cloth: 0x2a251e, leather: 0x2c2118, scale: 0x231c15, chain: 0x3a3b3c, plate: 0x26231f };
  function* inside(parts, L, mat, up) {
    const l = [], a = V(), b = V(), c = V(), low = new Map(), C = 0.014, X = up === 'y' ? 'z' : 'y', key = (x, y) => Math.round(x / C) * 4096 + Math.round(y / C);
    for (const p of L) if (BODY[mat].includes(p.role) && !p.solid) { const P = p.g.attributes.position; for (let i = 0; i < P.count; i++) { a.fromBufferAttribute(P, i); const k = key(a.x, a[X]), q = low.get(k); if (q === undefined || a[up] < q) low.set(k, a[up]); } } yield;
    for (const p of L) if (BODY[mat].includes(p.role) && !p.solid) {
      const P = p.g.attributes.position, I = p.g.index, k = []; for (let i = 0; i + 2 < I.count; i += 3) {
        a.fromBufferAttribute(P, I.getX(i)); b.fromBufferAttribute(P, I.getX(i + 1)).sub(a); c.fromBufferAttribute(P, I.getX(i + 2)).sub(a); b.cross(c); if (!(b[up] < -0.1 * b.length())) continue;
        const u = Math.round(a.x / C), v = Math.round(a[X] / C); let y = 9; for (let q = -1; q < 2; q++) for (let w = -1; w < 2; w++) y = Math.min(y, low.get((u + q) * 4096 + v + w) ?? 9); if (a[up] < y + 0.012) k.push(I.getX(i), I.getX(i + 1), I.getX(i + 2));   // (the wall it lies on, not the inner side of the one above)
      }
      if (k.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', P); g.setIndex(k); l.push({ g }); } yield;
    }
    if (!l.length) return; const t = thin(fuse(l), 0.011), P = t.attributes.position, N = t.attributes.normal, I = t.index.array; yield;
    for (let i = 0; i < P.count; i++) { P.setXYZ(i, P.getX(i) - N.getX(i) * 0.0035, P.getY(i) - N.getY(i) * 0.0035, P.getZ(i) - N.getZ(i) * 0.0035); N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); } for (let i = 0; i + 2 < I.length; i += 3) { const q = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = q; }
    const role = BODY[mat].find((r) => parts.some((p) => p.role === r)), q = parts.find((p) => p.role === role); q.g = fuse([{ g: q.g }, { g: yield* own(t, role, WITHIN[mat], { grime: 0.3, n: 0.25 }) }]);
  }
  function* armorShape(slot, mat, broken) {
    const L = yield* laid(slot, mat, broken), W = [], pits = [], by = new Map(), chips = [], hard = mat === 'plate' || mat === 'scale', BS = BITE[slot === 'head' && (mat === 'cloth' || mat === 'chain') ? 'hood' : slot], B = BS[0]; yield;
    const dent = (v) => { for (const [x, y, r, d] of [[B[0] - 0.13, B[1] - 0.12, 0.085, 0.026], [B[0] - 0.02, B[1] - 0.2, 0.06, 0.018]]) { const q = 1 - Math.hypot(v.x - x, v.y - y) / r; if (q > 0 && v.z > 0) v.z -= d * q * q * (3 - 2 * q); } };
    for (const p of L) {
      let g = (p.flat ? folded : warp)(p.g, broken && hard ? (v) => { p.f(v); dent(v); } : p.f); yield;
      if (broken) {
        const P = g.attributes.position, I = g.index.array, keep = [], out = [], pit = [], c = V(), a = V();
        for (let i = 0; i + 2 < I.length; i += 3) {
          c.fromBufferAttribute(P, I[i]).add(a.fromBufferAttribute(P, I[i + 1])).add(a.fromBufferAttribute(P, I[i + 2])).multiplyScalar(1 / 3); const j = 0.35 * nz2(c.x * 46, c.y * 46, c.z * 30); let q = 9, cr = false, first = false;
          BS.forEach(([bx, by1, bz, br], bi) => { const x = c.x - bx, y = c.y - by1, z = c.z - bz, w = hard ? Math.hypot(x, y * 0.8, z * 0.7) / br + j : Math.hypot((x + 0.35 * y) / (br * 0.42), y / (br * 1.7), z / (br * 1.4)) + j; q = Math.min(q, w); if (!bi) first = w < 0.72; if (hard && !bi) cr = Math.abs(x * 0.8 + y * 0.6 + 0.012 * nz(c.x * 60, c.y * 60, 3)) < 0.0055 && Math.hypot(x, y, z) < br * 2.6; });
          if (q < 1 && c.z > (slot === 'feet' || BS === BITE.hood ? -1 : -0.02)) { if (hard && HARD[p.role] && first) out.push(I[i], I[i + 1], I[i + 2]); if (slot === 'head' && BODY[mat].includes(p.role)) pit.push(I[i], I[i + 1], I[i + 2]); } else if (!(cr && HARD[p.role] && c.z > 0)) keep.push(I[i], I[i + 1], I[i + 2]);
        }
        if (out.length) { const h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(out); chips.push({ g: h, role: p.role }); } if (pit.length) { const h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(pit); pits.push({ g: G.GFX.Geo.weld(h.toNonIndexed()) }); } g.setIndex(keep);
        const C = g.attributes.color, col = new Float32Array(C.array); for (let i = 0; i < P.count; i++) { const d = BS.reduce((m, q) => Math.min(m, Math.hypot(P.getX(i) - q[0], (P.getY(i) - q[1]) * (hard ? 0.8 : 0.5), P.getZ(i) - q[2]) / q[3]), 9), k = 1 - 0.55 * sm(1.7, 0.95, d); col[i * 3] *= k; col[i * 3 + 1] *= k; col[i * 3 + 2] *= k; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); yield;
      }
      if (!g.index.count) continue; if (!by.has(p.role)) by.set(p.role, []); by.get(p.role).push({ g, m4: null }); W.push({ g, role: p.role, solid: p.solid });
    }
    const parts = []; for (const [role, l] of by) { parts.push({ g: fuse(l), role }); yield; }
    if (slot !== 'feet' && (slot !== 'head' || mat === 'plate')) yield* inside(parts, W, mat, 'z');
    // (a helm has its own inside; behind the hole in it, the dark of it)
    if (pits.length) { const g = fuse(pits), q = parts.find((p) => p.role === BODY[mat].find((r) => parts.some((o) => o.role === r))), P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) - N.getX(i) * 0.012, P.getY(i) - N.getY(i) * 0.012, P.getZ(i) - N.getZ(i) * 0.012); const C = g.attributes.color; for (let i = 0; i < C.count; i++) C.setXYZ(i, 0.012, 0.01, 0.008); q.g = fuse([{ g: q.g }, { g }]); yield; }
    const cp = chips.length ? chips.map((p) => { const l = [{ g: p.g }], g = fuse(l); const q = g.toNonIndexed(); return { g: G.GFX.Geo.weld(q), role: p.role }; }) : [];
    lay(parts, { up: [1, 1, 1], also: cp });
    if (cp.length) {
      // (the piece that came out of it: on the floor beside it)
      const b = boxOf(parts), c = boxOf(cp), m = c.getCenter(V()), R = new THREE.Matrix4().makeRotationY(0.8), w = c.max.z - c.min.z, T = new THREE.Matrix4().makeTranslation(m.x * 0.6 + 0.02, 0, b.max.z + w * 0.2).multiply(R).multiply(new THREE.Matrix4().makeTranslation(-m.x, 0, -m.z)); for (const p of cp) p.g.applyMatrix4(T); const c2 = boxOf(cp); for (const p of cp) p.g.translate(0, b.min.y - c2.min.y, 0);
      for (const p of cp) { const q = parts.find((r) => r.role === p.role); if (q) q.g = fuse([{ g: q.g }, { g: p.g }]); else parts.push(p); } lay(parts, { up: [1, 1, 1], fwd: [1, 1, 1] });
    }
    return parts;
  }
  // The same, worn: on a dummy of a shop. Gauntlets hang from the bar through its shoulders (forgeroom.js fg_rest_hands)
  function* wornShape(slot, mat) {
    const L = yield* laid(slot, mat, false, true), by = new Map(); yield;
    const into = (role, g) => { if (!by.has(role)) by.set(role, []); by.get(role).push({ g, m4: null }); }, B = [], thigh = [];
    for (const p of L) { const g = warp(p.g, p.f); yield; into(p.role, g); if (p.bone === 'B') B.push({ g }); else if (p.bone === 'T' && p.side > 0) thigh.push({ g }); }
    // (nobody's hips between the belt and what covers the thighs: straps hold it)
    if (slot === 'legs' && B.length && thigh.length) {
      const b = boxOf(B), t = boxOf(thigh), y1 = b.min.y + 0.012, y0 = t.max.y - 0.03, a = b.max.x - 0.004, c = b.max.z - 0.004, x = (t.min.x + t.max.x) / 2, zz = (q) => c * Math.sqrt(Math.max(0.05, 1 - (q / a) ** 2)), l = [];
      if (y1 > y0 + 0.035) {
        for (const s of [1, -1]) for (const [w, x1, z1, x0, z0] of [[0, x * 0.9, zz(x * 0.9), x, t.max.z], [0, x * 0.9, -zz(x * 0.9), x, t.min.z], [1, a, 0, t.max.x, 0]]) l.push(warp(new THREE.BoxGeometry(w ? 0.004 : 0.024, 1, w ? 0.024 : 0.004, 1, 6, 1), (v) => { const k = v.y + 0.5; v.set(s * (v.x + x0 + (x1 - x0) * k), y0 + (y1 - y0) * k, v.z + z0 + (z1 - z0) * k); }));
        into('lea', yield* own(G.GFX.Geo.merge(l), 'lea', 0x3a2a1c, { grime: 0.35, n: 0.25 }));
      }
    }
    const parts = []; for (const [role, l] of by) { parts.push({ g: fuse(l), role }); yield; }
    if (slot === 'hands') { const d = 1.35 - boxOf(parts).max.y; for (const p of parts) p.g.translate(0, d, 0); }
    return parts;
  }
  const AKG = { chest: [2, 4, 10, 9, 12], head: [0.3, 0.6, 2, 1.6, 2.6], legs: [1, 2.4, 5, 6, 7], hands: [0.2, 0.4, 0.9, 0.8, 1.4], feet: [0.8, 1.4, 2, 1.9, 2.8] }, AMATS = ['cloth', 'leather', 'scale', 'chain', 'plate'], AMAT = { cloth: 'cloth', leather: 'leather', scale: 'metal', chain: 'metal', plate: 'metal' };

  // ================================================================================================================
  // ---- what the game has a shape of already: a gun with what is on it, a blade, what is used. Each melted down as it is ----
  const GUNKG = { pistol: 1.1, revolver: 1.3, smg: 2.9, rifle: 3.7, burst: 3.6, dmr: 4.6, sniper: 6, shotgun: 3.5, autoshotgun: 4.4, lmg: 9.5, minigun: 15, crossbow: 3.2, rocket: 7, gl: 5, carbine: 4.2, flame: 9, rail: 8, nail: 3.4, harpoon: 6, tesla: 7 };
  const MELKG = { sknife: 0.3, knife: 0.35, kukri: 0.6, machete: 0.7, katana: 1.2, rapier: 1.1, axe: 2.6, hammer: 6, spear: 2.2, frostknife: 0.4, emberblade: 1.6, twin: 0.6, scythe: 3, thunder: 6.5, buckler: 3.4, tower: 7.5, mace: 4.6, flange: 5, mstar: 5.2, silvermace: 5.4, crozier: 5.6, wrench: 4.2, monkey: 4, chainwrench: 4.8, hydwrench: 6.2, spanner: 7, holy: 1.8, fists: 1.2 };
  // [kg, what it sounds of, whether it floats]
  const USEKG = { h_troll: [0.6, 'leather', true], h_fairy: [0.2, 'glass'], h_water: [0.35, 'leather', true], h_brew: [0.25, 'glass'], h_snake: [0.4, 'glass'], h_dragon: [0.4, 'glass'], u_plate: [1.5, 'metal'], u_invis: [0.12, 'glass'], u_spirit: [0.4, 'glass'], u_chisel: [0.5, 'stone'], u_repair: [0.8, 'leather'], u_gunoil: [0.3, 'metal'], u_toolbox: [3.2, 'wood'], h_medkit: [0.7, 'cloth', true], g_fire: [0.6, 'glass'], g_water: [0.5, 'leather', true], g_dyna: [0.4, 'paper', true] };
  // (a gun's metal and its furniture are a copy of the common ones, made anew in their colour each time it is built: here one of each kind)
  const SAME = new Map(), tx = (t) => (t ? t.id : 0);
  function same(m) {
    if (!m.isMeshStandardMaterial || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return m;
    const e = m.emissive, k = [m.color.getHexString(), m.roughness.toFixed(2), m.metalness.toFixed(2), tx(m.map), tx(m.normalMap), tx(m.roughnessMap), tx(m.aoMap), tx(m.emissiveMap), e ? e.getHexString() + (e.r + e.g + e.b > 0 ? m.emissiveIntensity : '') : '', m.transparent ? m.opacity : 1, m.side, m.vertexColors ? 1 : 0, m.normalScale ? m.normalScale.x : 0, m.envMapIntensity, m.alphaTest].join('|');
    if (!SAME.has(k)) SAME.set(k, m); return SAME.get(k);
  }
  // a thing as it was modelled: its place and its turn undone, its size kept
  const upright = (o) => { o.updateWorldMatrix(true, true); const p = V(), q = new THREE.Quaternion(), s = V(); o.matrixWorld.decompose(p, q, s); return new THREE.Matrix4().compose(p, q, V(1, 1, 1)).invert(); };
  // several finished things put together into one: [{ parts, m4 }]
  function* join(L) { const by = new Map(), out = []; for (const q of L) for (const p of q.parts) { const k = p.m || p.role; if (!by.has(k)) by.set(k, { l: [], p }); by.get(k).l.push({ g: p.g, m4: q.m4 || null }); } for (const q of by.values()) { out.push({ g: fuse(q.l), m: q.p.m, role: q.p.role, ro: q.p.ro }); yield; } return out; }
  const at4 = (x, y, z, ry) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, 0)), V(1, 1, 1));
  function* gunM(it, key) { const d = G.Inv.def(it), g = G.weapons.displayModel(d, (it.gun && it.gun.atts) || {}); yield; if (key.endsWith(':x')) { G.WearLook.mangle(g); yield; } return tpl(key, lay(yield* melt(g, upright(g)), { fwd: [1, 1, -1] }), { mass: GUNKG[d.arch] || 4, mat: 'metal' }); }
  // the gilded gauntlets taken off: an empty glove with a cuff, plates over the back of the hand and the fingers, a stud on each knuckle (the
  // ones in the hands are built round a fist)
  function* gauntlet() {
    const g0 = yield* gloveOf(), P = g0.attributes.position, N = g0.attributes.normal, U = [], b = bench(), l = [], K = KT(); for (let i = 0; i < P.count; i++) if (N.getZ(i) > 0.3) U.push([P.getX(i), P.getY(i), P.getZ(i)]);
    const top = (x, y, k2) => { let s = 0, w = 0; for (const q of U) { const d = ((q[0] - x) * (q[0] - x) + (q[1] - y) * (q[1] - y)) / (k2 || 6.4e-5); if (d < 8) { const k = Math.exp(-d); s += k * q[2]; w += k; } } return w > 1e-6 ? s / w : -0.02; };
    // (a plate lies on what is under it, its far edge a little over the next)
    const plate = (x, y, w, h, t, tilt, rz, fx) => warp(new THREE.BoxGeometry(w, h, t, 9, 3, 1).rotateZ(rz || 0), (v) => { const px = v.x + x, py = v.y + y; v.z += (fx === undefined ? top(px, py) : top(fx(py), py, 3e-5)) + 0.0022 + v.y * tilt - (fx ? 26 : 0.6) * v.x * v.x; v.x = px; v.y = py; });
    for (let i = 0; i < 5; i++) { l.push(plate(0.001 - 0.0006 * i, -0.014 - i * 0.0142, 0.062 + 0.004 * i - (i === 4 ? 0.004 : 0), 0.0176, 0.0021, 0.13)); yield; }
    const FX = [-0.021, -0.0018, 0.0162, 0.0355], FA = [-0.12, -0.1, -0.06, -0.08], fx = (f) => (y) => FX[f] + FA[f] * (y + 0.1); for (let f = 0; f < 4; f++) { for (let i = 0; i < 2; i++) { const y = -0.0985 - i * 0.0165 + (f === 3 ? 0.003 : 0); l.push(plate(fx(f)(y), y, 0.0152 - 0.0012 * i, 0.0178, 0.0018, 0.08, -FA[f], fx(f))); } yield; }
    b.add('shine', l, GOLD_O, { grime: 0.3, n: 0.12 });
    // (the pale lines let into the back of the hand, as on the ones worn)
    b.add('shine', [-0.019, 0.0, 0.019].map((x) => warp(new THREE.BoxGeometry(0.0022, 0.05, 0.0016, 1, 16, 1), (v) => { const y = v.y - 0.043; v.z += top(x, y) + 0.0044; v.x += x; v.y = y; })), 0xb9cbd8, { grime: 0.12 });
    b.add('shine', FX.map((x, f) => { const y = -0.0835 + (f === 3 ? 0.004 : 0); return turn([[0, 0], [0.0078, 0], [0.0074, 0.0022], [0.0042, 0.0052], [0, 0.0082]], 8).rotateX(HX).translate(x, y, top(x, y) + 0.002); }), GOLD, { grime: 0.15 });
    const flat = (g) => warp(g, (v) => { v.z = v.z * 0.66 - 0.004; }), ring = (r0, y) => turn([[r0 - 0.0005, y - 0.0022], [r0 + 0.0019, y - 0.001], [r0 + 0.0019, y + 0.001], [r0 - 0.0005, y + 0.0022]], 30);
    b.add('shine', flat(turn([[0.0335, 0.012], [0.0362, 0.012], [0.0392, 0.03], [0.0505, 0.112], [0.0526, 0.1155], [0.0512, 0.118], [0.0482, 0.114], [0.0368, 0.031]], 34)), GOLD_O, { grime: 0.32, n: 0.14, fn: (x, y, z, n, c) => { if (n[0] * x + n[2] * (z + 0.004) < 0) { c[0] *= 0.3; c[1] *= 0.3; c[2] *= 0.3; } } });
    b.add('shine', [ring(0.0375, 0.018), ring(0.0398, 0.033), ring(0.0468, 0.084)].map(flat), GOLD, { grime: 0.1 }); b.add('lea', g0, 0x3a2a1c, { grime: 0.35, n: 0.22 }); b.add('lea', flat(turn([[0.0362, 0.052], [0.0452, 0.053], [0.0466, 0.064], [0.0374, 0.063]], 30)), LEA_D, { grime: 0.3 }); b.add('shine', [K.rbx(0.012, 0.015, 0.0024, 0.0008, 0.006, 0.0585, 0.0285)], BRASS); return yield* cook(b.L);
  }
  const coreOf = (it) => (it.gun && it.gun.atts && it.gun.atts.core) || '';   // (the core of an element set in a blade)
  function* meleeM(it, key) {
    const d = G.Inv.def(it), root = G.weapons.meleeDisplayModel(d, it.gun && it.gun.atts), r = root.children[0], l = root.children[1], one = function* (o, w) { return lay(yield* melt(o, upright(o)), Object.assign({ true: true }, w)); }, box = (p) => boxOf(p).getSize(V()).multiplyScalar(0.5); root.updateMatrixWorld(true); yield; let P;
    const wg = r.children[0];
    if (key.endsWith(':x') && d.model !== 'fists') { G.WearLook.mangle(root, wg); root.updateMatrixWorld(true); yield; }
    if (d.id === 'm_midas') {   // (a pair, palms down)
      const a = yield* gauntlet(); if (coreOf(it)) { const c = G.weapons.coreModel(coreOf(it), 0.9); let z = 0; for (const p of a) { const q = p.g.attributes.position; for (let i = 0; i < q.count; i++) if (Math.hypot(q.getX(i), q.getY(i) + 0.036) < 0.012) z = Math.max(z, q.getZ(i)); } c.rotation.y = -Math.PI / 2; const h = new THREE.Group(); h.add(c); c.position.set(0, -0.036, z - 0.001); a.push(...yield* melt(h, null)); }
      const P0 = a.map((p) => ({ m: p.m, g: warp(p.g, (v) => { v.x = -v.x; }) })); yield; P = yield* join([{ parts: a, m4: new THREE.Matrix4().makeRotationZ(0.16).setPosition(0.062, 0, 0) }, { parts: P0, m4: new THREE.Matrix4().makeRotationZ(-0.34).setPosition(-0.075, 0.035, 0) }]);
    } else if (d.model === 'fists') {
      const a = yield* one(r), b = yield* one(l), h = box(a), k = box(b); P = yield* join([{ parts: a, m4: at4(0, 0, -h.z * 1.12, 0.12) }, { parts: b, m4: at4(-0.03, k.y - h.y, k.z * 1.12, -0.26) }]);
    } else if (d.model === 'twin') {
      const a = yield* one(wg), b = yield* one(l.children[0]), h = box(a), k = box(b); P = yield* join([{ parts: a, m4: at4(0, 0, -h.z * 1.05, 0.05) }, { parts: b, m4: at4(-0.05, k.y - h.y, k.z * 1.25, Math.PI - 0.24) }]);
    } else if (l && G.weapons.isShield(d.model)) {   // (the shield on its back, the blade that goes with it beside it)
      const s = yield* one(l.children[0], { up: [1, 1, -1] }), b = yield* one(wg), h0 = box(s), big = (d.model === 'tower' ? 0.66 : 0.38) / 2 / h0.x; for (const p of s) p.g.scale(big, big, big); /* (the size it has on the arm, not the one it is held at before the eye) */ const h = box(s), k = box(b); P = yield* join([{ parts: s }, { parts: b, m4: at4(0, k.y - h.y, h.z + k.z * 1.4, 0.1) }]);
    } else P = yield* one(wg);
    if (P.length > CALLS) { const l = fewer(P.map((p) => ({ m: p.m, l: [{ g: p.g }], ro: p.ro || 0 }))); P = []; for (const q of l) { yield; P.push({ g: fuse(q.l), m: q.m, ro: q.ro }); } }
    return tpl(key, lay(P, { up: [1, 1, 1] }), { mass: MELKG[d.model] || 1.5, mat: 'metal' });
  }
  function* useM(id, key) { const g = G.ItemAnim.display(id, G.ITEM_BY_ID[id] && G.ITEM_BY_ID[id].cat === 'grenade' ? { fit: GREN[id] || 0.115 } : { k: 1 }); yield; const q = USEKG[id] || [0.45, 'metal']; g.traverse((o) => { if (o.isMesh && (o.material.isMeshBasicMaterial || (o.material.emissive && o.material.emissive.getHex() && o.material.emissiveIntensity > 1.2))) o.visible = false; });   // (its fuse is out, its lamp dark)
    return tpl(key, lay(yield* melt(g, null), {}), { mass: q[0], mat: q[1], float: q[2] }); }
  const GREN = { g_dyna: 0.21, g_fire: 0.2, g_water: 0.16, g_smoke: 0.14, g_flash: 0.14, g_nail: 0.15 };
  function* opticM(id, key) { const g = sightTree(id); yield; return tpl(key, lay(yield* melt(g, upright(g)), { fwd: [1, 1, -1] }), { mass: 0.3, mat: 'metal' }); }
  function* madeM(id, key) { const b = bench(); let o = MODEL[id](b); if (o && o.next) o = yield* o; return tpl(key, lay(yield* cook(b.L), o || {}), o || {}); }
  // (several of one kind lie together: two side by side, a third across their ends)
  function* fewM(T, n, key) {
    const h = T.half, L = [{ parts: T.parts, m4: at4(-h.x * 0.1, 0, -h.z * 1.08, 0.14) }, { parts: T.parts, m4: at4(h.x * 0.16, 0, h.z * 1.1, Math.PI - 0.3) }]; if (n > 2) L.push({ parts: T.parts, m4: at4(-h.x * 1.02 - h.z * 1.2, 0, h.z * 0.35, 1.35) });
    return tpl(key, lay(yield* join(L), { true: true }), { mass: T.mass * n, mat: T.mat, float: T.float });
  }
  function* coinM(key) { const W = G.GFX.wareGeo('coin'); yield; return tpl(key, lay([{ g: W[0].g.index ? W[0].g.clone() : G.GFX.Geo.weld(W[0].g.clone()), m: coinMat() }], { true: true }), { mass: 0.02, mat: 'metal' }); }
  let coinMt = null; const coinMat = () => coinMt || (coinMt = new THREE.MeshStandardMaterial({ color: 0xb8923a, metalness: 1, roughness: 0.36, emissive: 0x2a1a00 }));

  // ---- which shape an item has ----
  const MANY = (it) => (G.Inv.stacks && G.Inv.stacks(it) ? Math.min(3, Math.max(1, it.n || 1)) : 1);
  function idOf(it) {
    const d = G.Inv.def(it) || {}, n = MANY(it);
    if (it.type === 'armor') return `ar:${d.slot}:${d.mat}:${it.broken ? 'x' : 'o'}`;
    if (it.type === 'gun') { const a = (it.gun && it.gun.atts) || {}; return `gun:${it.id}:${(it.gun && it.gun.rar) || ''}:${Object.keys(a).filter((s) => a[s]).sort().map((s) => a[s]).join('+')}${G.weapons.broken(it) ? ':x' : ''}`; }   // (:x broken, as the armour: bent and bound, wearlook.js)
    if (it.type === 'melee') return `mel:${it.id}${coreOf(it) && ':' + coreOf(it)}${G.weapons.broken(it) ? ':x' : ''}`;
    return (d.of || d.id || it.id) + (n > 1 ? '*' + n : ''); // (d.of: a part of the starting kit is the part it is, data_weapons.js G.kitAtt)
  }
  function* make(it, key) {
    if (key.startsWith('wr:')) { const d = G.Inv.def(it); return tpl(key, yield* wornShape(d.slot, d.mat), {}); }
    if (it.type === 'armor') { const d = G.Inv.def(it), i = AMATS.indexOf(d.mat), ps = yield* armorShape(d.slot, d.mat, !!it.broken); return tpl(key, ps, { mass: AKG[d.slot][i] * (it.broken ? 0.85 : 1), mat: AMAT[d.mat], float: i < 2 }); }
    if (it.type === 'gun') return yield* gunM(it, key);
    if (it.type === 'melee') return yield* meleeM(it, key);
    if (it.type === 'coin') return yield* coinM(key);
    const id = key.split('*')[0], n = +key.split('*')[1] || 1;
    if (n > 1) { const j = job(id, Object.assign({}, it, { n: 1 })); while (!j.T) { step(j); yield; } return yield* fewM(j.T, n, key); }
    if (MODEL[id]) return yield* madeM(id, key);
    if (it.type === 'att') return yield* opticM(id, key);
    return yield* useM(id, key);
  }
  // Is there a shape for it? Asked without a page (tests/data_check.js): of what is carved here its table, of the rest what makes it
  GL.has = function (type, id) {
    if (type === 'armor') { const d = G.ARMOR_BY_ID[id]; return !!d && !!AKG[d.slot] && AMATS.includes(d.mat); }
    if (type === 'gun') { const d = G.WEAPON_BY_ID[id]; return !!d && !!GUNKG[d.arch]; }
    if (type === 'melee') { const d = G.MELEE_BY_ID[id]; return !!d && !!MELKG[d.model]; }
    if (type === 'att') { const a = G.ATT_BY_ID[id]; return !!MODEL[id] || (!!a && a.slot === 'optic' && !!a.visual); }
    if (type === 'item' || type === 'kit') { const d = G.ITEM_BY_ID[id]; return (!!d && d.cat === 'grenade') || !!USEKG[id]; }
    return !!MODEL[id];
  };

  // ---- the shapes there are (DONE), and those being made (JOBS): a breath at a time behind the game (QUEUE) ----
  // KEEP shapes are kept; past that the longest unseen go (one lying in the world, or asked for a moment ago, never does). Only shapes are
  // let go: the materials and their shaders stay
  const KEEP = 64, DONE = new Map(), JOBS = new Map(), QUEUE = [], now = () => performance.now();
  const seen = (g) => { while (g) { if (g.isScene) return true; g = g.parent; } return false; };
  function trim() {
    if (DONE.size <= KEEP) return; const t = now();
    for (const T of [...DONE.values()].sort((a, b) => a.t - b.t)) { if (DONE.size <= KEEP) break; if (t - T.t < 5000 || T.hold || T.live.some(seen)) continue; DONE.delete(T.key); for (const p of T.parts) p.g.dispose(); if (T.rim) T.rim.dispose(); GL.stats.gone = (GL.stats.gone || 0) + 1; }
  }
  function job(key, it) { let j = JOBS.get(key); if (!j) { const T = DONE.get(key); j = T ? { key, T, wait: [] } : { key, q: make(it, key), wait: [], ms: 0 }; if (!T) JOBS.set(key, j); } return j; }
  function step(j) {
    if (j.T) return true; const t = now(); let r;
    try { r = j.q.next(); } catch (e) { GL.err[j.key] = String((e && e.stack) || e); console.warn('groundlook', j.key, String(e)); r = { done: true, value: null }; }
    const d = now() - t; j.ms += d; if (d > GL.stats.worst) { GL.stats.worst = d; GL.stats.worstKey = j.key; } if (!r.done) return false;
    const T = (j.T = r.value || tpl(j.key, [], {})); T.t = now(); T.ms = j.ms; JOBS.delete(j.key); if (r.value) DONE.set(j.key, T); GL.stats.made++; GL.stats.ms += j.ms; for (const f of j.wait.splice(0)) { try { f(T); } catch (e) { console.warn('groundlook', j.key, e); } } trim(); return true;
  }
  // (from 2 to 4 ms of a frame while the fight goes on; more where nothing moves)
  let timer = 0; const dark = () => !!G.game && !!G.game.transitioning, still = () => { const g = G.game; return !g || (g.state !== 'playing' && g.state !== 'inv'); };
  const kick = () => { if (!timer && QUEUE.length) timer = setTimeout(turnQ, dark() ? 2 : 11); };
  function turnQ() {
    timer = 0; const t = now(), lim = dark() ? 12 : still() ? 5 : QUEUE.length && QUEUE[0].hot ? 4 : 2.5;
    while (QUEUE.length && now() - t < lim) { const q = QUEUE[0]; if ((q.on && !q.on()) || step(q.j)) QUEUE.shift(); }
    kick();
  }
  const line = (j, o) => { if (j.T) return; const i = QUEUE.findIndex((q) => q.j === j); if (i >= 0) { if (!o || !o.hot || QUEUE[i].hot) return; QUEUE.splice(i, 1); } const q = Object.assign({ j }, o); if (q.hot) { let k = 0; while (k < QUEUE.length && QUEUE[k].hot) k++; QUEUE.splice(k, 0, q); } else QUEUE.push(q); kick(); };
  // Shapes that will be wanted soon. o.hot: before the others; o.rim: with the line round it too (GL.loot); o.on(): made only while this holds
  GL.prep = function (list, o) { if (!G.Inv || !G.ItemAnim) return; for (const it of list || []) { if (!it || !it.type) continue; const T = DONE.get(idOf(it)); if (T) { T.t = now(); if (o && o.rim && !T.rim) line(rimJob(T), o); continue; } const j = job(idOf(it), it); if (o && o.rim && !j.rim) { j.rim = 1; j.wait.push((T1) => { if (T1.parts.length) line(rimJob(T1), o); }); } line(j, o); } };
  // everything begun, finished now (the pictures, the tests)
  GL.finish = function () { while (QUEUE.length) { const q = QUEUE.shift(); while (!step(q.j)); } };

  // ---- given out ----
  // (the time a frame may be held for shapes not ready when they are asked for; past it they come in when they are done)
  let spentT = 0, spent = 0;
  function now12(j) { const t = now(); if (t - spentT > 40) { spentT = t; spent = 0; } while (!j.T && spent < 12) { const a = now(); step(j); spent += now() - a; } return j.T; }
  // (nobody in it: the wall away from the light throws the shadow as well as the one towards it)
  // (and what is broken, on a dark floor, not so dark that there is no telling hide from iron)
  const worn = (role, rar, broken) => { const m = G.ArmorLook.matOf(AJ, role, rar, broken); if (m.shadowSide === null) { m.shadowSide = THREE.DoubleSide; if (broken) m.color.multiplyScalar(1.75); } return m; };
  const arm = (it) => !!it && (it.type === 'gun' || it.type === 'melee');
  const meshes = (T, rar, it) => T.parts.map((p) => { const m = p.role ? worn(p.role, rar || 'common', T.key.endsWith(':x')) : arm(it) ? G.WearLook.ground(p.m, it) : p.m, o = new THREE.Mesh(p.g, m); o.castShadow = !m.transparent; o.receiveShadow = true; if (p.ro) o.renderOrder = p.ro; return o; });
  // (one just given out is not in the world yet; one out of it is let go of, and the world it lay in with it)
  const live = (T, g) => { T.t = now(); g.userData.glT = T.t; T.live = T.live.filter((q) => seen(q) || T.t - q.userData.glT < 4000); T.live.push(g); };
  // the area is gone (game.js setWorld): nothing of it is held on to here
  GL.leave = function () { for (const T of DONE.values()) T.live = T.live.filter(seen); };
  const known = (key) => { const f = FACTS[key.replace(/^gun:([^:]*):.*$/, 'gun:$1')]; return f ? { half: V(f[0], f[1], f[2]).multiplyScalar(5e-4), mass: f[3], mat: MATN[f[4]], float: !!f[5] } : null; };
  const MATN = ['metal', 'leather', 'cloth', 'glass', 'stone', 'wood', 'paper'];
  GL.of = function (it, whole) {
    const g = new THREE.Group(), key = idOf(it), d = G.Inv.def(it) || {}, j = job(key, it), F = key.startsWith('gun:') || key.startsWith('mel:') ? null : known(key); g.userData.gl = key;
    if (whole || !F) while (!j.T) step(j); else now12(j);
    const fill = (T) => { for (const o of meshes(T, d.rarity, it)) g.add(o); live(T, g); };
    if (j.T) { fill(j.T); const T = j.T; return { group: g, half: T.half.clone(), mass: T.mass, mat: T.mat, float: T.float }; }
    j.wait.push(fill); line(j, { hot: 1 }); return Object.assign({ group: g }, F);
  };
  // The same thing set up to be looked at, on a stand of a shop (game.js buildPedestal): the right way up - what goes on the end of a barrel
  // aslant, as the guns there are - and a small one larger than life. Not ready yet, it comes into the group when it is (whole: made now);
  // none: called where it has no shape after all
  GL.stand = function (it, whole, none) {
    const g = new THREE.Group(), o = GL.of(it, whole).group, key = o.userData.gl, a = it.type === 'att' && G.ATT_BY_ID[it.id], aslant = !!a && (a.slot === 'muzzle' || a.slot === 'barrel'); g.add(o);
    const set = (T) => {
      if (!T || !T.parts.length) { if (none) none(); return; }
      const L = Math.max(T.half.x, T.half.y, T.half.z) * 2;
      if (aslant) o.rotation.z = 0.32; else o.quaternion.setFromUnitVectors(T.top, V(0, 1, 0));
      o.scale.setScalar((0.22 + 0.34 * L) / L);
    };
    const j = JOBS.get(key); if (j) j.wait.push(set); else set(DONE.get(key));
    return g;
  };

  // A piece of armour as it is worn, on a dummy that stands at the group's origin, its front +z
  GL.wear = function (it, whole, none) {
    const g = new THREE.Group(), d = G.Inv.def(it) || {}, j = job(`wr:${d.slot}:${d.mat}`, it), fill = (T) => { if (!T.parts.length) { if (none) none(); return; } for (const o of meshes(T, d.rarity, it)) g.add(o); live(T, g); };
    if (whole) while (!j.T) step(j); else now12(j);
    if (j.T) fill(j.T); else { j.wait.push(fill); line(j, { hot: 1 }); }
    return g;
  };

  // ---- what flies from the fallen ----
  // The line round it, in its rarity's colour: the thing's own outline, a little larger, turned inside out - so that only its edge shows
  // from behind the thing itself. In the see-through plain colour the parcels had: no shader of its own. (Drawn a little deeper than it is, so that it does not
  // show in the thing's own hollows)
  function* rimM(T) {
    const all = fuse(T.parts.filter((p) => !p.m || !p.m.transparent).map((p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', p.g.attributes.position); g.setAttribute('normal', p.g.attributes.normal); g.setIndex(p.g.index); return { g }; })); yield;
    const L = Math.max(T.half.x, T.half.y, T.half.z) * 2, P = all.attributes.position, N = all.attributes.normal, n = P.count, key = (i, c) => ((Math.round(P.getX(i) / c) + 1024) * 2048 + Math.round(P.getY(i) / c) + 1024) * 2048 + Math.round(P.getZ(i) / c) + 1024;
    // (which way each place looks, all its faces together; then what lies close and looks the same way becomes one corner)
    const M1 = new Map(); for (let i = 0; i < n; i++) { const k = key(i, L / 900); let s = M1.get(k); if (!s) M1.set(k, (s = [0, 0, 0])); s[0] += N.getX(i); s[1] += N.getY(i); s[2] += N.getZ(i); } yield;
    const c = L / 70, M2 = new Map(), S1 = [], re = new Uint32Array(n); for (let i = 0; i < n; i++) { const s = M1.get(key(i, L / 900)), k = key(i, c) * 2 + (s[1] > 0 ? 1 : 0); let u = M2.get(k); if (u === undefined) { u = S1.length; S1.push([0, 0, 0, 0, 0, 0, 0]); M2.set(k, u); } const q = S1[u], l = Math.hypot(s[0], s[1], s[2]) || 1; q[0] += P.getX(i); q[1] += P.getY(i); q[2] += P.getZ(i); q[3] += s[0] / l; q[4] += s[1] / l; q[5] += s[2] / l; q[6]++; re[i] = u; } yield;
    const I = all.index, idx = [], had = new Set(); for (let i = 0; i + 2 < I.count; i += 3) { const a = re[I.getX(i)], b = re[I.getX(i + 1)], d = re[I.getX(i + 2)]; if (a === b || b === d || a === d) continue; const k = Math.min(a, b, d) * 4294967296 + (a + b + d) * 65536 + Math.max(a, b, d); if (had.has(k)) continue; had.add(k); idx.push(a, d, b); }
    const e = 0.005 + 0.011 * L, pos = new Float32Array(S1.length * 3); S1.forEach((q, i) => { const l = Math.hypot(q[3], q[4], q[5]) || 1; for (let k = 0; k < 3; k++) pos[i * 3 + k] = q[k] / q[6] + q[3 + k] / l * e; }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeBoundingSphere(); g.userData.shared = true; T.rim = g; return g;
  }
  function rimJob(T) { if (!T.rimJ) { const j = (T.rimJ = { key: T.key + ':rim', wait: [], ms: 0 }); j.q = (function* () { yield* rimM(T); return { key: j.key, parts: [], live: [], rim: 0 }; })(); j.end = T; } return T.rimJ; }
  const RIMS = new Map(); const rimMat = (hex) => { let m = RIMS.get(hex); if (!m) { m = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.96, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 300 }); RIMS.set(hex, m); } return m; };
  // (what stands for a kind until the thing itself is ready, and on another's screen, which is told only the kind: coop/sync.js)
  const REPS = { gun: { type: 'gun', id: 'a_ranger' }, melee: { type: 'melee', id: 'm_machete' }, armor: { type: 'armor', id: 'ar_chest_leather_common' }, use: { type: 'item', id: 'h_water', n: 1 }, throw: { type: 'item', id: 'g_frag', n: 1 }, val: { type: 'valuable', id: 'v_amulet' }, att: { type: 'att', id: 'o_x2' }, coin: { type: 'coin', id: 'coin' }, orb: { type: 'drop', id: 'drop' } };
  // how large it flies: a gun is not thrown at you at its full length, a ring not lost against the floor
  const flyL = (L) => clamp(L, 0.2, 0.3 + 0.12 * L);
  GL.loot = function (shape, o) {
    o = o || {}; const it = o.it && G.Inv.def(o.it) ? o.it : null, rep = REPS[shape] || REPS.val, g = new THREE.Group(), want = it || rep, key = idOf(want), j = job(key, want), d = it ? G.Inv.def(it) : null; g.userData.gl = key;
    const sized = shape === 'coin' ? () => 1 : (h) => { const L = Math.max(h.x, h.y, h.z) * 2 || 1; return flyL(L) / L; };
    const fill = (T, rar) => { g.clear(); if (!T.parts.length) return; const k = sized(T.half); for (const m of meshes(T, rar, it)) { m.scale.setScalar(k); g.add(m); } live(T, g); if (o.color === undefined || shape === 'coin') return; const rj = rimJob(T), put1 = () => { if (!T.rim || g.userData.gl !== T.key) return; const m = new THREE.Mesh(T.rim, rimMat(o.color)); m.scale.setScalar(k); g.add(m); }; if (T.rim) put1(); else { rj.wait.push(put1); line(rj, { hot: 1 }); } };
    let F = known(key); if (shape === 'coin') { while (!j.T) step(j); } else if (!j.T) now12(j);
    // (a gun, a blade: no box of its own is written down. In the box of the one that stands for its kind until it is made)
    if (!j.T && !F) { const R = DONE.get(idOf(rep)); if (R) F = { half: R.half.clone(), mass: R.mass, mat: R.mat, float: R.float }; else while (!j.T) step(j); }
    if (j.T) { const T = j.T; fill(T, d && d.rarity); return { group: g, half: T.half.clone().multiplyScalar(sized(T.half)), mass: T.mass, mat: T.mat, float: T.float }; }
    const R = DONE.get(idOf(rep)); if (R) { g.userData.gl = R.key; fill(R, d && d.rarity); } j.wait.push((T) => { g.userData.gl = T.key; fill(T, d && d.rarity); }); line(j, { hot: 1 }); F.half.multiplyScalar(sized(F.half)); return Object.assign({ group: g }, F);
  };
  // the ones that stand for the kinds, made behind the title once the game is up (they stay)
  GL.prepReps = function () { for (const k in REPS) { const it = REPS[k], j = job(idOf(it), it); const keep = (T) => { T.hold = 1; if (k !== 'coin') line(rimJob(T)); }; if (j.T) keep(j.T); else { j.wait.push(keep); line(j); } } };

  // one of each kind of surface there is here, on a chip, for the warm-up of an area's shaders (warmup.js): what differs only in colour
  // or picture is one shader
  GL.warm = function () {
    const g = new THREE.Group(), had = new Set(), L = Object.values(mats()).concat(Object.values(G.ItemAnim.mats()), Object.values(G.weapons.mats || {}), Object.values(G.weapons._attMats || {}), ['cloth', 'quilt', 'lea', 'mail', 'trim', 'lin', 'steel', 'scale', 'fit'].map((r) => worn(r, 'common', false)), Object.values(G.weapons.mats || {}).map((m) => G.WearLook.ground(m, { type: 'gun', gun: { dur: 0.5 } })), [coinMat(), rimMat(0xffffff)]);
    const geo = GL._chip || (GL._chip = (() => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.05, 0, 0, 0, 0, 0.05], 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2)); q.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3)); q.setIndex([0, 2, 1]); q.userData.shared = true; return q; })());
    for (const m of L) { if (!m || !m.isMaterial || m.isShaderMaterial) continue; const k = [m.type, !!m.map, !!m.normalMap, !!m.roughnessMap, !!m.metalnessMap, !!m.aoMap, !!m.emissiveMap, !!m.vertexColors, m.transparent, m.side, m.alphaTest > 0, m.toneMapped, m.flatShading, m.customProgramCacheKey()].join(); if (had.has(k)) continue; had.add(k); const o = new THREE.Mesh(geo, m); o.castShadow = !m.transparent; o.receiveShadow = true; g.add(o); }
    return g;
  };
  // the table of boxes, written out anew after a shape was changed (tests/groundlook_test.js says when it no longer fits)
  GL.facts = function (list) { const out = []; for (const it of list) { const T = GL._T(it), k = T.key.startsWith('gun:') ? T.key.split(':').slice(0, 2).join(':') : T.key; out.push(`'${k}':[${T.half.toArray().map((v) => Math.round(v * 2000)).join()},${+T.mass.toFixed(2)},${MATN.indexOf(T.mat)}${T.float ? ',1' : ''}]`); } return out; };
  GL.KEEP = KEEP; GL._T = (it) => { const j = job(idOf(it), it); while (!j.T) step(j); return j.T; }; GL._key = idOf; GL._done = DONE; GL._jobs = JOBS; GL._queue = QUEUE; GL._rim = (T) => { const j = rimJob(T); while (!j.T) step(j); return T.rim; };
  // The box of each (its sides, mm), its kg, what it is made of (by number, MATN), whether it floats: so that one set down before its shape is
  // ready lies as it will. Written by GL.facts; tests/groundlook_test.js prints the lines anew when a shape was changed
  const FACTS = (GL.FACTS = {
    'v_coinold':[120,12,118,0.05,0], 'v_ring':[120,63,109,0.05,0], 'v_beads':[187,19,107,0.1,5], 'v_bone':[120,47,72,0.05,4], 'v_shard':[120,29,93,0.15,3], 'v_amulet':[126,27,115,0.1,3], 'v_candle':[243,108,108,0.7,0],
    'v_dagger':[330,25,103,0.5,0], 'v_ruby':[120,60,101,0.05,3], 'v_sapph':[120,62,83,0.05,3], 'v_neck':[188,8,172,0.4,0], 'v_scepter':[546,67,77,1.6,0], 'v_idol':[200,86,102,0.5,5,1], 'v_chalice':[220,118,127,1.4,0],
    'v_skull':[259,156,221,0.9,4], 'v_casket':[205,146,169,2.2,5], 'v_crown':[216,125,190,1.3,0], 'v_icon':[296,30,226,2.4,5,1], 'v_heart':[189,90,115,1.8,3], 'v_relic':[314,71,234,0.8,2,1], 'r_keys':[235,23,234,0.6,0],
    'r_axe':[730,43,248,3.2,0], 'r_candle':[388,72,242,1.5,0], 'r_hammer':[454,89,286,6,0], 'r_sigil':[353,45,351,2.4,0], 'r_shackle':[369,36,194,3.4,0], 'r_jaw':[407,135,262,3,4], 'r_grave':[496,96,284,9,4], 'r_spine':[335,61,278,0.7,4],
    'r_chain':[442,63,295,5,0], 'r_crown':[297,21,297,2.4,0], 'r_altar':[419,31,323,4.2,0], 'o_reddot':[124,70,109,0.3,0], 'o_holo':[130,71,108,0.3,0], 'o_x2':[168,59,86,0.3,0], 'o_2x':[271,57,83,0.3,0], 'o_4x':[447,73,91,0.3,0],
    'o_8x':[591,95,114,0.3,0], 'o_hunter':[139,82,127,0.3,0], 'm_supp':[201,55,55,0.5,0], 'm_comp':[125,62,62,0.12,0], 'm_brake':[128,61,84,0.18,0], 'm_choke':[120,78,78,0.12,0], 'm_supp2':[224,56,57,0.8,0],
    'm_flash':[134,66,66,0.1,0], 'b_long':[520,27,27,1.1,0], 'b_short':[218,38,38,0.5,0], 'b_heavy':[378,46,46,2.2,0], 'b_fluted':[412,33,33,1,0], 'b_match':[440,28,28,1,0], 'b_rifled':[406,32,32,1,0], 'b_master':[418,34,34,1.5,0],
    'g_ext':[280,33,102,0.7,0], 'g_drum':[210,70,160,1.4,0], 'g_quick':[234,38,77,0.5,0], 'g_dual':[228,83,90,0.9,0], 'g_bottom':[254,57,173,1.9,0], 'u_vgrip':[156,58,87,0.25,0], 'u_agrip':[160,50,96,0.22,0], 'u_laser':[171,50,56,0.2,0],
    'u_bipod':[190,87,114,0.5,0], 'u_stab':[158,66,153,0.5,0], 'k_light':[281,38,98,0.4,5,1], 'k_heavy':[296,52,125,1.5,5,1], 'k_tac':[275,45,117,0.6,0], 'o_vario':[326,69,82,0.3,0], 'm_duck':[141,58,114,0.2,0], 'b_water':[422,64,69,2.4,0], 'g_hot':[249,36,94,0.6,0], 'g_loader':[129,93,93,0.16,0], 'k_buffer':[276,45,127,1.1,0], 'a_prox':[152,61,131,0.46,0], 'k_skel':[291,34,126,0.6,0], 'a_hollow':[131,32,126,0.15,0],
    'a_ap':[140,30,120,0.15,0], 'a_reduced':[131,32,98,0.15,0], 'a_match':[141,29,119,0.15,0], 'a_toxic':[131,32,130,0.15,0], 'a_sabot':[144,29,116,0.15,0], 'a_explo':[132,32,128,0.15,0], 'a_rico':[131,32,130,0.15,0],
    'a_silver':[131,32,130,0.15,0], 'a_slug':[142,40,115,0.2,1], 'a_pierce':[144,29,116,0.15,0], 'a_bleed':[131,32,127,0.15,0], 'a_hardcore':[141,29,119,0.15,0], 'a_drill':[140,30,120,0.15,0], 'o_reflex':[121,83,108,0.3,0],
    'o_marksman':[340,69,138,0.3,0], 'm_amp':[133,81,81,0.2,0], 'b_ceramic':[420,36,36,0.9,0], 'g_belt':[274,62,76,1.1,0], 'u_handstop':[126,66,87,0.12,0], 'k_cheek':[191,78,90,0.25,1,1], 'a_tracer':[136,31,124,0.15,0],
    'a_hunter':[133,31,127,0.15,0], 't_match':[131,36,108,0.2,0], 't_hair':[131,36,108,0.2,0], 't_auto':[131,46,129,0.35,0], 't_bolt':[178,34,117,0.4,0], 't_crit':[131,36,118,0.22,0], 't_charge':[142,81,121,0.6,0],
    't_spin':[169,69,85,0.7,0], 'g_fuel':[349,137,152,4,0], 'm_nozzle':[154,127,142,0.3,0], 'c_fire':[157,63,63,0.3,0], 'c_water':[157,63,63,0.3,3], 'c_ice':[157,63,63,0.3,0], 'c_volt':[157,63,63,0.3,0], 'c_wind':[157,63,63,0.3,0],
    'c_earth':[157,63,63,0.3,0], 'b_blast':[278,77,86,1.9,0], 'o_seer':[138,82,129,0.3,0], 'm_hush':[207,45,45,0.6,0], 'b_star':[420,34,34,1.6,0], 'u_twin':[204,65,96,1.3,0], 'k_gale':[297,31,106,0.35,0], 'a_chain':[140,38,137,0.2,0],
    't_magic':[131,38,108,0.25,0], 'c_chaos':[157,63,63,0.3,0], 'g_eternal':[197,54,155,1.6,0], 'a_soul':[141,29,119,0.15,0], 'o_god':[141,80,133,0.3,0], 't_time':[132,36,129,0.25,0], 'g_frag':[161,101,106,0.45,0],
    'g_frag*2':[229,101,186,0.9,0], 'g_frag*3':[300,101,229,1.35,0], 'g_fire':[225,104,123,0.6,3], 'g_fire*2':[291,104,267,1.2,3], 'g_fire*3':[402,104,291,1.8,3], 'g_cryo':[161,83,91,0.45,0], 'g_cryo*2':[213,83,191,0.9,0],
    'g_cryo*3':[290,83,213,1.35,0], 'g_shock':[161,80,82,0.45,0], 'g_shock*2':[190,80,181,0.9,0], 'g_shock*3':[277,80,183,1.35,0], 'g_toxic':[161,80,92,0.45,0], 'g_toxic*2':[216,80,192,0.9,0], 'g_toxic*3':[293,80,216,1.35,0],
    'g_sticky':[161,85,158,0.45,0], 'g_sticky*2':[333,85,179,0.9,0], 'g_sticky*3':[348,85,333,1.35,0], 'g_water':[195,191,194,0.5,1,1], 'g_water*2':[409,191,230,1,1,1], 'g_water*3':[438,191,409,1.5,1,1], 'g_flash':[180,79,98,0.45,0],
    'g_flash*2':[226,79,212,0.9,0], 'g_flash*3':[316,79,226,1.35,0], 'g_hole':[153,115,142,0.45,0], 'g_hole*2':[298,115,172,0.9,0], 'g_hole*3':[323,115,298,1.35,0], 'g_nail':[188,173,176,0.45,0], 'g_nail*2':[369,173,207,0.9,0],
    'g_nail*3':[400,173,369,1.35,0], 'g_shatter':[161,104,105,0.45,0], 'g_shatter*2':[225,104,185,0.9,0], 'g_shatter*3':[296,104,225,1.35,0], 'g_dyna':[228,81,122,0.4,6,1], 'g_dyna*2':[287,81,275,0.8,6,1], 'g_dyna*3':[414,81,287,1.2,6,1],
    'g_smoke':[180,72,91,0.45,0], 'g_smoke*2':[213,72,212,0.9,0], 'g_smoke*3':[308,72,214,1.35,0], 'g_bane':[161,63,64,0.45,0], 'g_bane*2':[189,63,152,0.9,0], 'g_bane*3':[265,63,164,1.35,0], 'h_troll':[165,119,141,0.6,1,1],
    'h_troll*2':[303,119,189,1.2,1,1], 'h_troll*3':[342,119,303,1.8,1,1], 'h_fairy':[138,68,69,0.2,3], 'h_fairy*2':[161,68,151,0.4,3], 'h_fairy*3':[237,68,151,0.6,3], 'h_water':[152,40,99,0.35,1,1], 'h_water*2':[210,40,170,0.7,1,1],
    'h_water*3':[277,40,210,1.05,1,1], 'h_brew':[155,36,59,0.25,3], 'h_brew*2':[180,36,145,0.5,3], 'h_brew*3':[250,36,157,0.75,3], 'h_snake':[164,91,91,0.4,3], 'h_snake*2':[202,91,194,0.8,3], 'h_snake*3':[295,91,202,1.2,3],
    'h_dragon':[160,83,83,0.4,3], 'h_dragon*2':[186,83,183,0.8,3], 'h_dragon*3':[278,83,183,1.2,3], 'u_plate':[215,33,175,1.5,0], 'u_plate*2':[402,33,272,3,0], 'u_plate*3':[463,33,402,4.5,0], 'u_invis':[152,34,37,0.12,3],
    'u_invis*2':[169,34,89,0.24,3], 'u_invis*3':[208,34,149,0.36,3], 'u_spirit':[158,83,84,0.4,3], 'u_spirit*2':[185,83,184,0.8,3], 'u_spirit*3':[278,83,184,1.2,3], 'u_chisel':[222,55,84,0.5,4], 'u_chisel*2':[260,55,215,1,4],
    'u_chisel*3':[360,55,232,1.5,4], 'u_repair':[224,37,127,0.8,1], 'u_repair*2':[310,37,274,1.6,1], 'u_repair*3':[420,37,310,2.4,1], 'u_gunoil':[213,96,155,0.3,0], 'u_gunoil*2':[342,96,250,0.6,0], 'u_gunoil*3':[434,96,342,0.9,0], 'u_toolbox':[208,108,121,3.2,5], 'u_toolbox*2':[293,108,252,6.4,5], 'u_toolbox*3':[391,108,293,9.6,5],
    'h_medkit':[192,67,129,0.7,2,1], 'ar:head:cloth:o':[568,245,352,0.3,2,1], 'ar:head:leather:o':[313,273,274,0.6,1,1], 'ar:head:scale:o':[387,278,307,2,0],
    'ar:head:chain:o':[576,240,327,1.6,0], 'ar:head:plate:o':[485,298,363,2.6,0], 'ar:chest:cloth:o':[1044,186,986,2,2,1], 'ar:chest:leather:o':[970,218,897,4,1,1], 'ar:chest:scale:o':[1008,206,901,10,0],
    'ar:chest:chain:o':[1059,171,927,9,0], 'ar:chest:plate:o':[926,327,798,12,0], 'ar:legs:cloth:o':[934,213,513,1,2,1], 'ar:legs:leather:o':[823,183,507,2.4,1,1], 'ar:legs:scale:o':[833,162,509,5,0], 'ar:legs:chain:o':[924,211,509,6,0],
    'ar:legs:plate:o':[853,206,511,7,0], 'ar:hands:cloth:o':[468,77,352,0.2,2,1], 'ar:hands:leather:o':[410,103,352,0.4,1,1], 'ar:hands:scale:o':[515,103,352,0.9,0], 'ar:hands:chain:o':[504,77,352,0.8,0],
    'ar:hands:plate:o':[520,158,352,1.4,0], 'ar:feet:cloth:o':[410,160,332,0.8,2,1], 'ar:feet:leather:o':[457,156,340,1.4,1,1], 'ar:feet:scale:o':[440,146,321,2,0], 'ar:feet:chain:o':[440,148,308,1.9,0],
    'ar:feet:plate:o':[440,153,305,2.8,0], 'ar:head:cloth:x':[568,255,352,0.26,2,1], 'ar:head:leather:x':[313,273,274,0.51,1,1], 'ar:head:scale:x':[387,278,339,1.7,0], 'ar:head:chain:x':[576,250,327,1.36,0],
    'ar:head:plate:x':[485,296,424,2.21,0], 'ar:chest:cloth:x':[1044,186,986,1.7,2,1], 'ar:chest:leather:x':[970,218,897,3.4,1,1], 'ar:chest:scale:x':[1008,206,1005,8.5,0], 'ar:chest:chain:x':[1059,171,927,7.65,0],
    'ar:chest:plate:x':[926,327,879,10.2,0], 'ar:legs:cloth:x':[934,213,513,0.85,2,1], 'ar:legs:leather:x':[823,183,507,2.04,1,1], 'ar:legs:scale:x':[833,162,609,4.25,0], 'ar:legs:chain:x':[924,211,509,5.1,0],
    'ar:legs:plate:x':[853,206,599,5.95,0], 'ar:hands:cloth:x':[468,77,352,0.17,2,1], 'ar:hands:leather:x':[410,103,352,0.34,1,1], 'ar:hands:scale:x':[515,103,400,0.77,0], 'ar:hands:chain:x':[504,77,352,0.68,0],
    'ar:hands:plate:x':[520,158,398,1.19,0], 'ar:feet:cloth:x':[410,160,332,0.68,2,1], 'ar:feet:leather:x':[457,156,340,1.19,1,1], 'ar:feet:scale:x':[440,146,394,1.7,0], 'ar:feet:chain:x':[440,148,308,1.61,0],
    'ar:feet:plate:x':[440,153,392,2.38,0], 'coin':[180,26,180,0.02,0], 'drop':[136,62,66,0.1,3],
  });
})();
