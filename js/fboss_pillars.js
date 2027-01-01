'use strict';
// 石柱の海 (pillars)'s own guardian: 柱渡り (fb_pillars). A giant monitor lizard that lives on the stone pillars of the sea of
// pillars: a hide of rock-grey scales, a row of six-sided stone plates down its back cut like the pillars' heads, a long tail, a wide
// mouth and a long tongue. It clings to the pillars' sides, leaps from pillar to pillar, hides on them as stone, and pulls them down.
//  - The hall: its own arena 'pillarsea' (a floor laid in four-metre squares like the tops of the pillars packed together, broken
//    stumps of pillars for cover, braziers). The tall pillars it climbs are its own: it raises them out of the floor when the fight
//    begins (wherever the hall is - extra's last field too, on the tiles still standing), and they sink, rise, fall and break.
//  - The body: a trunk, neck and tail as one skinned tube on 14 bones; the head with a hinged jaw, teeth, eyes with lids, a throat
//    sac and a tongue; four legs set by their own reach (two-bone IK) onto the floor or the pillar it clings to.
//  - Weak points: the belly (+60%), the inside of its open mouth (a head hit +60%), the root of its tail (+60%, from behind).
//  - Co-op: every moving piece is a node under its root (the host poses them, a guest is sent them); what is drawn from a material
//    (its stone colour, the glow of its throat and its plates, a pillar's seams) and the pillars' colliders are worked out on every
//    machine from those nodes (puppetTick).
(function () {
  const ID = 'fb_pillars';
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, k) => a + (b - a) * k;
  // ---------------------------------------------------------------- the numbers (all in one place)
  const NUM = {
    hp: 6500,                    // base health (R.TIER_POW.ruin: the deep tier's big guardians)
    phase: [2 / 3, 1 / 3],          // health left at phase 2 / phase 3
    weakMul: 1.6,                // the belly, the open mouth, the root of the tail
    revealMul: 1.5, revealT: 2.2, // found while it hides as stone: damage taken for a while
    stunMul: 1.3,                // dazed (ran into a pillar, after its roll)
    tongueK: 0.035,              // of its health shot into the tongue: it lets go
    walk: 5.5, run: 10,
    pillars: [6, 4, 3],          // pillars standing at once for each of a group of 1 / 2 / 3 (one more from phase 2)
    lieT: 13,                    // how long a pillar it pulled down lies before it crumbles
    dmg: { pounce: 40, tongue: 10, bite: 38, sweep: 34, topple: 44, rock: 27, charge: 38, drop: 26, ambush: 42, spin: 34 },
  };
  const TELE = 0xc890ff;
  const PR = 2.1, PA = PR * 0.866; // a pillar's radius (to its corners) and half its width across the flats
  const LIE_SINK = PA * 2 - 1.35;  // a pillar fallen lies sunk in the floor this far: its top at 1.35
  const G_ACC = 22;
  const K = 1.0;  // its body's size (modelled at 1: about 16 m from snout to the tip of its tail)
  const WR = 2.7;  // the radius its spine makes rolled into a wheel (in its own measure)

  // ---------------------------------------------------------------- a fixed random for shapes (the same on every machine)
  function rnd32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const N3 = (() => {
    const r = rnd32(91), P = new Float32Array(512); for (let i = 0; i < 512; i++) P[i] = r();
    const h = (x, y, z) => P[((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 511];
    const f = (t) => t * t * (3 - 2 * t);
    return (x, y, z) => {
      const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = f(x - xi), yf = f(y - yi), zf = f(z - zi);
      const l = (a, b, t) => a + (b - a) * t;
      return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), xf), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), xf), yf), l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), xf), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), xf), yf), zf);
    };
  })();

  // ---------------------------------------------------------------- the hide: rows of domed scales like weathered stone (gfx.js bakes it)
  const SCALE_SRC = [512, 1.2, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 q = uv + (vec2(fbm(uv, 6., 31.), fbm(uv, 6., 32.)) - .5) * .05;
  vec3 v = voro(q, 14., 33.);
  float edge = smoothstep(.0, .1, v.y - v.x);
  float dome = 1. - smoothstep(.0, .65, v.x);
  vec3 v2 = voro(uv, 4., 34.); float big = smoothstep(.0, .06, v2.y - v2.x);
  float n1 = fbm(uv, 8., 35.), n2 = fbm(uv, 32., 36.);
  float pit = smoothstep(.6, .8, fbm(uv, 24., 37.));
  float lich = smoothstep(.62, .74, fbm(uv, 5., 38.));
  h = .35 + dome * .3 * edge + (n2 - .5) * .12 - pit * .08 - (1. - big) * .06;
  vec3 c = mix(vec3(.74, .72, .68), vec3(.56, .54, .5), n1);
  c *= .8 + .32 * v.z;
  c = mix(c * .42, c, edge);
  c = mix(c, c * vec3(.82, .8, .76), pit);
  c = mix(c, c * vec3(.86, .9, .8), lich * .5);
  col = S(c);
  rough = .6 + (1. - edge) * .22 + (n2 - .5) * .2; metal = 0.;
}`];
  let TX = null;
  const scaleTex = () => {
    if (TX !== null) return TX;
    const X = G.GFX; TX = null;
    if (X && X.EXSRC && X.tex) { if (!X.EXSRC.fbpScale) X.EXSRC.fbpScale = SCALE_SRC; TX = X.tex('fbpScale'); }
    return TX || (TX = false);
  };
  const rockTex = () => (G.GFX && G.GFX.tex ? G.GFX.tex('rock') : null);
  // the eye: a gold iris with a slit pupil
  let IRIS = null;
  function irisTex() {
    if (IRIS) return IRIS;
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = rnd32(15);
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, '#fff0b0'); g.addColorStop(0.5, '#e8a030'); g.addColorStop(0.85, '#7a4010'); g.addColorStop(1, '#140a04');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 160; i++) { const a = r() * Math.PI * 2, r0 = 8 + r() * 12, r1 = 34 + r() * 28; x.strokeStyle = r() < 0.5 ? 'rgba(255,236,170,0.32)' : 'rgba(70,30,0,0.35)'; x.lineWidth = 0.6 + r() * 1.2; x.beginPath(); x.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0); x.lineTo(64 + Math.cos(a + 0.06) * r1, 64 + Math.sin(a + 0.06) * r1); x.stroke(); }
    x.fillStyle = '#050302'; x.beginPath(); x.ellipse(64, 64, 7, 46, 0, 0, Math.PI * 2); x.fill();
    IRIS = new THREE.CanvasTexture(c); IRIS.colorSpace = THREE.SRGBColorSpace;
    return IRIS;
  }

  // ---------------------------------------------------------------- shapes (made once)
  const GEO = {};
  // one geometry of many, each moved by its matrix (non-indexed; position, normal, uv)
  function merge(list) {
    const P = [], N = [], UV = [], nm = new THREE.Matrix3();
    for (const [g0, m] of list) {
      const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
      nm.getNormalMatrix(m); const v = V(), w = V();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m); P.push(v.x, v.y, v.z);
        if (n) { w.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(w.x, w.y, w.z); } else N.push(0, 1, 0);
        if (uv) UV.push(uv.getX(i), uv.getY(i)); else UV.push(0, 0);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    return g;
  }
  const Mt = (x, y, z, rx, ry, rz, sx, sy, sz) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), V(sx ?? 1, sy ?? sx ?? 1, sz ?? sx ?? 1));
  // the spine: bones along +z (bind pose), the pelvis at 0
  const BONES = [['B0', 0], ['B1', 1.2], ['B2', 2.4], ['B3', 3.6], ['B4', 4.65], ['B5', 5.6], ['T1', -1.2], ['T2', -2.35], ['T3', -3.45], ['T4', -4.5], ['T5', -5.5], ['T6', -6.45], ['T7', -7.35], ['T8', -8.2]];
  const Z0 = -9.1, Z1 = 6.5;
  // its girth along the spine: [z, half width, half height]
  const PROF = [[-9.1, 0.04, 0.04], [-8.2, 0.16, 0.15], [-6.5, 0.32, 0.3], [-4.5, 0.5, 0.46], [-2.4, 0.76, 0.66], [-1.0, 0.98, 0.82], [0, 1.12, 0.92], [1.2, 1.3, 1.0], [2.4, 1.36, 1.02], [3.4, 1.22, 0.96], [4.2, 0.9, 0.8], [5.0, 0.74, 0.68], [5.8, 0.68, 0.62], [6.5, 0.6, 0.55]];
  const prof = (z) => {
    let i = 0; while (i < PROF.length - 2 && PROF[i + 1][0] < z) i++;
    const a = PROF[i], b = PROF[i + 1], k = sstep(a[0], b[0], z);
    return [lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  };
  // the trunk, neck and tail: one tube skinned to the 14 bones. Its colours (vertex colours) are set by setVariant from the two
  // numbers kept per vertex: how much it is belly, and its pattern (bands on the tail, mottling)
  function bodyGeo() {
    const NR = 22, P = [], UV = [], SI = [], SW = [], BEL = [], PAT = [], idx = [];
    const zs = []; for (let z = Z0; z <= Z1 + 1e-6; z += 0.17) zs.push(z);
    const bz = BONES.map((b, i) => [b[1], i]).sort((a, b) => a[0] - b[0]);
    for (const z of zs) {
      const [wx0, hy] = prof(z), bul = 0.16 * Math.exp(-Math.pow((z - 0) / 0.7, 2)) + 0.18 * Math.exp(-Math.pow((z - 3.5) / 0.6, 2));
      let j = 0; while (j < bz.length - 1 && bz[j + 1][0] < z) j++;
      let i0, i1, w1;
      if (z <= bz[0][0]) { i0 = i1 = bz[0][1]; w1 = 0; } else if (z >= bz[bz.length - 1][0]) { i0 = i1 = bz[bz.length - 1][1]; w1 = 0; } else { i0 = bz[j][1]; i1 = bz[j + 1][1]; w1 = (z - bz[j][0]) / (bz[j + 1][0] - bz[j][0]); }
      for (let r = 0; r <= NR; r++) {
        const th = r / NR * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
        const wx = wx0 + bul * Math.pow(Math.abs(c), 3) * (s < 0.3 ? 1 : 0.6);
        let y = s >= 0 ? hy * s : hy * 0.7 * s;
        if (s > 0) y += 0.07 * Math.exp(-Math.pow((th - Math.PI / 2) / 0.2, 2)) * Math.min(1, (z - Z0) / 3);
        const n = N3(c * 2 + 3, s * 2 + 7, z * 1.3) - 0.5;
        P.push(wx * c * (1 + n * 0.05), y * (1 + n * 0.05), z);
        UV.push(r / NR * 5, (z - Z0) / 1.5);
        SI.push(i0, i1, 0, 0); SW.push(1 - w1, w1, 0, 0);
        BEL.push(sstep(-0.15, -0.75, s) * sstep(-8.5, -5, z));
        const band = z < -0.5 ? sstep(0.45, 0.62, 0.5 + 0.5 * Math.sin(z * 2.9)) * sstep(-0.2, 0.5, s) : 0;
        PAT.push(clamp(0.9 + (N3(c * 3, s * 3, z * 2.2) - 0.5) * 0.35 - band * 0.32 - Math.max(0, s) * 0.06, 0.4, 1.2));
      }
    }
    const NZ = zs.length;
    for (let k = 0; k < NZ - 1; k++) for (let r = 0; r < NR; r++) { const a = k * (NR + 1) + r, b = a + NR + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    // the tip of the tail closed
    const tip = P.length / 3; P.push(0, 0, Z0 - 0.06); UV.push(0, 0); SI.push(BONES.findIndex((b) => b[0] === 'T8'), 0, 0, 0); SW.push(1, 0, 0, 0); BEL.push(0); PAT.push(0.8);
    for (let r = 0; r < NR; r++) idx.push(tip, r + 1, r);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3));
    g.setIndex(idx); g.computeVertexNormals();
    g.userData.bel = BEL; g.userData.pat = PAT;
    return g;
  }
  // the head: a wedge with a flat jaw line, brows over the eyes, a blunt snout; the jaw hinged at its back
  const HINGE = [0, -0.06, -0.78];
  function skullGeo() {
    if (GEO.skull) return GEO.skull;
    const g = new THREE.SphereGeometry(1, 30, 20), p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const Z = z * 1.28 + 0.36, f = sstep(-0.9, 1.65, Z);
      let X = x * 0.74 * (1 - 0.4 * f), Y = y > 0 ? y * 0.62 * (1 - 0.34 * f) : y * 0.1;
      // the brows: a ridge over each eye; the nostrils' swell at the snout; the cheeks
      const br = Math.exp(-Math.pow((Z - 0.15) / 0.35, 2)) * Math.exp(-Math.pow((Math.abs(x) - 0.62) / 0.25, 2));
      if (y > 0) Y += br * 0.13;
      const ch = Math.exp(-Math.pow((Z + 0.35) / 0.45, 2)) * (y < 0.4 ? 1 : 0);
      X *= 1 + ch * 0.12 * Math.sign(x) * Math.sign(x);
      const nz = N3(x * 4 + 1, y * 4, Z * 4) - 0.5; X *= 1 + nz * 0.05; if (y > 0) Y *= 1 + nz * 0.06;
      p.setXYZ(i, X, Y, Z);
      const mouth = y < -0.2 ? 1 : 0;
      const k = mouth ? 0 : 0.92 + nz * 0.3 - br * 0.15;
      col.push(mouth ? 0.42 : k, mouth ? 0.16 : k, mouth ? 0.17 : k * 0.97);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return (GEO.skull = g);
  }
  function jawGeo() {
    if (GEO.jaw) return GEO.jaw;
    const g = new THREE.SphereGeometry(1, 26, 16), p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const Z = z * 1.22 + 0.3, f = sstep(-0.9, 1.5, Z);
      const X = x * 0.68 * (1 - 0.46 * f), Y = y > 0 ? y * 0.07 : y * 0.36 * (1 - 0.35 * f);
      const nz = N3(x * 4 + 5, y * 4, Z * 4) - 0.5;
      p.setXYZ(i, X * (1 + nz * 0.05) - HINGE[0], Y - HINGE[1], Z - HINGE[2]);
      const top = y > 0.3 ? 1 : 0, k = 0.95 + nz * 0.3, pale = y < -0.4 ? 1.15 : 1;
      col.push(top ? 0.45 : k * pale, top ? 0.17 : k * pale, top ? 0.18 : k * 0.96 * pale);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return (GEO.jaw = g);
  }
  // the teeth along the edge of a jaw (up: the upper row points down); in the jaw's own frame
  function teethGeo(upper) {
    const key = upper ? 'tU' : 'tL'; if (GEO[key]) return GEO[key];
    const cone = new THREE.ConeGeometry(0.055, 0.2, 6), L = [], r = rnd32(upper ? 3 : 4);
    for (const sx of [-1, 1]) for (let i = 0; i < 13; i++) {
      const Z = -0.45 + i * 0.15, f = sstep(-0.9, upper ? 1.65 : 1.5, Z), X = sx * (upper ? 0.74 * (1 - 0.44 * f) : 0.68 * (1 - 0.46 * f)) * 0.9;
      const s = (0.75 + r() * 0.5) * (1 - f * 0.3) * (i === 10 || i === 3 ? 1.5 : 1);
      if (upper) L.push([cone, Mt(X, -0.04, Z, Math.PI + (r() - 0.5) * 0.3, 0, sx * 0.15, s)]);
      else L.push([cone, Mt(X - HINGE[0], 0.06 - HINGE[1], Z - 0.05 - HINGE[2], (r() - 0.5) * 0.3, 0, -sx * 0.15, s * 0.9)]);
    }
    return (GEO[key] = merge(L));
  }
  // the six-sided stone plates of its back (a pillar's head in small): a slab with its edges taken off, lying flat on +y
  function plateGeo() {
    if (GEO.plate) return GEO.plate;
    const a = new THREE.CylinderGeometry(0.88, 1, 0.24, 6, 1); const b = new THREE.CylinderGeometry(1, 1.02, 0.1, 6, 1);
    const g = merge([[a, Mt(0, 0.12, 0)], [b, Mt(0, -0.03, 0)]]);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = N3(p.getX(i) * 3 + 9, p.getY(i) * 3, p.getZ(i) * 3) - 0.5; p.setY(i, p.getY(i) + n * 0.05); }
    g.computeVertexNormals();
    return (GEO.plate = g);
  }
  // a glowing hex outline (under a plate's rim, round a pillar's head)
  function hexRingGeo(r, t) { const k = 'hr' + r + '_' + t; return GEO[k] || (GEO[k] = new THREE.TorusGeometry(r, t, 4, 6).rotateX(Math.PI / 2).rotateY(Math.PI / 6)); }
  // a leg's bone: a tapering capsule along +y from 0 to L
  function limbGeo(L, r0, r1) {
    const k = 'l' + L + r0 + r1; if (GEO[k]) return GEO[k];
    const pts = []; const n = 14;
    for (let i = 0; i <= n; i++) { const t = i / n, y = t * L, r = lerp(r0, r1, t) * (1 + 0.22 * Math.sin(t * Math.PI) * (1 - t)) * Math.sin(Math.min(1, t * 5 + 0.15) * Math.PI / 2) * (t > 0.92 ? Math.cos((t - 0.92) / 0.08 * Math.PI / 2) * 0.5 + 0.5 : 1); pts.push(new THREE.Vector2(Math.max(0.02, r), y)); }
    const g = new THREE.LatheGeometry(pts, 14); g.scale(1.12, 1, 0.92);
    return (GEO[k] = g);
  }
  // a foot: the sole, five toes splayed forward (+z) with horn claws
  function footGeo(s) {
    const k = 'foot' + s; if (GEO[k]) return GEO[k];
    const L = [[new THREE.SphereGeometry(1, 14, 10), Mt(0, 0.1, 0.15, 0, 0, 0, 0.42 * s, 0.2 * s, 0.55 * s)]];
    const toe = new THREE.CapsuleGeometry(0.08 * s, 0.6 * s, 3, 8);
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.38 + (i === 0 ? -0.35 : 0), l = i === 0 ? 0.65 : i === 2 || i === 3 ? 1.1 : 0.95; L.push([toe, Mt(Math.sin(a) * 0.55 * s * l, 0.08, (0.25 + Math.cos(a) * 0.55 * l) * s, Math.PI / 2 - 0.12, 0, -a, 1, l, 1)]); }
    return (GEO[k] = merge(L));
  }
  function clawGeo(s) {
    const k = 'claw' + s; if (GEO[k]) return GEO[k];
    const c = new THREE.ConeGeometry(0.07 * s, 0.34 * s, 6), L = [];
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.38 + (i === 0 ? -0.35 : 0), l = i === 0 ? 0.65 : i === 2 || i === 3 ? 1.1 : 0.95; L.push([c, Mt(Math.sin(a) * (0.55 * l + 0.42) * s, 0.02, (0.25 + Math.cos(a) * (0.55 * l + 0.42)) * s, Math.PI / 2 + 0.5, 0, -a)]); }
    return (GEO[k] = merge(L));
  }
  // a pillar: a six-sided shaft from its foot (y 0) to its top (h), its head a wider stone over a moulding; picture in metres
  function pillarGeo(h) {
    const k = 'pil' + h; if (GEO[k]) return GEO[k];
    const sh = new THREE.CylinderGeometry(PR, PR * 1.04, h - 0.55, 6, Math.max(2, Math.round(h / 1.5)), false);
    const mo = new THREE.CylinderGeometry(PR + 0.1, PR, 0.28, 6, 1), cap = new THREE.CylinderGeometry(PR + 0.08, PR + 0.18, 0.3, 6, 1);
    const ring = new THREE.CylinderGeometry(PR * 1.05 + 0.04, PR * 1.05 + 0.04, 0.22, 6, 1);
    const g = merge([[sh, Mt(0, (h - 0.55) / 2, 0)], [mo, Mt(0, h - 0.41, 0)], [cap, Mt(0, h - 0.15, 0)], [ring, Mt(0, 0.6, 0)]]);
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = Math.abs(n.getY(i)) > 0.7;
      const w = N3(x * 0.8 + 11, y * 0.8, z * 0.8) - 0.5; if (!up) { p.setX(i, x * (1 + w * 0.04)); p.setZ(i, z * (1 + w * 0.04)); }
      uv.setXY(i, up ? x / 2.4 : (Math.atan2(x, z) + Math.PI) * PR / 2.4, up ? z / 2.4 : y / 2.4);
    }
    g.computeVertexNormals();
    return (GEO[k] = g);
  }
  // the glowing seams of a pillar: the ring under its head and three upright cracks
  function seamGeo(h) {
    const k = 'seam' + h; if (GEO[k]) return GEO[k];
    const L = [[hexRingGeo(PR + 0.03, 0.05), Mt(0, h - 0.56, 0)], [hexRingGeo(PR * 1.06, 0.05), Mt(0, 0.73, 0)]], r = rnd32(Math.round(h * 10));
    const bx = new THREE.BoxGeometry(0.07, 1, 0.05);
    for (let c = 0; c < 3; c++) {
      const face = Math.floor(r() * 6), a = face / 6 * Math.PI * 2 + Math.PI / 6, nx = Math.sin(a), nz = Math.cos(a), off = (r() - 0.5) * PR * 0.6;
      let y = 1 + r() * (h * 0.3); let x = 0;
      for (let s = 0; s < 5 && y < h - 1; s++) { const l = 0.6 + r() * 1.2, dx = (r() - 0.5) * 0.5; L.push([bx, Mt(nx * PA * 1.01 + Math.cos(a) * (off + x + dx / 2), y + l / 2, nz * PA * 1.01 - Math.sin(a) * (off + x + dx / 2), 0, a, Math.atan2(dx, l), 1, l, 1)]); x += dx; y += l; }
    }
    return (GEO[k] = merge(L));
  }
  function rockGeo() {
    if (GEO.rock) return GEO.rock;
    const g = new THREE.IcosahedronGeometry(0.6, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)), n = N3(v.x * 2 + 3, v.y * 2, v.z * 2); v.multiplyScalar(0.75 + n * 0.5); p.setXYZ(i, v.x, v.y * 0.85, v.z); }
    g.computeVertexNormals();
    return (GEO.rock = g);
  }

  // ---------------------------------------------------------------- colours of each individual (k = 0 the first; 1, 2 in a group)
  const VAR = [
    { skin: 0x8c857a, belly: 0xc2b69c, plate: 0xa09c94, eye: 0xffb040, seam: 0xc890ff, horn: 0x2a2420 }, // grey-brown granite, violet seams
    { skin: 0x5e6b56, belly: 0xa6a88a, plate: 0x7c8676, eye: 0xc8ff50, seam: 0x58e8b0 },                   // moss on green-grey stone
    { skin: 0x3b3638, belly: 0x705e58, plate: 0x4e494a, eye: 0xff4a30, seam: 0xff6a40 },                   // basalt black, ember seams
  ];
  const STONE = 0x83868c; // its colour hidden as stone (the field's pillars)
  const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();

  // ---------------------------------------------------------------- where its pillars may stand
  // the guardian's hall (76 x 76): two rings round the middle; extra's last field: whole tiles in rings round the middle one
  function slotsHall(w) {
    const c = w.arenaCenter, out = [], AD = w.arenaD || 76, W = w.W || 76;
    out.push([c.x, c.z - 3.5]);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.4; out.push([c.x + Math.cos(a) * 12.5, c.z + Math.sin(a) * 12.5]); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.15; out.push([c.x + Math.cos(a) * 22, c.z + Math.sin(a) * 21]); }
    return out.filter(([x, z]) => x > 7 && x < W - 7 && z > 7 && z < AD - 10).map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
  }
  function slotsTiles(w) {
    const ts = w.tiles; if (!ts || !ts.length) return slotsHall(w);
    const c = w.arenaCenter, ct = ts.reduce((b, t) => (Math.hypot(t.cx - c.x, t.cz - c.z) < Math.hypot(b.cx - c.x, b.cz - c.z) ? t : b), ts[0]);
    const offs = [[0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [2, 2], [-2, 2], [2, -2], [-2, -2], [0, -3], [3, 1], [-3, 1]];
    const out = [];
    for (const [i, j] of offs) { const t = ts.find((q) => q.i === ct.i + i && q.j === ct.j + j); if (t) out.push([t.cx, t.cz]); }
    return out;
  }

  // ---------------------------------------------------------------- its own hall: a floor of squares like pillar tops, stumps, braziers
  function pillarsea(w, rng, W, AD, cx, cz) {
    const P = G.Props; void rng;
    rng = new G.RNG((0xf1b9 + W * 131 + AD * 7 + Math.round(cx) * 3) >>> 0); // (its own draws: the hall's are left as they were)
    const slots = slotsHall({ arenaCenter: V(cx, 0, cz), arenaD: AD, W });
    w.fbpSlots = slots;
    for (const [x, z] of slots) w.bossPillars.push(V(x, 0, z));
    // broken stumps of pillars: low cover, never on a slot
    const free = (x, z, r) => slots.every(([sx, sz]) => Math.hypot(sx - x, sz - z) > PR + r + 2.5) && Math.hypot(x - cx, z - (AD - 6)) > 10;
    let n = 0;
    for (let t = 0; t < 60 && n < 7; t++) {
      const a = rng.range(0, Math.PI * 2), d = rng.range(7, 27), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d * 0.95;
      if (x < 8 || x > W - 8 || z < 8 || z > AD - 12 || !free(x, z, 1.4)) continue;
      P.pillarRound(w, x, z, 0, rng.range(2.6, 4.2), rng.range(0.9, 1.2), true, rng);
      n++;
    }
    for (const [x, z] of [[7, 7], [W - 7, 7], [7, AD - 13], [W - 7, AD - 13]]) P.brazier(w, x, 0, z, 1.3, true);
    for (let i = 0; i < 6; i++) { const x = rng.range(9, W - 9), z = rng.range(9, AD - 14); if (free(x, z, 0.5)) P.bones(w, x, 0.02, z, rng); }
    w.addLight(cx, 9, cz, { flame: 0, intensity: 5, range: 30, color: '#9a7ad8', emit: false, prio: 0.8, steady: true });
  }

  // ---------------------------------------------------------------- install (after every script of the page: the guardians' files
  // are later in it than this one)
  function install() {
    const BS = G.bosses, U = G.U, LG = G.LevelGen, H = LG && LG._;
    if (!BS || !BS.Boss || BS.CLS[ID]) return;
    const Pl = () => G.player;
    const { mat, mesh, smesh, joint } = BS.h;
    if (H && H.ARENA) {
      H.ARENA.pillarsea = pillarsea;
      const bst = LG.bossStyle;
      LG.bossStyle = function (bossId) { if (bossId === ID) return { facade: 'ruin', arena: 'pillarsea' }; return bst.apply(this, arguments); };
    }
    // extra's last field: its body at its own size (the owner's word for the fields' own guardians, 2026-12-18), the light kept
    if (G.BossAbyss && G.BossAbyss.SIZE) G.BossAbyss.SIZE[ID] = 1;
    const tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion(), tm = new THREE.Matrix4(), tv = V(), tv2 = V(), tv3 = V(), UP = V(0, 1, 0);
    const frameQ = (up, fwd, out) => { const y = tv.copy(up).normalize(), z = tv2.copy(fwd).addScaledVector(y, -fwd.dot(y)); if (z.lengthSq() < 1e-6) z.set(0, 0, 1).addScaledVector(y, -y.z); z.normalize(); const x = tv3.crossVectors(y, z); tm.makeBasis(x, y, z); return out.setFromRotationMatrix(tm); };
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    // ================================================================ the guardian
    class Monitor extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.S = { radius: 2.6 };
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = NUM.phase;
        this.bloodColor = 0x3a2a22;
        this.tempo = BS.tempo ? BS.tempo() : 1;
        this.mbN = BS._mbN || 1;
        this.var = VAR[0]; this.vk = -1;
        // where it is: bp its anchor on the surface it holds (under its belly), up that surface's normal, fwd its heading on it
        this.bp = this.pos.clone(); this.bp.y = 0; this.up = V(0, 1, 0); this.fwd = V(0, 0, -1); this.yaw = Math.PI;
        this.q = new THREE.Quaternion(); this.qv = new THREE.Quaternion(); frameQ(this.up, this.fwd, this.q); this.qv.copy(this.q);
        this.mode = 'floor'; this.pil = null; this.state = 'intro'; this.introT = 0;
        // its pose (targets pz, worked to pv)
        this.pz = { rear: 0, flat: 0, mouth: 0, coil: 0, wheel: 0, plates: 0, lift: 0, roll: 0, curl: 0, look: 1, crouch: 0, sac: 0, camo: 1, legs: 1, tuck: 0, low: 0 };
        this.pv = Object.assign({}, this.pz);
        this.gait = 0; this.gA = 0; this.spd = 0; this.side = 1; this.sideT = 4; this.wallT = 0; this.prefD = 12;
        this.last = null; this.dmgWin = []; this.flinchCd = 0; this.revealT = 0; this.stunT = 0; this.lookAt = V();
        this.objs = { rocks: [] };
        this.build();
        const J = this.J;
        // the body: trunk, neck, tail, legs and the head (a head hit); then its weak places, then its tongue
        const bone = (n) => J.bones[BONES.findIndex((b) => b[0] === n)];
        const hw = [
          { n: bone('B2'), r: 1.3 }, { n: bone('B1'), r: 1.25 }, { n: bone('B0'), r: 1.15 }, { n: bone('B3'), r: 1.15 }, { n: bone('B4'), r: 0.85 }, { n: bone('B5'), r: 0.75 },
          { n: bone('T1'), r: 0.92 }, { n: bone('T2'), r: 0.8 }, { n: bone('T3'), r: 0.66 }, { n: bone('T4'), r: 0.55 }, { n: bone('T5'), r: 0.45 }, { n: bone('T6'), r: 0.38 }, { n: bone('T7'), r: 0.3 },
          { n: J.head, r: 0.72, part: 'head', o: V(0, 0.12, 0.25) }, { n: J.head, r: 0.48, part: 'head', o: V(0, 0.05, 1.15) }, { n: J.jaw, r: 0.42, part: 'head', o: V(0, -0.2, 1.0) },
        ];
        for (const L of J.legs) { hw.push({ n: L.up, r: L.r0 + 0.12, o: V(0, L.a * 0.5, 0) }, { n: L.lo, r: L.r1 + 0.12, o: V(0, L.b * 0.5, 0) }); }
        this.main = this.part({ name: def.name, blood: this.bloodColor, radius: 2.6, height: 3, hitW: hw.map((h) => Object.assign({ part: 'body' }, h, { r: h.r * K })) });
        this.main.noFalloff = true;
        this.main.isInvuln = () => this.state === 'intro';
        this.main.dmgMul = () => this.mulNow() * (this.act && this.act.k === 'spin' && this.act.s && !this.act.dz && this.pv.plates > 0.8 ? 0.6 : 1); // (its plates up as it spins: its back turns shots)
        this.weak = this.part({ name: def.name, blood: this.bloodColor, radius: 1, height: 1, hitW: [
          { n: bone('B2'), r: 0.82 * K, part: 'body', o: V(0, -0.78, 0) }, { n: bone('B1'), r: 0.78 * K, part: 'body', o: V(0, -0.76, 0) }, { n: bone('B3'), r: 0.7 * K, part: 'body', o: V(0, -0.7, 0) },
          { n: bone('T1'), r: 0.62 * K, part: 'body', o: V(0, 0.62, 0.1) },
          { n: J.head, r: 0.01, part: 'head', o: V(0, -0.18, 0.55) },
        ] });
        this.weak.noFalloff = true;
        this.weak.isInvuln = () => this.state === 'intro';
        this.weak.dmgMul = () => this.mulNow() * NUM.weakMul;
        // the tongue: a part of its own while it is out (shot into, it lets go; what it takes goes on to the guardian in full)
        const boss = this;
        this.tongueHp = 1;
        this.tg = this.part({ name: def.name, shared: false, blood: 0x5a1010, radius: 0.4, height: 0.5, hitW: J.tongue.map((n) => ({ n, r: 0.38, part: 'body', o: V(0, 0, 0.45) })) });
        Object.defineProperty(this.tg, 'maxHp', { configurable: true, get: () => boss.maxHp * NUM.tongueK });
        Object.defineProperty(this.tg, 'hp', { configurable: true, get: () => boss.tongueHp * boss.maxHp * NUM.tongueK, set: (v) => {
          const mx = boss.maxHp * NUM.tongueK, cur = boss.tongueHp * mx; boss.tongueHp = clamp(v / (mx || 1), 0, 1);
          const d = cur - boss.tongueHp * mx; if (d > 0) boss.tongueHurt(d);
        } });
        this.tg.noFalloff = true; this.tg.alive = false;
        if (G.Elem && G.Elem.BOSS && !G.Elem.BOSS[ID]) G.Elem.BOSS[ID] = ['earth', 'ice'];
        this.setVariant(0);
        this.showPose();
      }
      // damage taken now: found while hidden, dazed
      mulNow() { return (this.revealT > 0 ? NUM.revealMul : 1) * (this.stunT > 0 ? NUM.stunMul : 1); }
      phaseText() { return ''; }
      rate() { const cap = [1.05, 1.12, 1.2, 1.3][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.tempo * (this.phase === 3 ? 1.16 : this.phase === 2 ? 1.08 : 1), cap); }
      atkRate() { return this.rate(); }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src, pos, elem || 'earth'); }
      // a blow that throws you: never far over extra's falling floor
      knock(dir, h, v) { const P = Pl(), k = this.world.tiles ? Math.min(h, 7) : h; P.vel.x += dir.x * k; P.vel.z += dir.z * k; P.vel.y = Math.max(P.vel.y, v); }
      // ---------------------------------------------------------------- the body
      build() {
        const r = this.root, J = (this.J = {}), T = scaleTex(), RT = rockTex();
        const skin = (this.mSkin = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: T ? 1 : 0.8, metalness: 0, emissive: 0x000000 }));
        if (T) { skin.map = T.map; skin.normalMap = T.normalMap; skin.roughnessMap = T.orm; skin.normalScale = new THREE.Vector2(1.4, 1.4); skin.userData.uvk = 1; }
        const skinP = (this.mSkinP = skin.clone()); skinP.vertexColors = false; skinP.color.setHex(0xffffff);
        const plateM = (this.mPlate = mat('#a09c94', { roughness: 0.92 }));
        if (RT) { plateM.map = RT.map; plateM.normalMap = RT.normalMap; plateM.roughnessMap = RT.orm; plateM.userData.uvk = 1; }
        this.mHorn = mat('#2a2420', { roughness: 0.45, metalness: 0.1 });
        this.mTooth = mat('#d8ccb0', { roughness: 0.4 });
        this.mEye = mat('#000', { emissive: 0xffb040, emissiveIntensity: 0.9, emissiveMap: irisTex(), roughness: 0.15 });
        this.mGlow = new THREE.MeshBasicMaterial({ color: 0xc890ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
        this.mThroat = mat('#5a2020', { emissive: 0xff7a30, emissiveIntensity: 0, roughness: 0.5 });
        this.mFlesh = mat('#3e1418', { roughness: 0.62, emissive: 0x120202 });
        this.mSac = mat('#b8ab94', { roughness: 0.75, emissive: 0xff6a20, emissiveIntensity: 0 });
        // root (fixed) -> body (its anchor, its frame) -> tilt (rearing, rolling: about the hips) -> the skinned trunk and its bones
        J.body = joint(r); J.body.scale.setScalar(K); J.tilt = joint(J.body);
        const geo = (this.gBody = bodyGeo());
        const bones = []; const byName = {};
        for (const [n, z] of BONES) { const b = new THREE.Bone(); b.name = n; byName[n] = b; bones.push(b); b.userData.z = z; }
        // the chains: B0 the root of both, the trunk forward to B5, the tail back to T8
        const chain = (names) => { for (let i = 1; i < names.length; i++) { const a = byName[names[i - 1]], b = byName[names[i]]; a.add(b); b.position.z = b.userData.z - a.userData.z; } };
        chain(['B0', 'B1', 'B2', 'B3', 'B4', 'B5']); chain(['B0', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8']);
        const sk = new THREE.SkinnedMesh(geo, skin); sk.add(byName.B0); sk.updateMatrixWorld(true); sk.bind(new THREE.Skeleton(bones));
        sk.frustumCulled = false; sk.castShadow = true; sk.receiveShadow = true; J.tilt.add(sk);
        J.skin = sk; J.bones = bones; J.by = byName;
        // the plates down its back: lying overlapped like shingles; they stand up in its last phase (a joint each, at its front edge)
        J.plates = []; const rr = rnd32(7);
        const plates = [['B0', -0.3, 0.62], ['B0', 0.4, 0.66], ['B1', 0.0, 0.72], ['B1', 0.6, 0.72], ['B2', 0.0, 0.74], ['B2', 0.6, 0.7], ['B3', 0.0, 0.66], ['B3', 0.55, 0.56], ['B4', 0.2, 0.46], ['B5', 0.15, 0.38],
          ['T1', 0.3, 0.56], ['T2', 0.3, 0.5], ['T2', -0.35, 0.46], ['T3', 0.0, 0.42], ['T4', 0.0, 0.36], ['T5', 0.0, 0.3], ['T6', 0.0, 0.25], ['T7', 0.0, 0.2]];
        const ring = hexRingGeo(0.95, 0.06);
        const rows = [];
        for (const [bn, dz, s] of plates) { rows.push([bn, dz, s, 0]); if (s > 0.3) for (const sx of [-1, 1]) rows.push([bn, dz + 0.3, s * 0.62, sx]); }
        for (const [bn, dz, s, sx] of rows) {
          const b = byName[bn], z = b.userData.z + dz, [wx, hy] = prof(z), side = (rr() - 0.5) * 0.1 + sx * wx * 0.55, ay = sx ? -0.18 * (1 - 0.55 * 0.55) : 0;
          const pj = joint(b, side, hy * (sx ? 0.86 : 1) + 0.02 + ay, dz + s * 0.55); pj.rotation.set(0.16 + rr() * 0.08, (rr() - 0.5) * 0.2, side * 0.5 - sx * 0.45);
          const pm = mesh(pj, plateGeo(), plateM, s, s * (0.9 + rr() * 0.3), s * 1.05, 0, 0, -s * 0.8);
          const gl = mesh(pj, ring, this.mGlow, s, s, s, 0, -0.02, -s * 0.8); gl.castShadow = false;
          J.plates.push({ j: pj, m: pm, rx: pj.rotation.x, ry: pj.rotation.y, s, b, dz });
        }
        // the root of the tail: plates missing over an old wound, cracked scales glowing (a weak place)
        { const b = byName.T1; const [, hy] = prof(-1.2); for (let i = 0; i < 4; i++) { const m = mesh(b, new THREE.BoxGeometry(0.05, 0.03, 0.5 + i * 0.1), this.mGlow, 1, 1, 1, (i - 1.5) * 0.18, hy + 0.06, 0.1 + (i % 2) * 0.12, 0, (i - 1.5) * 0.4, 0); m.castShadow = false; } }
        // the neck's frill of spiny scales
        { const c = new THREE.ConeGeometry(0.12, 0.5, 5); for (const [bn, n] of [['B4', 5], ['B5', 4]]) { const b = byName[bn], [wx, hy] = prof(b.userData.z); for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * 2.6; smesh(b, c, this.mHorn, 1, 1, 1, Math.sin(a) * wx * 0.95, Math.cos(a) * hy * 0.95 + 0.05, -0.2, -0.9, 0, -a * 0.9); } } }
        // ---- the head (on the end of the neck)
        J.head = joint(byName.B5, 0, 0.05, 0.75); J.head.scale.setScalar(1.22);
        mesh(J.head, skullGeo(), this.mSkinHead = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: T ? 1 : 0.8, map: T ? T.map : null, normalMap: T ? T.normalMap : null, roughnessMap: T ? T.orm : null }), 1, 1, 1);
        if (T) this.mSkinHead.userData.uvk = 1;
        smesh(J.head, teethGeo(true), this.mTooth, 1, 1, 1);
        J.jaw = joint(J.head, HINGE[0], HINGE[1], HINGE[2]);
        mesh(J.jaw, jawGeo(), this.mSkinHead, 1, 1, 1);
        smesh(J.jaw, teethGeo(false), this.mTooth, 1, 1, 1);
        // the mouth's inside and the glow deep in the throat (stones are spat from it)
        J.maw = mesh(J.jaw, new THREE.SphereGeometry(1, 16, 10), this.mFlesh, 0.4, 0.1, 0.85, -HINGE[0], 0.04 - HINGE[1], 0.3 - HINGE[2]);
        J.throatG = mesh(J.head, new THREE.SphereGeometry(0.3, 12, 8), this.mThroat, 1, 0.7, 1, 0, -0.12, -0.45); J.throatG.castShadow = false;
        // the throat sac under the jaw (swells before it spits)
        J.sac = mesh(J.jaw, new THREE.SphereGeometry(1, 16, 12), this.mSac, 0.42, 0.3, 0.62, 0, -0.26 - HINGE[1], 0.2 - HINGE[2]);
        // the eyes: a ball in a socket, the gold iris with its slit, two lids
        J.eyes = [];
        for (const sx of [-1, 1]) {
          const so = joint(J.head, sx * 0.5, 0.3, 0.12); so.rotation.set(0, sx * 1.05, 0);
          const ball = mesh(so, new THREE.SphereGeometry(0.17, 18, 12), mat('#1a1410', { roughness: 0.1, metalness: 0.2 }), 1, 1, 1);
          const iris = mesh(so, new THREE.CircleGeometry(0.13, 20), this.mEye, 1, 1, 1, 0, 0, 0.168); iris.castShadow = false; void ball;
          const lu = joint(so), ll = joint(so);
          const lidG = new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
          mesh(lu, lidG, this.mSkinP, 1, 1, 1.05); mesh(ll, lidG, this.mSkinP, 1, 0.85, 1.05, 0, 0, 0, Math.PI, 0, 0);
          const glint = mesh(so, new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }), 1, 1, 1, 0, 0, 0.1); glint.visible = false; glint.castShadow = false;
          J.eyes.push({ so, lu, ll, glint, sx });
        }
        // nostrils, the spines at the back of the skull, the scales over the brows
        for (const sx of [-1, 1]) smesh(J.head, new THREE.SphereGeometry(0.04, 8, 6), mat('#0a0806'), 1.3, 0.6, 1, sx * 0.17, 0.2, 1.52);
        { const c = new THREE.ConeGeometry(0.1, 0.55, 5); for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.42; smesh(J.head, c, this.mHorn, 1, 1, 1, Math.sin(a) * 0.5, 0.38 - Math.abs(a) * 0.12, -0.55, -1.25, 0, -a * 0.6); } }
        { const c = new THREE.ConeGeometry(0.07, 0.24, 5); for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) smesh(J.head, c, this.mHorn, 1, 1, 1, sx * (0.52 - i * 0.04), 0.4, -0.05 + i * 0.18, -1.1, 0, sx * 0.5); }
        // ---- the tongue: segments laid out along a line from the mouth (a node each), a fork at its tip
        J.tongue = [];
        const tm2 = mat('#7a2a34', { roughness: 0.3, emissive: 0x200408 }), tseg = new THREE.CapsuleGeometry(0.1, 0.8, 3, 8).rotateX(Math.PI / 2).translate(0, 0, 0.45);
        for (let i = 0; i < 16; i++) { const j = joint(r); mesh(j, tseg, tm2, 1, 1, 1); j.visible = false; J.tongue.push(j); }
        { const tip = J.tongue[15], f = new THREE.ConeGeometry(0.06, 0.5, 6).rotateX(Math.PI / 2); for (const sx of [-1, 1]) smesh(tip, f, tm2, 1, 1, 1, sx * 0.1, 0, 1.0, 0, sx * 0.3, 0); }
        // ---- the legs: each a joint per bone under the root, set every frame by its reach (see legs())
        J.legs = [];
        const LEG = [['FL', 'B3', 1, 0.95, 0.1, 1.75, 1.6, 0.4, 0.3], ['FR', 'B3', -1, 0.95, 0.1, 1.75, 1.6, 0.4, 0.3], ['BL', 'B0', 1, 0.95, -0.15, 1.95, 1.75, 0.5, 0.34], ['BR', 'B0', -1, 0.95, -0.15, 1.95, 1.75, 0.5, 0.34]];
        for (const [n, bn, s, hx, hz, a, b, r0, r1] of LEG) {
          const front = n[0] === 'F';
          const up = joint(r), lo = joint(r), ft = joint(r);
          mesh(up, limbGeo(a, r0, r0 * 0.75), this.mSkinP, 1, 1, 1);
          mesh(lo, limbGeo(b, r1, r1 * 0.65), this.mSkinP, 1, 1, 1);
          mesh(ft, footGeo(front ? 1 : 1.12), this.mSkinP, 1, 1, 1);
          smesh(ft, clawGeo(front ? 1 : 1.12), this.mHorn, 1, 1, 1);
          // a shoulder's knob of plated scales
          smesh(up, plateGeo(), plateM, r0 * 0.7, r0 * 0.5, r0 * 0.7, 0, 0.25, 0, 0, 0, Math.PI / 2);
          J.legs.push({ n, bone: byName[bn], s, hip: V(s * hx, -0.25, hz), a, b, r0, r1, up, lo, ft, front, off: n === 'FL' || n === 'BR' ? 0 : 0.5 });
          for (const j of [up, lo, ft]) j.scale.setScalar(K);
        }
        // ---- what it makes: the stones it spits and drops; its pillars (made with the hall's stone)
        const stoneM = this.world.mats && this.world.mats.block ? this.world.mats.block : plateM;
        for (let i = 0; i < 10; i++) { const m = mesh(r, rockGeo(), plateM, 1, 1, 1); m.visible = false; this.objs.rocks.push({ m, live: false, v: V(), t: 0, T: V(), ft: 1, tele: null, kind: 'spit', r: 2.2, delay: 0 }); }
        this.pillars = [];
        for (let i = 0; i < 8; i++) {
          const h = [14, 12, 13, 11.5, 15, 12.5, 13.5, 14.5][i], g = joint(r), body = joint(g), fl = joint(g);
          const pm = mesh(body, pillarGeo(h), stoneM, 1, 1, 1); pm.receiveShadow = true;
          const sm = new THREE.MeshBasicMaterial({ color: 0xc890ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
          const sg = mesh(body, seamGeo(h), sm, 1, 1, 1); sg.castShadow = false;
          g.visible = false; fl.position.set(0, -1, h);
          this.pillars.push({ i, h, g, body, fl, sm, st: 'off', t: 0, x: 0, z: 0, slot: -1, dir: -1, y: -h - 1, tilt: 0, glow: 0, cols: null, lieT: 0 });
        }
        // the state flags (kept on nodes so a guest reads them): st.x its stone colour, st.y the glow of its throat, st.z the glow of its plates
        J.st = joint(r);
      }
      // ---------------------------------------------------------------- colours of one of a group (0 the first)
      setVariant(k) {
        const v = VAR[k % VAR.length] || VAR[0]; this.var = v; this.vk = k;
        this.mSkinP.color.setHex(v.skin); this.mSkinHead.color.setHex(v.skin); this.mPlate.color.setHex(v.plate).multiplyScalar(0.6); this.mSac.color.setHex(v.belly); this.mEye.emissive.setHex(v.eye); this.mHorn.color.setHex(v.horn || 0x2a2420);
        this.mGlow.color.setHex(v.seam); for (const p of this.pillars || []) p.sm.color.setHex(v.seam);
        this.colK = -1; this.camK = -1;
      }
      // the hide's colours: its own (skin, belly, pattern), toward the pillars' stone as it hides (camo 0..1)
      recolor(camo) {
        const v = this.var, g = this.gBody, c = g.attributes.color, bel = g.userData.bel, pat = g.userData.pat, st = new THREE.Color(STONE);
        const sk = tmpC.setHex(v.skin).lerp(st, camo), be = tmpC2.setHex(v.belly).lerp(st, camo * 0.9);
        for (let i = 0; i < c.count; i++) { const b = bel[i], p = lerp(pat[i], 1, camo * 0.6); c.setXYZ(i, lerp(sk.r, be.r, b) * p, lerp(sk.g, be.g, b) * p, lerp(sk.b, be.b, b) * p); }
        c.needsUpdate = true;
      }
      groupLook() { const i = this.mbI | 0; if (this.vk !== i) this.setVariant(i); }
      // its colour now: its own or the stone of the pillars (hidden), the glow of its plates and its throat (from the flags: a guest too)
      paint() {
        const st = this.J.st.position, camo = clamp(st.x, 0, 1), k = Math.round(camo * 40) + Math.round(st.z * 20) * 100;
        if (k !== this.colK) {
          this.colK = k;
          if (Math.round(camo * 40) !== this.camK) { this.camK = Math.round(camo * 40); this.recolor(camo); }
          const sk = tmpC.setHex(this.var.skin).lerp(tmpC2.setHex(STONE), camo);
          this.mSkinP.color.copy(sk); this.mSkinHead.color.copy(sk);
          this.mPlate.color.setHex(this.var.plate).multiplyScalar(0.6).lerp(tmpC2.setHex(STONE), camo * 0.8); this.mSac.color.setHex(this.var.belly).lerp(tmpC2.setHex(STONE), camo);
          this.mGlow.opacity = clamp(st.z, 0, 1) * (1 - camo * 0.9);
          this.mEye.emissiveIntensity = 0.9 * (1 - camo * 0.6);
          if (this.aby) this.sink();
        }
        this.mThroat.emissiveIntensity = clamp(st.y, 0, 1) * 2.2; this.mSac.emissiveIntensity = clamp(st.y, 0, 1) * 0.9;
      }
      // extra's last field (bossabyss.js darkens what it wears once; the colours it sets itself again are sunk the same way here)
      sink() {
        const A = G.BossAbyss, D = (A && A.DARK) || 0.7, LM = (A && A.LUM_MAX) || 0.12;
        for (const m of [this.mSkinP, this.mSkinHead, this.mPlate, this.mHorn, this.mSac]) {
          const c = m.color, l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; c.lerp(tmpC2.setRGB(l, l, l), 0.6).multiplyScalar(D);
          const l2 = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; if (l2 > LM) c.multiplyScalar(LM / l2); c.b *= 1.06; c.r *= 0.97;
        }
        this.mThroat.emissive.setHex(0xff7a30); this.mSac.emissive.setHex(0xff6a20); this.mEye.emissiveIntensity *= 1.3;
      }
      // ---------------------------------------------------------------- floor and pillars
      floorY(x, z) {
        const w = this.world;
        if (w.tiles && w.tiles.length && BS.terrain && BS.terrain.at) { const t = BS.terrain.at(x, z); return t && t.state === 'up' ? 0 : null; }
        if (x < 1 || z < 1 || x > (w.W || 76) - 1 || z > (w.arenaD || w.D || 76) - 1) return null;
        return 0;
      }
      floorOK(x, z, r) { r = r || 0; return this.floorY(x, z) != null && (!r || (this.floorY(x + r, z) != null && this.floorY(x - r, z) != null && this.floorY(x, z + r) != null && this.floorY(x, z - r) != null)); }
      inHall(x, z, m) { const w = this.world; m = m || 3; return x > m && z > m && x < (w.W || 76) - m && z < (w.arenaD || 76) - m - 3; }
      // the pillar slots it may use (a group shares them out)
      mySlots() {
        if (this.slots) return this.slots;
        const w = this.world, all = w.tiles && w.tiles.length ? slotsTiles(w) : w.fbpSlots || slotsHall(w), n = Math.max(1, this.mbN), k = (this.mbI | 0) % n;
        return (this.slots = all.filter((s, i) => i % n === k));
      }
      // ---- its pillars: st off -> rise -> up -> (crack -> fall -> lie) -> sink -> off; drop (its floor gone under it). Host only;
      // the nodes it leaves (g: where, how far down, its tilt; fl: glow, direction, height) are what every machine reads
      raise(p, slot, quick) {
        const [x, z] = this.mySlots()[slot];
        p.slot = slot; p.x = x; p.z = z; p.st = 'rise'; p.t = quick ? 0.6 : 0; p.dir = -1; p.tilt = 0; p.glow = 0.7;
        if (!this._pup) { G.sfx.stoneGrind && G.sfx.stoneGrind(V(x, 0, z), 0.6); G.fx.dust(V(x, 0.2, z), V(0, 1, 0), 0x6a6470, 10); G.fx.ring(V(x, 0.06, z), PR + 1.2, TELE, 0.6); }
      }
      freeSlot(avoid) {
        const S = this.mySlots(), P = Pl(), used = new Set(this.pillars.filter((p) => p.st !== 'off').map((p) => p.slot));
        const ok = S.map((s, i) => i).filter((i) => !used.has(i) && i !== avoid && this.floorOK(S[i][0], S[i][1], PR + 0.5) && Math.hypot(S[i][0] - P.pos.x, S[i][1] - P.pos.z) > PR + 2.5
          && (BS.all ? BS.all() : [this]).every((b) => !b || b.dead || !b.bp || Math.hypot(S[i][0] - b.bp.x, S[i][1] - b.bp.z) > PR + 3));
        return ok.length ? ok[Math.floor(Math.random() * ok.length)] : -1;
      }
      standing() { return this.pillars.filter((p) => p.st === 'up'); }
      want() { return Math.min(this.mySlots().length - 1, NUM.pillars[clamp(this.mbN, 1, 3) - 1] + (this.phase >= 2 ? 1 : 0)); }
      tickPillars(dt) {
        const rt = dt;
        for (const p of this.pillars) {
          p.t += rt;
          if (p.st === 'rise') { const k = sstep(0, 2.0, p.t); p.y = lerp(-p.h - 0.6, 0, k); if (p.t >= 2.0) { p.st = 'up'; p.t = 0; p.y = 0; } p.glow = 0.8 * (1 - k) + 0.1; }
          else if (p.st === 'up') { p.glow = Math.max(0, p.glow - dt * 0.6); }
          else if (p.st === 'crack') { p.glow = 0.4 + 0.6 * Math.min(1, p.t / (p.crackT || 1)); }
          else if (p.st === 'fall') {
            const k = Math.min(1, p.t / 0.8); p.tilt = Math.PI / 2 * k * k; p.y = -LIE_SINK * sstep(0.75, 1, k);
            if (k >= 1 && !p.landed) { p.landed = true; this.pillarLanded(p); }
            if (p.t >= 1.0) { p.st = 'lie'; p.t = 0; }
            p.glow = Math.max(0, 1 - p.t);
          }
          else if (p.st === 'lie') { p.tilt = Math.PI / 2; p.y = -LIE_SINK; if (p.t > NUM.lieT) { p.st = 'sink'; p.t = 0; p.y0 = p.y; } }
          else if (p.st === 'sink' || p.st === 'drop') { const T = p.st === 'drop' ? 0.9 : 1.6; p.y = (p.y0 ?? p.y) - (p.h + 1) * sstep(0, T, p.t); p.glow = 0.3 * (1 - p.t / T); if (p.t >= T) { p.st = 'off'; p.slot = -1; p.y = -p.h - 1; p.tilt = 0; p.dir = -1; p.landed = false; } }
          // its floor gone (extra's last field): it goes down with its tile
          if ((p.st === 'up' || p.st === 'rise' || p.st === 'crack' || p.st === 'lie') && this.floorY(p.x, p.z) == null) { p.st = 'drop'; p.t = 0; p.y0 = p.y; if (this.pil === p) this.leaveWall(); }
        }
        // keep its number standing
        if (this.state !== 'intro' && !this.dead && (this.riseT = (this.riseT || 0) - dt) <= 0) {
          this.riseT = 3.5;
          const up = this.pillars.filter((p) => p.st === 'up' || p.st === 'rise' || p.st === 'crack').length;
          if (up < this.want()) { const p = this.pillars.find((q) => q.st === 'off'), s = p && this.freeSlot(); if (p && s >= 0) this.raise(p, s); }
        }
      }
      // a pillar's nodes from its state (host), its colliders from its nodes (every machine)
      putPillars() {
        for (const p of this.pillars) {
          const g = p.g; g.visible = p.st !== 'off';
          if (!g.visible) { g.position.set(0, -50, 0); continue; }
          const d = p.dir >= 0 ? DIRS[p.dir] : [0, 0], b = this.root.worldToLocal(tv.set(p.x, 0, p.z));
          g.position.set(b.x + d[0] * PA, p.y, b.z + d[1] * PA);
          g.quaternion.setFromAxisAngle(tv2.set(d[1], 0, -d[0]), p.tilt); if (p.dir < 0) g.quaternion.identity();
          p.body.position.set(-d[0] * PA, 0, -d[1] * PA);
          if (p.st === 'crack') p.body.position.x += Math.sin(this.t * 55) * 0.05 * Math.min(1, p.t);
          p.fl.position.set(p.glow, p.dir, p.h);
        }
      }
      colsOf(x, z, h) {
        const w = this.world, M = w._fbpCols || (w._fbpCols = new Map()), key = x.toFixed(1) + ',' + z.toFixed(1) + ',' + h;
        let c = M.get(key);
        if (!c) {
          c = { up: w.addCollider(x - PA, -6, z - PR * 0.9, x + PA, 0.1, z + PR * 0.9, { surf: 'stone' }), lie: [] };
          c.up.fbp = true; c.up.alive = false;
          for (let d = 0; d < 4; d++) { const [dx, dz] = DIRS[d], L = h; const x0 = x + dx * PA, z0 = z + dz * PA, x1 = x0 + dx * L, z1 = z0 + dz * L;
            const col = w.addCollider(Math.min(x0, x1) - (dx ? 0 : PA), -4, Math.min(z0, z1) - (dz ? 0 : PA), Math.max(x0, x1) + (dx ? 0 : PA), 1.35, Math.max(z0, z1) + (dz ? 0 : PA), { surf: 'stone' });
            col.fbp = true; col.alive = false; c.lie.push(col); }
          M.set(key, c);
        }
        return c;
      }
      syncCols() {
        const P = Pl();
        for (const p of this.pillars) {
          const g = p.g, fl = p.fl.position, on = g.visible && g.position.y > -40;
          let up = false, lie = -1, top = 0, bx = 0, bz = 0, h = fl.z;
          if (on) {
            const dir = Math.round(fl.y), d = dir >= 0 && dir < 4 ? DIRS[dir] : [0, 0];
            const w0 = this.root.localToWorld(tv.set(g.position.x - d[0] * PA, 0, g.position.z - d[1] * PA));
            bx = w0.x; bz = w0.z;
            const tilt = 2 * Math.acos(clamp(Math.abs(g.quaternion.w), 0, 1));
            if (tilt < 0.05) { up = true; top = h + g.position.y; } else if (tilt > 1.5 && dir >= 0) { lie = dir; top = g.position.y; }
            // the seams' glow
            p.sm.opacity = clamp(fl.x, 0, 1) * 0.9;
          }
          const c = on ? this.colsOf(Math.round(bx * 10) / 10, Math.round(bz * 10) / 10, h) : null;
          if (p.cols && p.cols !== c) { p.cols.up.alive = false; for (const q of p.cols.lie) q.alive = false; }
          p.cols = c;
          if (!c) continue;
          const y0 = c.up.y1;
          c.up.alive = up && top > 0.25; if (up) c.up.y1 = Math.max(0.1, top);
          // a pillar coming up lifts whoever is over it as its top passes their feet (as the field's pillars do)
          if (up && c.up.alive && top > y0 && P && !P.dead && P.pos.x + P.hw > c.up.x0 && P.pos.x - P.hw < c.up.x1 && P.pos.z + P.hw > c.up.z0 && P.pos.z - P.hw < c.up.z1 && P.pos.y < top && P.pos.y > y0 - 0.4) { P.pos.y = top; P.vel.y = Math.max(P.vel.y, 0); }
          for (let d = 0; d < 4; d++) { const q = c.lie[d]; q.alive = lie === d; if (lie === d) q.y1 = top + PA * 2; }
        }
      }
      // where it clings to a pillar: the face nearest the way to `toward`, at height y
      wallSpot(p, toward, y) {
        const a0 = Math.atan2(toward.x - p.x, toward.z - p.z), a = Math.round((a0 - Math.PI / 6) / (Math.PI / 3)) * (Math.PI / 3) + Math.PI / 6;
        const n = V(Math.sin(a), 0, Math.cos(a));
        return { n, bp: V(p.x + n.x * PA, y, p.z + n.z * PA) };
      }
      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt;
        if (!this.o) this.begin();
        this.root.position.copy(this.o); // (extra's last field moves its root to keep it on the floor: its own anchor does that here)
        // (moved from outside since the last frame - a group eased apart, extra's last field putting it back on whole floor: its anchor too)
        if (this._posW && !this.lp && (this.pos.x !== this._posW.x || this.pos.z !== this._posW.z)) { this.bp.x += this.pos.x - this._posW.x; this.bp.z += this.pos.z - this._posW.z; }
        if (this.flinchCd > 0) this.flinchCd -= dt;
        if (this.revealT > 0) this.revealT -= dt;
        if (this.stunT > 0) this.stunT -= dt;
        this.groupLook();
        const rt = this.rate();
        if (this.state === 'intro') this.tickIntro(dt);
        else {
          this.watch();
          if (this.lp) this.tickLeap(dt * rt);
          if (this.state === 'flinch') { this.flinchT -= dt; if (this.flinchT <= 0) { this.state = 'fight'; this.cd = Math.max(this.cd, 0.8); } }
          else {
            this.cd -= dt * rt;
            if (this.act) {
              const a = this.act; a.t += dt * rt;
              G.fx.teleK = rt;
              let done = true;
              try { const fn = this['a_' + a.k]; done = !fn || fn.call(this, a, dt * rt); } catch (e) { console.error(e); done = true; } finally { G.fx.teleK = 1; }
              if (done && this.act === a) this.end();
            } else if (!this.lp) { this.drift(dt); if (this.cd <= 0 && !(this.graceT > 0)) this.choose(); }
            if (this.graceT > 0) this.graceT -= dt;
          }
        }
        this.tickPillars(dt);
        this.tickRocks(dt * rt);
        this.pose(dt);
        this.vis(dt);
        this.putPillars();
        this.syncCols();
        this.pos.set(this.bp.x, 0, this.bp.z); (this._posW || (this._posW = V())).copy(this.pos);
        this.updateHits();
        this.bar();
      }
      // a guest's copy: its pose comes from the host; its colours, its pillars' colliders and its tongue are read off the nodes
      puppetTick(dt) {
        this._pup = true; this.t += dt; this.groupLook();
        this.root.updateMatrixWorld(true);
        this.vis(dt); this.syncCols();
        this.tg.alive = this.J.tongue[0].visible;
      }
      // first frame in the hall: its anchor fixed, the pillar it sleeps on raised under it
      begin() {
        this.o = this.root.position.clone();
        const S = this.mySlots(), c = this.bp;
        let best = 0, bd = 1e9; S.forEach(([x, z], i) => { const d = Math.hypot(x - c.x, z - c.z); if (d < bd && this.floorOK(x, z, PR)) { bd = d; best = i; } });
        const p = this.pillars[0];
        if (S.length) { this.raise(p, best, false); p.y = -p.h - 0.6; this.homeP = p; }
        this.state = 'intro'; this.introT = 0;
      }
      updateHits() {
        this.root.updateMatrixWorld(true);
        // the inside of the mouth: a target only while it is open (its jaw's turn says so on every machine)
        const open = this.J.jaw.rotation.x; this.weak.hitW[4].r = open > 0.32 ? 0.48 * K : 0.01;
        for (const p of this.parts) {
          for (const h of p.hitW) if (h.n) h.w.copy(h.o).applyMatrix4(h.n.matrixWorld);
          if (p.hitW.length) { p.centerRef.copy(p.hitW[0].w); p.pos.copy(p.hitW[0].w); p.pos.y -= p.height * 0.5; }
        }
      }
      // ---------------------------------------------------------------- health: phases, flinches
      watch() {
        const f = this.hp / this.maxHp;
        if (this.phase === 1 && f <= NUM.phase[0]) this.phaseUp(2);
        else if (this.phase === 2 && f <= NUM.phase[1]) this.phaseUp(3);
        const now = this.t; this.dmgWin = this.dmgWin.filter((q) => now - q[0] < 1.2);
        if (this._hp0 != null && this.hp < this._hp0) {
          this.dmgWin.push([now, this._hp0 - this.hp]);
          // found while it hides
          if (this.act && this.act.k === 'camo' && this.act.hidden && !this.act.found) this.found(this.act);
        }
        this._hp0 = this.hp;
        if (this.flinchCd <= 0 && this.state === 'fight' && this.dmgWin.reduce((s, q) => s + q[1], 0) > this.maxHp * 0.06 && !(this.act && (this.act.k === 'spin' || this.act.k === 'camo'))) this.flinch();
      }
      flinch() {
        this.flinchCd = 7; this.dmgWin = [];
        const fromWall = this.mode === 'wall' || this.mode === 'top';
        this.end(0.6); this.state = 'flinch'; this.flinchT = fromWall ? 1.3 : 0.7;
        this.J.head.rotation.x -= 0.5; this.kickRoll = (Math.random() < 0.5 ? -1 : 1) * 0.3;
        G.sfx.monster(this.bp.clone().setY(this.bp.y + 2), 'hiss', 0.7, 1.0);
        if (fromWall) this.dropOff();
      }
      phaseUp(ph) {
        this.phase = ph; this.gateT0 = this.t; this.end(1.2);
        const P = Pl(); P.addShake(0.55);
        G.sfx.monster(this.bp.clone().setY(3), 'roar', ph === 3 ? 0.45 : 0.55, 1.4); G.sfx.rumble && G.sfx.rumble(1.4, 0.9);
        G.vfx.nova(this.pos.clone().setY(0.05), 12, 0.6, { style: 'shock', dome: false, ground: TELE });
        this.act = { k: 'roar', t: 0, ph };
        if (ph === 3) {
          // the hall changes: every standing pillar sinks, and they rise again elsewhere
          for (const p of this.pillars) if (p.st === 'up' && p !== this.pil) { p.st = 'sink'; p.t = 0; p.y0 = p.y; }
          this.riseT = 2.2;
          G.ui.toastSmall('🦎 柱が沈む');
        }
      }
      // ---------------------------------------------------------------- the opening: the pillar rises with it on it as stone, its eyes open,
      // its colour comes back, it comes down and roars; its pillars rise round the hall
      tickIntro(dt) {
        this.introT += dt; const t = this.introT, P = Pl(), p = this.homeP, st = this.J.st.position;
        if (!p) { this.finishIntro(); return; }
        if (!this._i0) { this._i0 = true; G.sfx.rumble && G.sfx.rumble(2.2, 0.8); P.addShake(0.3); }
        // on the pillar's face toward the way in, head down, as stone
        const ws = this.wallSpot(p, V(this.world.W / 2, 0, this.world.arenaD || 76), 0);
        if (t < 2.0 && Math.random() < dt * 14) G.fx.dust(V(p.x + U.rand(-2, 2), 0.2, p.z + U.rand(-2, 2)), V(0, 1, 0), 0x6a6470, 3);
        if (t < 4.3) {
          this.mode = 'wall'; this.pil = p; this.up.copy(ws.n); this.fwd.set(0, -1, 0);
          this.bp.copy(ws.bp); this.bp.y = p.y + p.h - 5.6;
          frameQ(this.up, this.fwd, this.q); this.qv.copy(this.q);
          st.x = 1 - sstep(2.9, 4.2, t);
          this.pz.camo = st.x; this.pz.look = sstep(2.4, 3.0, t); this.lookAt.copy(P.pos);
          this.eyesShut = t < 2.4;
          if (t > 2.4 && !this._i1) { this._i1 = true; for (const e of this.J.eyes) e.glint.visible = true; this.glintT = 0.25; G.sfx.monster(this.bp.clone(), 'hiss', 0.5, 0.8); }
          if (t > 3.0 && t < 4.2 && Math.random() < dt * 20) { const q = this.J.tilt.localToWorld(V(U.rand(-1, 1), U.rand(0, 1), U.rand(-8, 5))); G.fx.norm.spawn(q.x, q.y, q.z, U.rand(-0.3, 0.3), -0.5, U.rand(-0.3, 0.3), 1.2, 0.12, 0.05, 0.55, 0.52, 0.5, 0.8, 9, 0); }
        } else if (!this._i2) {
          this._i2 = true; p.st = 'up'; p.t = 0; p.y = 0;
          const to = V(P.pos.x - p.x, 0, P.pos.z - p.z).normalize(), land = V(p.x + to.x * 7.5, 0, p.z + to.z * 7.5);
          if (!this.floorOK(land.x, land.z, 1)) land.set(p.x + ws.n.x * 7, 0, p.z + ws.n.z * 7);
          if (!this.floorOK(land.x, land.z, 1)) land.copy(this.pos).setY(0);
          this.leapTo(land, UP, to, 0.85, 2.2, 'floor', () => { this.landFx(4, 0.6); });
          st.x = 0;
        }
        if (this.lp) this.tickLeap(dt);
        if (t > 5.2 && !this._i3) { this._i3 = true; this.pz.rear = 0.55; this.pz.mouth = 1; G.sfx.monster(this.bp.clone().setY(3), 'roar', 0.5, 1.5); P.addShake(0.6); G.ui.banner(this.def.name, '— 石柱の上から —', true); }
        if (t > 4.6) { const i = Math.floor((t - 4.6) / 0.35) + 1; if (i < this.pillars.length && !this['_ip' + i] && i < this.want() + 1) { this['_ip' + i] = true; const q = this.pillars[i], s = this.freeSlot(p.slot); if (s >= 0) this.raise(q, s); } }
        if (t > 6.4) this.finishIntro();
      }
      finishIntro() {
        if (this.homeP && this.homeP.st === 'rise') { this.homeP.st = 'up'; this.homeP.y = 0; }
        if (this.lp) { const L = this.lp; this.lp = null; this.bp.copy(L.p1); this.mode = L.mode; this.up.copy(L.up); this.fwd.copy(L.fwd); frameQ(this.up, this.fwd, this.q); }
        if (this.mode !== 'floor') this.snapFloor();
        this.state = 'fight'; this.cd = 1.2; this.pz.rear = 0; this.pz.mouth = 0; this.pz.camo = 0; this.J.st.position.x = 0; this.eyesShut = false;
      }
      // ---------------------------------------------------------------- moving
      // a leap: from where it is to p1 (on the surface whose normal is up1, heading fwd1) over T s, rising apex m; mode after
      leapTo(p1, up1, fwd1, T, apex, mode, then) {
        const q1 = frameQ(up1, fwd1, new THREE.Quaternion());
        this.lp = { p0: this.bp.clone(), p1: p1.clone(), q0: this.qv.clone(), q1, up: up1.clone(), fwd: fwd1.clone(), T, t: 0, apex: BS.arcOf(this, this.bp, p1, apex), mode, then };
        this.mode = 'air'; this.pil = null;
        G.sfx.whoosh && G.sfx.whoosh(0.5, 0.8, true);
      }
      tickLeap(dt) {
        const L = this.lp; if (!L) return;
        L.t += dt; const k = Math.min(1, L.t / L.T);
        this.bp.lerpVectors(L.p0, L.p1, k); this.bp.y += L.apex * 4 * k * (1 - k);
        this.q.slerpQuaternions(L.q0, L.q1, sstep(0.05, 0.85, k)); this.qv.copy(this.q);
        this.airK = k;
        if (k >= 1) {
          this.lp = null; this.mode = L.mode; this.up.copy(L.up); this.fwd.copy(L.fwd); this.bp.copy(L.p1);
          frameQ(this.up, this.fwd, this.q); this.qv.copy(this.q);
          if (this.mode === 'floor') this.yaw = Math.atan2(this.fwd.x, this.fwd.z);
          if (L.then) L.then();
        }
      }
      landFx(r, shake) {
        const at = this.bp.clone();
        G.fx.dust(at.clone().setY(at.y + 0.2), V(0, 1, 0), 0x7a7268, 18); G.fx.decal(at.clone().setY(at.y + 0.03), V(0, 1, 0), 'crack', r * 1.4, true);
        G.sfx.explosion(at, 0.7);
        const P = Pl(); P.addShake(Math.max(0.1, shake - hd(P.pos, at) * 0.02));
      }
      // onto the floor at once (a forced attack in the tests, the end of the opening)
      snapFloor() {
        this.lp = null; this.mode = 'floor'; this.pil = null;
        const x = clamp(this.bp.x, 4, (this.world.W || 76) - 4), z = clamp(this.bp.z, 4, (this.world.arenaD || 76) - 7);
        this.bp.set(x, 0, z);
        if (!this.floorOK(x, z, 1)) { const c = this.world.arenaCenter; this.bp.set(c.x, 0, c.z); }
        this.up.set(0, 1, 0); this.fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); frameQ(this.up, this.fwd, this.q); this.qv.copy(this.q);
      }
      // off the pillar it clings to: a jump down to the floor near it, toward you
      leaveWall() {
        if (this.mode !== 'wall' && this.mode !== 'top') return;
        const P = Pl(), p = this.pil || { x: this.bp.x, z: this.bp.z };
        const to = V(P.pos.x - p.x, 0, P.pos.z - p.z); if (to.lengthSq() < 0.01) to.set(0, 0, 1); to.normalize();
        let land = V(p.x + to.x * 6.5, 0, p.z + to.z * 6.5);
        if (!this.floorOK(land.x, land.z, 1)) { for (let i = 1; i < 8; i++) { const a = i * 0.8, q = V(p.x + Math.sin(a) * 6.5, 0, p.z + Math.cos(a) * 6.5); if (this.floorOK(q.x, q.z, 1)) { land = q; break; } } }
        if (!this.floorOK(land.x, land.z, 1)) { const c = this.world.arenaCenter; land.set(c.x, 0, c.z); }
        this.leapTo(land, UP, to, 0.75, 1.6, 'floor', () => this.landFx(3, 0.4));
      }
      // knocked off: it falls on its side and lies dazed a moment
      dropOff() {
        const p = this.pil || { x: this.bp.x, z: this.bp.z }, n = this.mode === 'wall' ? this.up.clone() : V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        let land = V(p.x + n.x * 4.5, 0, p.z + n.z * 4.5);
        if (!this.floorOK(land.x, land.z, 1)) land = this.world.arenaCenter.clone().setY(0);
        this.leapTo(land, UP, V(-n.z, 0, n.x), 0.7, 0.6, 'floor', () => { this.landFx(3, 0.5); this.stunT = 1.4; });
      }
      // between its attacks: on the floor it keeps its distance and circles you; on a pillar it watches, then comes down
      drift(dt) {
        const P = Pl();
        this.lookAt.copy(P.pos);
        if (this.mode === 'wall' || this.mode === 'top') { this.spd = 0; this.wallT -= dt; if (this.wallT <= 0) this.leaveWall(); return; }
        if (this.mode !== 'floor') return;
        this.sideT -= dt; if (this.sideT <= 0) { this.sideT = U.rand(3, 6); this.side = -this.side; }
        const to = V(P.pos.x - this.bp.x, 0, P.pos.z - this.bp.z), d = to.length() || 1; to.divideScalar(d);
        const want = this.phase === 3 ? 9.5 : this.prefD, radial = clamp((d - want) / 4, -1, 1);
        const mv = to.clone().multiplyScalar(radial).add(V(-to.z, 0, to.x).multiplyScalar(this.side * 0.85));
        this.walk(mv, NUM.walk * (Math.abs(radial) > 0.8 ? 1.3 : 1), dt);
      }
      // a step along mv (it turns toward it as it goes, slower than it would like); its floor and the pillars stop it
      walk(mv, speed, dt, turn) {
        const want = Math.atan2(mv.x, mv.z), dy = U.wrapAngle(want - this.yaw);
        this.yaw += clamp(dy, -(turn || 2.4) * dt, (turn || 2.4) * dt);
        this.fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        const k = Math.max(0, Math.cos(dy)) * 0.8 + 0.2, sp = speed * k;
        const x0 = this.bp.x, z0 = this.bp.z;
        this.pos.set(x0, 0, z0);
        this.groundMove(this.fwd.x, this.fwd.z, sp, dt, 1.6);
        if (!this.floorOK(this.pos.x + this.fwd.x * 1.5, this.pos.z + this.fwd.z * 1.5, 1.2)) { this.pos.set(x0, 0, z0); this.side = -this.side; }
        this.bp.set(this.pos.x, this.floorY(this.pos.x, this.pos.z) ?? 0, this.pos.z);
        this.up.set(0, 1, 0); frameQ(this.up, this.fwd, this.q);
        return Math.hypot(this.bp.x - x0, this.bp.z - z0) / Math.max(dt, 1e-4);
      }
      // ---------------------------------------------------------------- the pose (host; a guest is sent the nodes)
      pose(dt) {
        const J = this.J, pz = this.pz, pv = this.pv, P = Pl();
        for (const k in pz) { const r = k === 'mouth' ? 10 : k === 'camo' ? 3 : k === 'wheel' || k === 'plates' ? 5 : 7; pv[k] = U.damp(pv[k], pz[k], r, dt); }
        // its body frame (smoothed), the gait from how far it went on its surface
        this.qv.slerp(this.q, 1 - Math.exp(-9 * dt));
        const moved = this.bpPrev ? this.bp.distanceTo(this.bpPrev) : 0; this.bpPrev = (this.bpPrev || V()).copy(this.bp);
        const sp = this.mode === 'air' ? 0 : Math.min(30, moved / Math.max(dt, 1e-4));
        this.spd = U.damp(this.spd || 0, sp, 6, dt);
        if (moved < 3) this.gait += moved / (this.mode === 'wall' ? 2.4 : 3.0);
        this.gA = U.damp(this.gA, clamp(this.spd / 6, 0, 1.2), 5, dt);
        const qW = this.qv, upW = V(0, 1, 0).applyQuaternion(qW), fwW = V(0, 0, 1).applyQuaternion(qW);
        const hAx = K * (1.38 * (1 - 0.42 * pv.flat) - 0.25 * pv.crouch) + pv.lift + pv.wheel * K * (2 * WR + 1.0 - 1.38);
        // the anchor is under its belly (1.6 ahead of the hips)
        const pel = this.bp.clone().addScaledVector(upW, hAx).addScaledVector(fwW, -1.6 * K);
        this.root.updateMatrixWorld(true);
        J.body.position.copy(this.root.worldToLocal(pel.clone()));
        this.root.getWorldQuaternion(tq).invert(); J.body.quaternion.copy(tq).multiply(qW);
        const br = Math.sin(this.t * 1.7) * 0.012;
        J.tilt.rotation.set(-pv.rear * 0.95 + br + (this.mode === 'air' ? (this.airK > 0.6 ? 0.25 : -0.2) : 0), 0, pv.roll + (this.kickRoll || 0));
        if (this.kickRoll) this.kickRoll = U.damp(this.kickRoll, 0, 4, dt);
        J.tilt.position.set(0, pv.rear * 0.2, 0);
        // rolled into its wheel: it turns about the wheel's middle (under its hips)
        if (pv.wheel > 0.01) { const ang = this.spinAng || 0; J.tilt.rotation.x += ang; J.tilt.position.set(0, -WR + WR * Math.cos(ang), WR * Math.sin(ang)); }
        // the spine: the sway of its walk, its idle breath, a coil about itself, a wheel
        const by = J.by, gp = this.gait * Math.PI * 2, ga = this.gA, t = this.t;
        const fwdC = ['B1', 'B2', 'B3', 'B4', 'B5'], tail = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'];
        const coilA = pv.coil * (Math.PI * 2 / 13), wh = pv.wheel * (Math.PI * 2 / 14.5);
        by.B0.rotation.set(0, Math.sin(gp) * 0.12 * ga, 0);
        const curlW = this.mode === 'wall' ? 1.7 : 0; // (on a pillar's face its tail curls along it)
        fwdC.forEach((n, i) => { const b = by[n]; b.rotation.set(wh + (i >= 3 ? pv.rear * 0.25 : 0) + (i === 1 ? -pv.flat * 0.06 : 0), Math.sin(gp - (i + 1) * 0.75) * 0.1 * ga + coilA * (i < 3 ? 1 : 0.4), 0); });
        tail.forEach((n, i) => {
          const b = by[n], f = (i + 1) / tail.length;
          b.rotation.set(-wh + Math.sin(t * 0.8 - i * 0.5) * 0.02 + pv.rear * (i < 2 ? 0.18 : 0) - pv.flat * 0.02 * (1 - f) + (this.mode === 'air' ? 0.06 : 0) + (i < 2 ? -0.1 : i === 4 || i === 5 ? 0.1 : 0) * pv.low, // (low: down to the floor and along it)
            Math.sin(gp + (i + 1) * 0.65) * 0.16 * ga + Math.sin(t * 0.9 - i * 0.55) * (0.04 + 0.06 * f) * (1 - pv.wheel) + (pv.curl + curlW) * 0.22 + coilA, 0);
        });
        // the plates: up in its last phase and its roll; a shiver when it calls
        for (const p of J.plates) { p.j.rotation.x = p.rx + pv.plates * 1.15 + (this.shiver > 0 ? Math.sin(t * 60 + p.dz * 9) * 0.06 : 0); p.j.rotation.y = p.ry * (1 - pv.plates * 0.5); }
        if (this.shiver > 0) this.shiver -= dt;
        // the head: it looks at what it watches (the neck takes some of it), its jaw, its tongue flicks, its eyes
        this.root.updateMatrixWorld(true);
        const hp = J.head.getWorldPosition(V()), lt = this.lookAt, fwdH = fwW;
        const lx = V().subVectors(lt, hp), yawW = Math.atan2(lx.dot(V().crossVectors(upW, fwdH)), lx.dot(fwdH)), pit = Math.atan2(lx.dot(upW), Math.hypot(lx.dot(fwdH), lx.dot(V().crossVectors(upW, fwdH))));
        const lk = pv.look * (1 - pv.wheel);
        const yH = clamp(yawW, -1.3, 1.3) * lk, pH = clamp(pit, -0.7, 0.6) * lk;
        by.B4.rotation.y += yH * 0.25; by.B5.rotation.y += yH * 0.3; by.B4.rotation.x += -pH * 0.2 - pv.rear * 0.1;
        J.head.rotation.set(wh - pH * 0.55 + pv.rear * 0.45 - pv.flat * 0.1 + Math.sin(t * 1.3) * 0.02, yH * 0.35, 0);
        J.jaw.rotation.x = pv.mouth * 0.85 + Math.max(0, Math.sin(t * 2.2)) * 0.03;
        { const k = 0.8 + pv.sac * 0.6 + Math.sin(t * 2.6) * 0.03; J.sac.scale.set(0.42 * k, 0.26 * k * (1 + pv.sac * 0.4), 0.6 * k); }
        J.maw.visible = pv.mouth > 0.08;
        const st = J.st.position;
        st.y = pv.sac; st.x = pv.camo; st.z = clamp((this.phase - 1) * 0.35 + pv.plates * 0.5 + (this.state === 'intro' ? 0 : 0.15), 0, 1);
        // the eyes: open, shut (hidden as stone), a blink now and then
        if (!this.blinkT || this.blinkT < 0) this.blinkT = U.rand(2.5, 5);
        this.blinkT -= dt;
        const shut = this.eyesShut || pv.camo > 0.6 ? 1 : this.blinkT < 0.12 ? 1 : 0;
        for (const e of J.eyes) { e.lu.rotation.x = U.damp(e.lu.rotation.x, -0.2 + shut * 1.25, 20, dt); e.ll.rotation.x = U.damp(e.ll.rotation.x, 0.25 - shut * 0.5, 20, dt); }
        this.legs(dt, upW, fwW);
        this.tongueLay();
      }
      // the legs: each foot set on the surface it holds (stepping as it walks), or held to its body (in a leap, rearing, rolled up)
      legs(dt, upW, fwW) {
        const J = this.J, pv = this.pv, ga = Math.min(1, this.gA);
        this.root.updateMatrixWorld(true);
        const sideW = V().crossVectors(upW, fwW).normalize(); // (+x of its frame)
        const surfUp = this.mode === 'air' ? upW : this.up, planted = this.mode === 'floor' || this.mode === 'wall' || this.mode === 'top';
        const inv = this.root.getWorldQuaternion(tq2).invert();
        for (const L of J.legs) {
          const H = L.bone.localToWorld(L.hip.clone()), a = L.a * K, b = L.b * K;
          const c = (this.gait + L.off) % 1, stance = c < 0.62, A = 0.85 * ga;
          const stroke = stance ? lerp(A, -A, c / 0.62) : lerp(-A, A, (c - 0.62) / 0.38), lift = stance ? 0 : Math.sin((c - 0.62) / 0.38 * Math.PI) * 0.55 * ga;
          // on the surface: out to its side, under its hip, a stride ahead or behind
          const lat = (L.front ? 2.35 : 2.5) * K * (1 + pv.flat * 0.18), ahead = ((L.front ? 0.55 : 0.35) + stroke) * K;
          const hipOnS = H.clone().addScaledVector(surfUp, -H.clone().sub(this.bp).dot(surfUp));
          const S = hipOnS.addScaledVector(sideW, L.s * lat).addScaledVector(fwW, ahead).addScaledVector(surfUp, lift + 0.08);
          if (this.mode === 'floor') { const fy = this.floorY(S.x, S.z); S.y = Math.max(S.y, (fy == null ? this.bp.y : fy) + 0.08 + lift); }
          // held to the body: a leap (fore legs reaching, hind trailing), rearing (fore legs pawing), rolled into its wheel (tucked)
          const bodyUp = V(0, 1, 0).applyQuaternion(J.tilt.getWorldQuaternion(tq)), bodyF = V(0, 0, 1).applyQuaternion(tq);
          const Bt = H.clone().addScaledVector(sideW, L.s * 1.1 * K).addScaledVector(bodyF, (L.front ? 1.2 : -0.9) * K).addScaledVector(bodyUp, -1.6 * K);
          if (pv.wheel > 0.01) Bt.lerp(H.clone().addScaledVector(sideW, L.s * 0.5 * K).addScaledVector(bodyUp, -0.7 * K), pv.wheel);
          if (L.front && pv.rear > 0.01) Bt.addScaledVector(bodyF, Math.sin(this.t * 7 + L.s) * 0.3 * pv.rear);
          let gw = planted ? 1 : 0; if (L.front) gw *= 1 - clamp(pv.rear * 1.6 - 0.3, 0, 1); gw *= 1 - pv.wheel; gw *= 1 - pv.tuck;
          L.gw = U.damp(L.gw ?? gw, gw, 10, dt);
          const T = Bt.lerp(S, L.gw);
          // the two bones: the knee out to the side and up (an elbow back, a knee forward)
          const d = V().subVectors(T, H); let l = d.length();
          if (l > a + b - 0.03) { d.multiplyScalar((a + b - 0.03) / l); l = a + b - 0.03; T.copy(H).add(d); }
          if (l < 0.4) { d.setLength(0.4); l = 0.4; T.copy(H).add(d); }
          const dir = d.clone().divideScalar(l), along = (a * a - b * b + l * l) / (2 * l), hk = Math.sqrt(Math.max(0, a * a - along * along));
          const n = sideW.clone().multiplyScalar(L.s * 0.75).addScaledVector(upW, 0.65).addScaledVector(fwW, L.front ? -0.45 : 0.45);
          n.addScaledVector(dir, -n.dot(dir)).normalize();
          const Kn = H.clone().addScaledVector(dir, along).addScaledVector(n, hk);
          this.boneTo(L.up, H, Kn, fwW, inv); this.boneTo(L.lo, Kn, T, fwW, inv);
          // the foot flat on its surface, toes out
          L.ft.position.copy(this.root.worldToLocal(T.clone()));
          const fu = L.gw > 0.5 ? surfUp : bodyUp, ff = fwW.clone().addScaledVector(sideW, L.s * 0.45).addScaledVector(fu, L.gw > 0.5 ? 0 : -0.6);
          frameQ(fu, ff, tq); L.ft.quaternion.copy(inv).multiply(tq);
          // a heavy foot coming down: dust (and its footfall felt near it)
          const down = L.gw > 0.5 && stance && ga > 0.3;
          if (down && !L.wasDown && !this._pup && this.mode === 'floor') { if (Math.random() < 0.5) G.fx.dust(T.clone().setY(T.y + 0.1), V(0, 1, 0), 0x6c665e, 3); }
          L.wasDown = down;
        }
      }
      // a leg's bone node from A to B (its +y along it, its +z kept toward the body's front)
      boneTo(node, A, B, fwW, inv) {
        node.position.copy(this.root.worldToLocal(A.clone()));
        const y = V().subVectors(B, A).normalize();
        const z = fwW.clone().addScaledVector(y, -fwW.dot(y)); if (z.lengthSq() < 1e-5) z.set(0, 1, 0); z.normalize();
        const x = V().crossVectors(y, z); tm.makeBasis(x, y, z); tq.setFromRotationMatrix(tm);
        node.quaternion.copy(inv).multiply(tq);
      }
      // the tongue's segments along the line from its mouth to the tip (this.tgTip; none: drawn in)
      tongueLay() {
        const J = this.J, A = this.tgA;
        if (!A || !A.out) { for (const j of J.tongue) j.visible = false; return; }
        this.root.updateMatrixWorld(true);
        const M = J.head.localToWorld(V(0, -0.1, 1.2)), T = A.tip, d = V().subVectors(T, M), l = d.length();
        const inv = this.root.getWorldQuaternion(tq2).invert(); d.normalize();
        tq.setFromUnitVectors(V(0, 0, 1), d);
        const n = J.tongue.length, seg = Math.max(0.05, l / n);
        J.tongue.forEach((j, i) => {
          j.visible = true; const p = M.clone().addScaledVector(d, i * seg); p.y += Math.sin(i * 0.9 + this.t * 20) * 0.05 * (i / n);
          j.position.copy(this.root.worldToLocal(p)); j.quaternion.copy(inv).multiply(tq); j.scale.setScalar(Math.min(1.5, Math.max(0.3, seg / 0.9)));
        });
      }
      // ---------------------------------------------------------------- what is drawn from its flags (every machine): colour, glow, the tells
      vis(dt) {
        this.paint();
        const J = this.J, st = J.st.position;
        // hidden as stone: its tells - an eye that catches the light, breath from its nostrils, sand running off it
        const hid = st.x > 0.85 && this.state !== 'intro';
        if (hid) {
          this.tellT = (this.tellT ?? 1) - dt;
          if (this.tellT <= 0) {
            this.tellT = U.rand(1.0, 1.5);
            const e = J.eyes[Math.floor(Math.random() * 2)]; e.glint.visible = true; this.glintT = 0.22;
            const n = J.head.localToWorld(V(0, 0.18, 1.6)), f = J.head.localToWorld(V(0, 0.4, 3)).sub(n).normalize();
            for (let i = 0; i < 5; i++) G.fx.norm.spawn(n.x, n.y, n.z, f.x * 1.2 + U.rand(-0.2, 0.2), f.y * 1.2 + 0.2, f.z * 1.2 + U.rand(-0.2, 0.2), 1.1, 0.15, 0.55, 0.75, 0.75, 0.78, 0.35, -0.2, 1.5);
          }
          if (Math.random() < dt * 9) { const q = J.tilt.localToWorld(V(U.rand(-1.1, 1.1), U.rand(0.3, 1), U.rand(-6, 4))); G.fx.norm.spawn(q.x, q.y, q.z, 0, -0.3, 0, 1.3, 0.07, 0.04, 0.6, 0.56, 0.5, 0.85, 9, 0); }
        }
        if (this.glintT > 0) { this.glintT -= dt; for (const e of J.eyes) e.glint.material.opacity = 0.6 * Math.max(0, this.glintT / 0.22); }
        if (!(this.glintT > 0) && !this._pup) for (const e of J.eyes) e.glint.visible = false;
        // its breath when it is still and hot (the throat glowing)
        if (st.y > 0.3 && Math.random() < dt * 12) { const n = J.head.localToWorld(V(0, 0, 1.5)); G.fx.add.spawn(n.x, n.y, n.z, U.rand(-0.2, 0.2), 0.6, U.rand(-0.2, 0.2), 0.5, 0.12, 0.3, 1, 0.5, 0.2, 0.6, -0.3, 0); }
      }
      // ---------------------------------------------------------------- choosing
      choose() {
        if (this.lp) return;
        const d = this.playerDistH(), ph = this.phase, big = BS.bigFree ? BS.bigFree(this) : true, m = this.mode === 'floor' ? 'f' : this.mode === 'wall' ? 'w' : 't';
        const L = ATK.filter((a) => a.ph <= ph && d >= (a.min || 0) && d <= (a.max || 99) && (big || a.plain) && a.modes.includes(m) && this.can(a.k));
        if (!L.length) { this.cd = 0.4; if (m !== 'f') this.leaveWall(); return; }
        const wt = (a) => a.w * (a.k === this.last ? 0.2 : 1) * (a.k === 'perch' && this.lastPerch > this.t - 12 ? 0.2 : 1);
        let tot = 0; for (const a of L) tot += wt(a);
        let x = Math.random() * tot, pick = L[0];
        for (const a of L) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.last = pick.k;
        this.act = { k: pick.k, t: 0 };
      }
      can(k) {
        if (k === 'topple' || k === 'rockfall' || k === 'perch') return this.standing().length > 0;
        if (k === 'tongue') { const P = Pl(), M = this.J.head.localToWorld(V(0, 0, 1.2)); return this.world.los(M, P.pos.clone().setY(P.pos.y + 1)); }
        return true;
      }
      end(cd) {
        const a = this.act;
        if (a) {
          for (const o of a.tl || []) { G.fx.endTelegraph(o); G.fx.endTeleLine(o); }
          if (a.held) this.letGo(false);
          if (a.k === 'camo') { this.pz.camo = 0; }
          if (a.k === 'spin') { this.pz.wheel = 0; this.pz.roll = 0; this.pz.plates = this.phase >= 3 ? 0.35 : 0; this.pz.tuck = 0; }
          if (a.pill && a.pill.st === 'crack') this.uncrack(a.pill);
        }
        if (this.tgA) this.tgA = null;
        this.tg.alive = false;
        this.act = null; this.pz.mouth = 0; this.pz.rear = 0; this.pz.flat = 0; this.pz.sac = 0; this.pz.crouch = 0; this.pz.coil = 0; this.pz.curl = 0; this.pz.low = 0; this.pz.lift = 0; this.pz.look = 1;
        if (this.phase >= 3 && !this.dead) this.pz.plates = 0.35;
        this.cd = cd ?? [1.0, 0.85, 0.7][this.phase - 1];
      }
      // (a pillar about to fall stands again, its lane gone)
      uncrack(p) { p.st = 'up'; p.t = 0; if (p.lane) G.fx.endTeleLine(p.lane); p.lane = null; }
      putAway() { for (const o of this.objs.rocks) { o.live = false; o.m.visible = false; o.tele = null; } for (const p of this.pillars) if (p.st === 'crack') this.uncrack(p); }
      tl(a, o) { (a.tl || (a.tl = [])).push(o); return o; }
      attackList() { return ATK.map((a) => a.k); }
      forceAttack(i) {
        if (this.state === 'intro') this.finishIntro();
        this.end(0); this.state = 'fight';
        if (this.mode !== 'floor' || this.lp) this.snapFloor();
        const a = ATK[i]; this.act = { k: a.k, t: 0, forced: true };
      }
      // the player's feet on the ground there (for a blow that is jumped)
      pAir() { const P = Pl(), f = this.world.floorBelow ? this.world.floorBelow(P.pos.x, P.pos.y + 0.05, P.pos.z, 0.2) : 0; return P.pos.y - Math.max(0, f) > 0.7; }
      // ---------------------------------------------------------------- the attacks (a.t runs on its own clock; dt too)
      // 吼える: a phase's change - it rears and roars, its plates shiver; phase 2: up onto the tallest pillar and down
      a_roar(a, dt) {
        this.pz.rear = a.t < 1.6 ? 0.7 : 0; this.pz.mouth = a.t > 0.3 && a.t < 1.6 ? 1 : 0; this.pz.plates = this.phase >= 3 ? sstep(0.3, 1.2, a.t) * 0.35 : 0;
        this.lookAt.copy(Pl().pos);
        if (a.t > 0.3 && !a.s) { a.s = true; this.shiver = 1.2; if (a.ph === 3) for (let i = 0; i < 2; i++) { const p = this.pillars.find((q) => q.st === 'off'), s = p && this.freeSlot(); if (p && s >= 0) this.raise(p, s, true); } }
        void dt;
        return a.t > 2.0;
      }
      // 飛びかかり: it crouches, its tail up, and leaps on the marked spot (from a pillar: higher and farther); twice in the last phase
      a_pounce(a, dt) {
        const P = Pl(), AIR = 1.15;   // (its flight: the circle taken again as it leaps is there for so long)
        if (!a.T) {
          a.n = this.phase >= 3 ? 2 : 1; a.i = 0; a.from = this.mode;
          a.T = this.aimFloor(P.pos); a.W = a.from === 'floor' ? 0.95 : 0.85; a.t0 = 0;
          a.tele = this.tl(a, G.fx.telegraph(a.T, 4.5, a.W + AIR, TELE)); G.sfx.attackWind && G.sfx.attackWind(a.T, true);
        }
        const t = a.t - a.t0;
        if (!a.go) {
          this.lookAt.copy(a.T); this.pz.crouch = 1; this.pz.curl = Math.sin(t * 9) * 0.2; this.pz.mouth = 0.25;
          if (this.mode === 'floor') { const to = V(a.T.x - this.bp.x, 0, a.T.z - this.bp.z); if (to.lengthSq() > 0.1) { this.yaw += clamp(U.wrapAngle(Math.atan2(to.x, to.z) - this.yaw), -4 * dt, 4 * dt); this.fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); frameQ(this.up, this.fwd, this.q); } }
          if (t >= a.W) {
            a.go = true; a.landT = a.t + AIR; this.pz.crouch = 0; this.pz.mouth = 0.9;
            // (the spot taken again as it leaps, where you are going: its circle shown for the flight)
            const T2 = this.aimFloor(P.pos.clone().addScaledVector(P.vel, 0.3)); if (hd(T2, a.T) < 9) { if (a.tele && a.tele.active) G.fx.endTelegraph(a.tele); a.T = T2; a.tele = this.tl(a, G.fx.telegraph(a.T, 4.5, AIR, TELE)); }   // (the first circle goes: it does not come down there)
            const to = V(a.T.x - this.bp.x, 0, a.T.z - this.bp.z).normalize();
            this.leapTo(a.T.clone().addScaledVector(to, -1.0), UP, to, AIR, a.from === 'floor' ? 4.2 : 2.6, 'floor', null);
            G.sfx.monster(this.bp.clone(), 'hiss', 0.65, 1.1);
          }
          return false;
        }
        if (!a.hit && !this.lp) {
          a.hit = true; this.pz.mouth = 0.5;
          this.landFx(4.5, 0.75); G.vfx.nova(a.T.clone().setY(0.05), 4.5, 0.25, { style: 'shock', dome: false, ground: TELE });
          this.area(() => { if (hd(P.pos, a.T) < 4.5 && P.pos.y < a.T.y + 2.4) { this.hit(NUM.dmg.pounce, 'aoe', a.T.clone()); const k = V(P.pos.x - a.T.x, 0, P.pos.z - a.T.z); if (k.lengthSq() < 0.01) k.copy(this.fwd); k.normalize(); this.knock(k, 8, 5); } });
          a.rest = a.t;
        }
        if (a.hit && a.t - a.rest > 0.75) {
          if (++a.i < a.n) { a.T = this.aimFloor(P.pos); a.W = 0.7; a.t0 = a.t; a.go = false; a.hit = false; a.from = 'floor'; a.tele = this.tl(a, G.fx.telegraph(a.T, 4.5, a.W + AIR, TELE)); return false; }
          return true;
        }
        return false;
      }
      // a spot on the floor near p within the hall (where it can land)
      aimFloor(p) {
        const T = V(clamp(p.x, 5, (this.world.W || 76) - 5), 0, clamp(p.z, 5, (this.world.arenaD || 76) - 8));
        if (!this.floorOK(T.x, T.z, 1.5)) { const ts = this.world.tiles; if (ts && BS.terrain) { const t = BS.terrain.nearestSafe ? BS.terrain.nearestSafe(T) : null; if (t) T.set(t.cx, 0, t.cz); } }
        return T;
      }
      // 舌: its mouth wide, a line to you; the tongue shoots out (a pillar between stops it) and drags you to its jaws - shoot it to be let go
      a_tongue(a, dt) {
        const P = Pl(), J = this.J;
        if (!a.dir) {
          const M = J.head.localToWorld(V(0, 0, 1.2));
          a.M = M; a.dir = V(P.pos.x - M.x, P.pos.y + 1.0 - M.y, P.pos.z - M.z).normalize(); a.W = 0.95;
          a.lane = this.tl(a, G.fx.teleLine(V(M.x, 0, M.z), V(M.x + a.dir.x * 21, 0, M.z + a.dir.z * 21), 2.4, a.W, TELE));
          G.sfx.monster(M, 'hiss', 0.9, 0.9);
        }
        this.lookAt.copy(a.M).addScaledVector(a.dir, 10);
        if (!a.shot) {
          this.pz.mouth = 1; this.pz.rear = this.mode === 'floor' ? 0.35 : 0; this.pz.sac = 0.3;
          if (a.t < a.W - 0.2) { const M = J.head.localToWorld(V(0, 0, 1.2)); a.dir.lerp(V(P.pos.x - M.x, P.pos.y + 1.0 - M.y, P.pos.z - M.z).normalize(), Math.min(1, dt * 1.5)).normalize(); }
          // (the lane follows its aim, so that the tongue goes down the lane you see)
          if (a.lane && a.lane.active) { const M = J.head.localToWorld(V(0, 0, 1.2)), h = Math.hypot(a.dir.x, a.dir.z) || 1, dx = a.dir.x / h, dz = a.dir.z / h; a.lane.m.position.set(M.x + dx * 10.5, a.lane.m.position.y, M.z + dz * 10.5); a.lane.m.rotation.y = Math.atan2(dx, dz); }
          if (a.t >= a.W) { a.shot = true; a.len = 0.5; this.tgA = { out: true, tip: V() }; this.tongueHp = 1; this.tg.alive = true; G.sfx.whoosh && G.sfx.whoosh(0.25, 1, false); }
          return false;
        }
        const M = J.head.localToWorld(V(0, -0.1, 1.2)), TA = this.tgA;
        if (!TA) return a.t > a.W + 0.6;
        if (!a.held) {
          if (!a.back) {
            a.len += dt * 42;
            const hit = this.world.raycast(M, a.dir, a.len);
            if (hit) { a.len = hit.t; a.back = true; G.fx.dust(hit.point, hit.normal, 0x7a7268, 6); G.sfx.impact && G.sfx.impact(hit.point, 'stone'); }
            TA.tip.copy(M).addScaledVector(a.dir, a.len);
            // you, near the line it shot along
            const rel = V().subVectors(P.pos.clone().setY(P.pos.y + 0.9), M), along = rel.dot(a.dir), off = rel.clone().addScaledVector(a.dir, -along).length();
            if (along > 0 && along < a.len && off < 1.3 && !P.dead) { a.held = true; a.ht = 0; a.hp0 = this.tongueHp; this.hit(NUM.dmg.tongue, 'melee', P.pos.clone()); G.sfx.impact && G.sfx.impact(P.pos, 'flesh'); if (!this._tgTip) { this._tgTip = true; G.ui.toastSmall('🦎 舌を撃て'); } }
            if (a.len > 21) a.back = true;
          } else {
            a.len -= dt * 30; TA.tip.copy(M).addScaledVector(a.dir, Math.max(0.3, a.len));
            if (a.len <= 0.3) { this.tg.alive = false; this.tgA = null; return a.t > a.W + 0.6; }
          }
          return false;
        }
        // held: drawn in toward the jaws; shot off it lets go (tongueHurt), at the jaws it bites
        a.ht += dt;
        const to = V().subVectors(M, P.pos), dist = to.length(); to.normalize();
        const step = Math.min(dist - 2.2, dt * 7.5);
        if (step > 0) { P.pos.addScaledVector(to, step); }
        P.vel.set(0, 0, 0); P.grounded = false; P.dragT = Math.max(P.dragT || 0, 0.15);
        TA.tip.copy(P.pos).setY(P.pos.y + 0.9);
        if (dist < 2.6 || a.ht > 2.6) {
          this.letGo(false); this.pz.mouth = 0;
          this.hit(NUM.dmg.bite, 'melee', P.pos.clone()); G.sfx.monster(this.bp.clone(), 'roar', 1.1, 0.6); Pl().addShake(0.5);
          this.knock(V(-to.x, 0, -to.z), 7, 4); a.bit = true;
        }
        return a.bit ? true : false;
      }
      tongueHurt(d) {
        if (this._pup || this.dead) return;
        this.hp = this.toGate(Math.max(0, this.hp - d)); if (this.hp <= 0) { this.hp = 0; this.kill(); return; }
        const a = this.act;
        if (a && a.k === 'tongue' && this.tongueHp <= 0) {
          G.fx.blood(this.tgA ? this.tgA.tip.clone() : this.bp.clone(), V(0, 1, 0), 0x5a1010, 14);
          G.sfx.monster(this.bp.clone().setY(2), 'screech', 0.9, 1.0);
          if (a.held) this.letGo(true);
          a.back = true; a.len = Math.max(0.3, a.len || 0);
          this.stunT = 1.2; this.pz.mouth = 1; // (stung: its mouth hangs open a moment, a mark)
          a.cut = true;
        }
      }
      letGo(stung) {
        const a = this.act, P = Pl(); if (!a || !a.held) return;
        a.held = false; P.dragT = 0; a.back = true; a.len = Math.max(0.3, (this.tgA && this.tgA.tip ? this.tgA.tip.distanceTo(this.J.head.localToWorld(V(0, 0, 1.2))) : 1));
        if (stung) P.vel.y = Math.max(P.vel.y, 3);
      }
      // 尾の薙ぎ: it turns side-on, its tail drawn back - and sweeps round low (jump it); twice from phase 2. A pillar in the sweep breaks
      a_sweep(a, dt) {
        const P = Pl();
        if (!a.s) {
          a.s = 1; a.n = this.phase >= 2 ? 2 : 1; a.i = 0; a.dirS = Math.random() < 0.5 ? 1 : -1; a.W = 0.85; a.t0 = 0;
          a.tele = this.tl(a, G.fx.telegraph(this.tailBase(), 10, a.W, TELE)); G.sfx.attackWind && G.sfx.attackWind(this.bp, true);
        }
        const t = a.t - a.t0, S = 0.5;
        if (t < a.W) { this.pz.curl = -a.dirS * 1.3 * sstep(0, a.W, t); this.pz.low = 1; this.pz.crouch = 0.4; this.lookAt.copy(P.pos); return false; }
        if (t < a.W + S) {
          const k = sstep(0, 1, (t - a.W) / S); this.pz.curl = a.dirS * 1.6 * (k * 2 - 1);
          // the body turns with the blow
          this.yaw += a.dirS * dt * 4.5; this.fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); frameQ(this.up, this.fwd, this.q);
          this.each(a, a.i, { hitP: false }, () => {
            if (a.hitP || this.pAir() || !(hd(P.pos, this.tailBase()) < 10.5 && Math.abs(P.pos.y - this.bp.y) < 2.2)) return;
            // where the tail is now (round from its root)
            const tip = this.J.by.T6.getWorldPosition(V()), mid = this.J.by.T3.getWorldPosition(V());
            const near = Math.min(this.segD(P.pos, this.tailBase(), mid), this.segD(P.pos, mid, tip));
            if (near < 1.5) { a.hitP = true; this.hit(NUM.dmg.sweep, 'melee', P.pos.clone()); const side = V(P.pos.x - this.bp.x, 0, P.pos.z - this.bp.z).normalize(); this.knock(V(-side.z * a.dirS + side.x * 0.5, 0, side.x * a.dirS + side.z * 0.5).normalize(), 9, 4); }
          });
          // a pillar the tail passes through cracks and falls outward
          if (!a.broke) for (const p of this.standing()) { const tip = this.J.by.T5.getWorldPosition(V()); if (Math.hypot(tip.x - p.x, tip.z - p.z) < PR + 0.8) { a.broke = true; this.crackPillar(p, V(p.x - this.bp.x, 0, p.z - this.bp.z), 1.1); break; } }
          if (!a.whoosh && t > a.W + 0.1) { a.whoosh = true; G.sfx.whoosh && G.sfx.whoosh(0.4, 1, false); }
          return false;
        }
        this.pz.curl = 0;
        if (t > a.W + S + 0.35) {
          if (++a.i < a.n) { a.t0 = a.t; a.W = 0.75; a.dirS = -a.dirS; a.hitP = false; a.whoosh = false; this.tl(a, G.fx.telegraph(this.tailBase(), 10, a.W, TELE)); return false; }
          return true;
        }
        return false;
      }
      tailBase() { return this.J.by.T1.getWorldPosition(V()).setY(this.bp.y); }
      segD(p, a, b) { const ab = V(b.x - a.x, 0, b.z - a.z), ap = V(p.x - a.x, 0, p.z - a.z), l = ab.lengthSq() || 1, k = clamp(ap.dot(ab) / l, 0, 1); return Math.hypot(ap.x - ab.x * k, ap.z - ab.z * k); }
      // a pillar about to fall: its seams light, a lane where it will lie, then it goes over (along the nearest of the four ways to dir)
      crackPillar(p, dir, W) {
        if (p.st !== 'up') return false;
        const dx = Math.abs(dir.x) > Math.abs(dir.z) ? Math.sign(dir.x) : 0, dz = dx ? 0 : Math.sign(dir.z) || 1;
        let d = DIRS.findIndex(([x, z]) => x === dx && z === dz);
        // it must lie within the hall (and on floor): else the way most like it that does
        const fits = (k) => { const [x, z] = DIRS[k], ex = p.x + x * (PA + p.h), ez = p.z + z * (PA + p.h); return this.inHall(ex, ez, 2) && this.floorOK(p.x + x * (PA + p.h * 0.5), p.z + z * (PA + p.h * 0.5)); };
        if (!fits(d)) { const alt = [0, 1, 2, 3].filter(fits).sort((i, j) => (DIRS[j][0] * dir.x + DIRS[j][1] * dir.z) - (DIRS[i][0] * dir.x + DIRS[i][1] * dir.z)); if (!alt.length) return false; d = alt[0]; }
        p.st = 'crack'; p.t = 0; p.crackT = W; p.dir = d; p.tilt = 0;
        const [x, z] = DIRS[d], a0 = V(p.x + x * PA, 0, p.z + z * PA), a1 = V(p.x + x * (PA + p.h), 0, p.z + z * (PA + p.h));
        p.lane = G.fx.teleLine(a0, a1, PA * 2 + 1.2, W, TELE);
        p.fallAt = this.t + W / this.rate();
        G.sfx.stoneGrind && G.sfx.stoneGrind(V(p.x, 2, p.z), 1.0); G.fx.dust(V(p.x, 1, p.z), V(0, 1, 0), 0x6a6470, 8);
        return true;
      }
      // pillars cracked fall when their time comes (host), and one falling crushes what is under it
      tickCracks() {
        for (const p of this.pillars) if (p.st === 'crack' && this.t >= p.fallAt) { p.st = 'fall'; p.t = 0; p.landed = false; if (p.lane) G.fx.endTeleLine(p.lane); p.lane = null; G.sfx.stoneGrind && G.sfx.stoneGrind(V(p.x, 3, p.z), 0.8); }
      }
      pillarLanded(p) {
        const P = Pl(), [x, z] = DIRS[p.dir], a0 = V(p.x + x * PA, 0, p.z + z * PA);
        for (let i = 0; i < 5; i++) { const q = a0.clone().addScaledVector(V(x, 0, z), p.h * (0.15 + i * 0.2)); G.fx.dust(q.clone().setY(0.3), V(0, 1, 0), 0x7a7268, 10); }
        G.fx.decal(a0.clone().addScaledVector(V(x, 0, z), p.h * 0.5).setY(0.03), V(0, 1, 0), 'crack', 6, true);
        G.sfx.explosion(a0, 1.4); G.sfx.rumble && G.sfx.rumble(0.8, 1); P.addShake(Math.max(0.2, 0.9 - hd(P.pos, a0) * 0.025));
        // in its lane
        this.area(() => { const rel = V(P.pos.x - a0.x, 0, P.pos.z - a0.z), along = rel.x * x + rel.z * z, off = Math.abs(rel.x * z - rel.z * x);
        if (along > -0.5 && along < p.h + 0.5 && off < PA + 0.6 && P.pos.y < 4) { this.hit(NUM.dmg.topple, 'aoe', P.pos.clone()); this.knock(V(z, 0, -x).multiplyScalar(Math.sign(rel.x * z - rel.z * x) || 1), 8, 5); } });
        // a lizard of the group on it falls off
        for (const b of BS.all ? BS.all() : [this]) if (b && b.pil === p && b.dropOff) b.dropOff();
      }
      // 柱倒し: it goes round behind a pillar near you, rears and throws its weight on it: it falls your way (two in the last phase)
      a_topple(a, dt) {
        const P = Pl();
        if (!a.pill) {
          const L = this.standing().filter((p) => p !== this.pil).map((p) => [p, Math.hypot(p.x - P.pos.x, p.z - P.pos.z)]).filter(([p, d]) => d < p.h + 3).sort((x, y) => x[1] - y[1]);
          if (!L.length) return true;
          a.pill = L[0][0]; const p = a.pill, to = V(P.pos.x - p.x, 0, P.pos.z - p.z).normalize();
          a.dir = to; a.spot = V(p.x - to.x * (PA + 2.6), 0, p.z - to.z * (PA + 2.6));
          if (!this.floorOK(a.spot.x, a.spot.z, 1)) a.spot.set(p.x - to.x * (PA + 2), 0, p.z - to.z * (PA + 2));
          a.st = 0;
        }
        const p = a.pill;
        if (p.st !== 'up' && p.st !== 'crack') return true;
        if (a.st === 0) {
          // there, at a run (a leap if it is far)
          const to = V(a.spot.x - this.bp.x, 0, a.spot.z - this.bp.z), d = to.length();
          this.lookAt.set(p.x, 3, p.z);
          if (d > 14 && !this.lp) { this.leapTo(a.spot, UP, a.dir, 0.8, 2.5, 'floor', () => this.landFx(3, 0.3)); a.st = 1; return false; }
          if (d < 1.2 || a.t > 4) { a.st = 1; return false; }
          this.walk(to, NUM.run, dt, 5);
          return false;
        }
        if (a.st === 1) { if (this.lp) return false; a.st = 2; a.t1 = a.t; this.yaw = Math.atan2(a.dir.x, a.dir.z); this.fwd.copy(a.dir); frameQ(this.up, this.fwd, this.q); if (!this.crackPillar(p, a.dir, 1.25)) return true; }
        const t = a.t - a.t1;
        // reared against it, its weight thrown on it (its belly bare a moment)
        this.pz.rear = t < 1.0 ? sstep(0, 0.6, t) * 0.8 : 0.2; this.pz.mouth = t > 0.5 && t < 1.2 ? 0.8 : 0; this.lookAt.set(p.x, 6, p.z);
        if (t > 0.95 && !a.slam) { a.slam = true; this.shiver = 0.5; G.sfx.monster(this.bp.clone().setY(3), 'roar', 0.7, 1.0); Pl().addShake(0.3); }
        // the last phase: a second one, by its tail
        if (this.phase >= 3 && !a.second && t > 0.6) { a.second = true; const q = this.standing().filter((x) => x !== p && x.st === 'up').sort((x, y) => Math.hypot(x.x - P.pos.x, x.z - P.pos.z) - Math.hypot(y.x - P.pos.x, y.z - P.pos.z))[0]; if (q) this.crackPillar(q, V(P.pos.x - q.x, 0, P.pos.z - q.z), 1.3); }
        return t > 2.6;
      }
      // 岩吐き: its throat sac swells and glows, its mouth opens: stones spat in an arc onto you and about you
      a_spit(a, dt) {
        const P = Pl(), J = this.J;
        if (!a.s) { a.s = 1; a.W = 0.95; a.n = this.phase >= 2 ? 5 : 3; a.i = 0; G.sfx.monster(this.bp.clone().setY(2), 'groan', 0.8, 0.9); }
        this.lookAt.copy(P.pos).setY(P.pos.y + 4);
        if (a.t < a.W) { this.pz.sac = sstep(0, a.W, a.t); this.pz.mouth = sstep(a.W * 0.5, a.W, a.t) * 0.9; this.pz.rear = this.mode === 'floor' ? 0.25 : 0; if (this.mode === 'floor') this.turnTo(P.pos, dt, 3); return false; }
        const gap = 0.22;
        while (a.i < a.n && a.t >= a.W + a.i * gap) {
          const lead = P.vel.clone().setY(0).multiplyScalar(a.i === 0 ? 0.5 : 0.9), ang = (a.i - (a.n - 1) / 2) * 0.5, r = a.i === 0 ? 0 : 3 + (a.i % 2) * 2.5;
          const T = P.pos.clone().add(lead).add(V(Math.sin(ang + this.yaw) * r, 0, Math.cos(ang + this.yaw) * r)); T.y = this.floorY(T.x, T.z) ?? 0;
          const M = J.head.localToWorld(V(0, -0.05, 1.4));
          this.throwRock(M, T, 1.05 + a.i * 0.06, 'spit', 2.5);
          this.pz.mouth = 1; J.head.rotation.x -= 0.15;
          a.i++;
        }
        this.pz.sac = Math.max(0, 1 - (a.t - a.W) * 1.2);
        return a.t > a.W + a.n * gap + 0.6;
      }
      turnTo(p, dt, rate) { const want = Math.atan2(p.x - this.bp.x, p.z - this.bp.z); this.yaw += clamp(U.wrapAngle(want - this.yaw), -rate * dt, rate * dt); this.fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); frameQ(this.up, this.fwd, this.q); }
      // a stone: thrown from M to land on T after ft s (or dropped from over T), its circle on the floor till then
      throwRock(M, T, ft, kind, r, delay, onP) {
        const o = this.objs.rocks.find((q) => !q.live); if (!o) return;
        o.onP = !!onP && !!delay; o.S = {}; o.live = true; o.kind = kind; o.t = -(delay || 0); o.ft = ft; o.T.copy(T); o.r = r; o.M = M.clone();
        o.v.set((T.x - M.x) / ft, (T.y - M.y) / ft + 0.5 * G_ACC * ft, (T.z - M.z) / ft);
        o.m.visible = !delay; o.m.position.copy(this.root.worldToLocal(M.clone())); o.m.scale.setScalar(kind === 'drop' ? 1.3 : 1);
        o.tele = o.onP ? null : G.fx.telegraph(T, r, ft + (delay || 0), TELE);
        o.spin = V(U.rand(-6, 6), U.rand(-6, 6), U.rand(-6, 6));
      }
      tickRocks(dt) {
        const P = Pl();
        for (const o of this.objs.rocks) {
          if (!o.live) continue;
          o.t += dt; if (o.t < 0) continue;
          // (one that falls on you: where you are as it starts to fall)
          if (o.onP) { o.onP = false; const q = P.pos.clone().addScaledVector(P.vel, 0.35).setY(0); if (this.floorOK(q.x, q.z)) { o.T.set(q.x, this.floorY(q.x, q.z) ?? 0, q.z); o.M.set(q.x, 16, q.z); o.v.set(0, (o.T.y - 16) / o.ft + 0.5 * G_ACC * o.ft, 0); } o.tele = G.fx.telegraph(o.T, o.r, o.ft / this.rate(), TELE); }   // (its fall is on its own clock: the circle full as it lands)
          o.m.visible = true;
          const k = Math.min(o.t, o.ft), p = o.M.clone().addScaledVector(o.v, k); p.y -= 0.5 * G_ACC * k * k;
          o.m.position.copy(this.root.worldToLocal(p)); o.m.rotation.x += o.spin.x * dt; o.m.rotation.y += o.spin.y * dt;
          if (Math.random() < dt * 20) G.fx.dust(p, V(0, 0, 0), 0x6a645c, 1);
          const S = o.S || (o.S = {}), on = () => this.hit(o.kind === 'drop' ? NUM.dmg.drop : NUM.dmg.rock, 'aoe', o.T.clone());
          if (o.t < o.ft && o.v.y - G_ACC * k < 0) this.downOn(S, o.kind === 'drop' ? o.T : V(p.x, o.T.y, p.z), o.kind === 'drop' ? o.r : 1.3, p.y - 0.6, { up: 2.4, arc: true }, on);
          if (o.t >= o.ft) {
            o.live = false; o.m.visible = false; if (o.tele) G.fx.endTelegraph(o.tele); o.tele = null;
            G.fx.explosion(o.T.clone().setY(o.T.y + 0.3), o.r * 0.7, 0x8a7a68, { decal: false, noSmoke: true }); G.fx.dust(o.T.clone().setY(o.T.y + 0.2), V(0, 1, 0), 0x7a7268, 10);
            G.fx.decal(o.T.clone().setY(o.T.y + 0.03), V(0, 1, 0), 'crack', o.r * 1.3, true); G.sfx.explosion(o.T, 0.55);
            this.area(() => { if (!S.air && hd(P.pos, o.T) < o.r && Math.abs(P.pos.y - o.T.y) < 2.4) on(); }, S, 0, { air: false });
          }
        }
      }
      // 這い突進: belly to the floor, claws scraping, a lane - and it runs it flat out (twice from phase 2). A pillar in the way stops it
      // dazed (a standing one cracks and falls the way it ran)
      a_charge(a, dt) {
        const P = Pl();
        if (!a.s) { a.s = 1; a.n = this.phase >= 2 ? 2 : 1; a.i = 0; this.chargeAim(a, 0.85); }
        const t = a.t - a.t0;
        if (t < a.W) {
          this.pz.flat = 1; this.pz.mouth = 0.3; this.turnTo(this.bp.clone().add(a.dir), dt, 6); this.lookAt.copy(this.bp).addScaledVector(a.dir, 10);
          if (Math.random() < dt * 15) G.fx.dust(this.bp.clone().addScaledVector(a.dir, -2).setY(0.2), V(-a.dir.x, 0.5, -a.dir.z), 0x6c665e, 2);
          return false;
        }
        if (!a.end) {
          this.pz.flat = 1; this.pz.mouth = 0.55;
          const x0 = this.bp.x, z0 = this.bp.z, step = 24 * dt;
          const nx = x0 + a.dir.x * step, nz = z0 + a.dir.z * step;
          // the pillars (standing or lying) and the hall's walls
          const blk = this.world.query(nx + a.dir.x * 2.6 - 1.2, 0.3, nz + a.dir.z * 2.6 - 1.2, nx + a.dir.x * 2.6 + 1.2, 1.2, nz + a.dir.z * 2.6 + 1.2);
          const pil = blk.find((c) => c.fbp);
          if (pil || !this.floorOK(nx + a.dir.x * 2.5, nz + a.dir.z * 2.5, 1) || !this.inHall(nx, nz, 3) || a.ran > 30) {
            a.end = true; a.tE = a.t;
            if (pil) {
              // into a pillar: it reels, dazed
              this.stunT = 1.8; this.kickRoll = 0.35; G.sfx.explosion(this.bp, 1.0); Pl().addShake(0.6); G.fx.dust(this.bp.clone().addScaledVector(a.dir, 3).setY(1.5), V(-a.dir.x, 0.4, -a.dir.z), 0x7a7268, 16);
              G.sfx.monster(this.bp.clone().setY(2), 'groan', 0.7, 1.1);
              const p = this.pillars.find((q) => q.st === 'up' && Math.hypot(q.x - (nx + a.dir.x * 2.6), q.z - (nz + a.dir.z * 2.6)) < PR + 1.6);
              if (p) this.crackPillar(p, a.dir, 0.9);
              a.dazed = true;
            }
            return false;
          }
          this.bp.set(nx, this.floorY(nx, nz) ?? 0, nz); a.ran = (a.ran || 0) + step;
          this.each(a, a.i, { hitP: false }, () => { if (!a.hitP && hd(P.pos, this.bp.clone().addScaledVector(a.dir, 1.5)) < 2.6 && P.pos.y < this.bp.y + 2.4) { a.hitP = true; this.hit(NUM.dmg.charge, 'melee', P.pos.clone()); const sd = V(-a.dir.z, 0, a.dir.x); if ((P.pos.x - this.bp.x) * sd.x + (P.pos.z - this.bp.z) * sd.z < 0) sd.negate(); this.knock(sd.addScaledVector(a.dir, 0.6).normalize(), 10, 4.5); } });
          if (Math.random() < dt * 25) G.fx.dust(this.bp.clone().addScaledVector(a.dir, -2.5).setY(0.2), V(-a.dir.x, 0.6, -a.dir.z), 0x6c665e, 2);
          return false;
        }
        const rest = a.dazed ? 1.8 : 0.5;
        this.pz.flat = a.t - a.tE < 0.3 ? 1 : 0; this.pz.mouth = a.dazed ? 0.7 : 0;
        if (a.t - a.tE > rest) {
          if (!a.dazed && ++a.i < a.n) { a.end = false; a.hitP = false; a.ran = 0; this.chargeAim(a, 0.85); return false; }
          return true;
        }
        return false;
      }
      chargeAim(a, W) {
        const P = Pl(); a.t0 = a.t; a.W = W;
        a.dir = V(P.pos.x - this.bp.x, 0, P.pos.z - this.bp.z).normalize();
        const from = this.bp.clone(); let L = 6;
        while (L < 30 && this.inHall(from.x + a.dir.x * L, from.z + a.dir.z * L, 3) && this.floorOK(from.x + a.dir.x * L, from.z + a.dir.z * L)) L += 1;
        this.tl(a, G.fx.teleLine(from.clone().setY(0), from.clone().addScaledVector(a.dir, L).setY(0), 5.2, W, TELE));
        G.sfx.monster(this.bp.clone().setY(1), 'hiss', 0.6, 1.0); G.sfx.attackWind && G.sfx.attackWind(this.bp, true);
      }
      // 落石: up onto a pillar near you, wound about its head; it shakes the pillar and stones fall round it and on you
      a_rockfall(a, dt) {
        const P = Pl();
        if (!a.pill) {
          const L = this.standing().map((p) => [p, Math.hypot(p.x - P.pos.x, p.z - P.pos.z)]).sort((x, y) => x[1] - y[1]);
          if (!L.length) return true;
          a.pill = L[0][0]; const p = a.pill, to = V(P.pos.x - p.x, 0, P.pos.z - p.z).normalize();
          this.leapTo(V(p.x, p.h, p.z), UP, to, 0.9, 3.5, 'top', () => { this.landFx(2, 0.3); });
          this.pil = p;
        }
        const p = a.pill;
        if (this.lp) return false;
        if (p.st !== 'up') { this.leaveWall(); return true; }
        if (!a.t1) { a.t1 = a.t; this.pil = p; this.mode = 'top'; }
        const t = a.t - a.t1;
        this.pz.coil = sstep(0, 0.5, t); this.pz.rear = 0.35; this.pz.tuck = 1; this.lookAt.copy(P.pos);
        this.turnTo(P.pos, dt, 2);
        // the pillar sways under its weight
        p.glow = 0.3 + 0.2 * Math.sin(t * 12);
        if (t > 0.5 && t < 3.0) { this.pz.mouth = 0.4 + 0.3 * Math.sin(t * 8); if (Math.random() < dt * 3) Pl().addShake(0.12); }
        if (!a.drops && t > 0.6) {
          a.drops = true;
          const n = this.phase >= 3 ? 9 : 7;
          for (let i = 0; i < n; i++) {
            let T;
            if (i % 3 === 0) T = P.pos.clone(); else { const ang = U.rand(0, Math.PI * 2), r = U.rand(3.5, 12); T = V(p.x + Math.sin(ang) * r, 0, p.z + Math.cos(ang) * r); }
            if (!this.floorOK(T.x, T.z)) continue;
            T.y = this.floorY(T.x, T.z) ?? 0;
            const d = i * 0.28;
            this.throwRock(V(T.x, 16, T.z), T, 1.05, 'drop', 2.0, d, i % 3 === 0);
          }
          G.sfx.rumble && G.sfx.rumble(2, 0.8); G.sfx.stoneGrind && G.sfx.stoneGrind(V(p.x, p.h, p.z), 2.0);
        }
        if (t > 3.6) { this.pz.coil = 0; this.pz.tuck = 0; this.wallT = 0; this.leaveWall(); return true; }
        return false;
      }
      // 擬態: it goes still as stone on a pillar's side (or by one) and waits; its eye catches the light, its breath, sand runs off it.
      // Shot, it is found (and takes more a while); else it springs out at you
      a_camo(a, dt) {
        const P = Pl();
        if (!a.s) {
          a.s = 1;
          // a pillar away from you to hide on (else where it stands)
          const L = this.standing().filter((p) => p !== this.pil).map((p) => [p, Math.hypot(p.x - P.pos.x, p.z - P.pos.z)]).filter(([, d]) => d > 8 && d < 26).sort((x, y) => y[1] - x[1]);
          if (L.length) {
            const p = L[0][0], away = V(p.x - P.pos.x, 0, p.z - P.pos.z).normalize(), side = V(-away.z, 0, away.x);
            const ws = this.wallSpot(p, V(p.x, 0, p.z).add(away.clone().multiplyScalar(4)).add(side.multiplyScalar(Math.random() < 0.5 ? 3 : -3)), 7);
            this.leapTo(ws.bp, ws.n, V(0, -1, 0), 0.85, 2.5, 'wall', () => { this.pil = p; });
            a.pill = p;
          }
          G.sfx.monster(this.bp.clone(), 'hiss', 0.5, 0.6);
        }
        if (this.lp) return false;
        if (a.pill && a.pill.st !== 'up' && !a.out) { this.pz.camo = 0; this.leaveWall(); return true; }
        if (!a.t1) { a.t1 = a.t; a.hold = U.rand(2.6, 3.6); }
        const t = a.t - a.t1;
        if (!a.out) {
          this.pz.camo = sstep(0, 1.0, t); this.pz.look = 0.3; this.pz.plates = 0;
          a.hidden = t > 0.9;
          if (a.hidden && !this._camoTip) { this._camoTip = true; G.ui.toastSmall('🦎 柱に化けた'); }
          if (t > a.hold || a.found) {
            a.out = true; a.t2 = a.t; this.pz.camo = 0; a.hidden = false;
            if (!a.found) { a.T = this.aimFloor(P.pos); this.tl(a, G.fx.telegraph(a.T, 4, 0.65 + 0.55, TELE)); G.sfx.monster(this.bp.clone(), 'screech', 0.6, 1.1); for (const e of this.J.eyes) e.glint.visible = true; this.glintT = 0.4; }
          }
          return false;
        }
        const t2 = a.t - a.t2;
        if (a.found) { if (t2 > 0.1 && !a.fell) { a.fell = true; this.dropOff(); } return t2 > 1.6 && !this.lp; }
        this.lookAt.copy(a.T); this.pz.mouth = 1;
        if (t2 > 0.65 && !a.go) { a.go = true; const to = V(a.T.x - this.bp.x, 0, a.T.z - this.bp.z).normalize(); this.leapTo(a.T.clone().addScaledVector(to, -0.8), UP, to, 0.55, 1.8, 'floor', null); }
        if (a.go && !this.lp && !a.hit) {
          a.hit = true; this.landFx(4, 0.7);
          this.area(() => { if (hd(P.pos, a.T) < 4 && P.pos.y < a.T.y + 2.4) { this.hit(NUM.dmg.ambush, 'aoe', a.T.clone()); const k = V(P.pos.x - a.T.x, 0, P.pos.z - a.T.z); if (k.lengthSq() < 0.01) k.copy(this.fwd); this.knock(k.normalize(), 8, 5); } });
          a.tE = a.t;
        }
        return a.hit && a.t - a.tE > 0.8;
      }
      found(a) {
        a.found = true; this.revealT = NUM.revealT; this.pz.camo = 0;
        G.sfx.monster(this.bp.clone(), 'screech', 0.8, 1.1);
        G.fx.explosion(this.J.head.getWorldPosition(V()), 1.5, 0xd0c8b8, { decal: false, noSmoke: true });
      }
      // 背板回転: its plates stand up, it spins flat on its belly and slides at you, its tail swung round, breaking what it meets; then it lies
      // belly up a moment, dizzy
      a_spin(a, dt) {
        const P = Pl();
        if (!a.s) { a.s = 1; a.W = 1.5; this.tl(a, G.fx.telegraph(this.bp, 9.5, a.W, TELE)); G.sfx.stoneGrind && G.sfx.stoneGrind(this.bp, 1.0); this.shiver = 1; }
        if (a.t < a.W) { if (!a.s2 && a.t > a.W * 0.55) { a.s2 = 1; G.sfx.monster(this.bp.clone().setY(1), 'hiss', 0.55, 1.0); } this.pz.plates = sstep(0, a.W * 0.6, a.t); this.pz.crouch = 1; this.pz.curl = -1.2 * sstep(0, a.W, a.t); this.pz.tuck = 0.5; this.lookAt.copy(P.pos); return false; }
        const RT = 3.2;
        if (a.t < a.W + RT) {
          // flat to the floor, its plates up like blades, it spins on its belly - the tail whipping round - and slides at you
          this.pz.plates = 1; this.pz.flat = 1; this.pz.crouch = 0; this.pz.tuck = 1; this.pz.curl = 0.9; this.pz.look = 0; this.pz.mouth = 0.5;
          if (!a.dir) a.dir = V(P.pos.x - this.bp.x, 0, P.pos.z - this.bp.z).normalize();
          const to = V(P.pos.x - this.bp.x, 0, P.pos.z - this.bp.z).normalize(); a.dir.lerp(to, Math.min(1, dt * 1.2)).normalize();
          const sp = 7, nx = this.bp.x + a.dir.x * sp * dt, nz = this.bp.z + a.dir.z * sp * dt;
          const blk = this.world.query(nx - 2, 0.3, nz - 2, nx + 2, 3, nz + 2).filter((c) => c.fbp);
          if (blk.length || !this.inHall(nx, nz, 4) || !this.floorOK(nx + a.dir.x * 2.5, nz + a.dir.z * 2.5, 1)) {
            // it glances off (a standing pillar its tail meets goes over)
            const p = this.pillars.find((q) => q.st === 'up' && Math.hypot(q.x - nx, q.z - nz) < PR + 2.5); if (p) this.crackPillar(p, a.dir, 0.8);
            a.dir.set(-a.dir.x + U.rand(-0.4, 0.4), 0, -a.dir.z + U.rand(-0.4, 0.4)).normalize(); G.sfx.explosion(this.bp, 0.8); Pl().addShake(0.3);
          } else this.bp.set(nx, this.floorY(nx, nz) ?? 0, nz);
          this.yaw += dt * 11; this.fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); frameQ(this.up, this.fwd, this.q); this.qv.copy(this.q);
          if (Math.random() < dt * 30) G.fx.dust(this.bp.clone().setY(0.2), V(U.rand(-1, 1), 0.8, U.rand(-1, 1)), 0x6c665e, 2);
          if ((a.rg = (a.rg || 0) - dt) <= 0) { a.rg = 0.5; G.fx.ring(this.bp.clone().setY(0.06), 9, TELE, 0.45); }
          // its body, and its tail swung round (jump it)
          this.each(a, 0, { hitCd: 0 }, () => {
            if (!((a.hitCd = (a.hitCd || 0) - dt) <= 0 && Math.abs(P.pos.y - this.bp.y) < 2.4)) return;
            const tip = this.J.by.T7.getWorldPosition(V()), mid = this.J.by.T3.getWorldPosition(V()), tb = this.tailBase();
            const body = hd(P.pos, this.bp) < 3.0, tail = !this.pAir() && Math.min(this.segD(P.pos, tb, mid), this.segD(P.pos, mid, tip)) < 1.5;
            if (body || tail) { a.hitCd = 0.8; this.hit(NUM.dmg.spin, 'melee', P.pos.clone()); const k = V(P.pos.x - this.bp.x, 0, P.pos.z - this.bp.z).normalize(); this.knock(k, 9, 5); }
          });
          if (!a.broke) for (const p of this.standing()) { const tip = this.J.by.T5.getWorldPosition(V()); if (Math.hypot(tip.x - p.x, tip.z - p.z) < PR + 0.6) { a.broke = true; this.crackPillar(p, V(p.x - this.bp.x, 0, p.z - this.bp.z), 1.0); break; } }
          if ((a.snd = (a.snd || 0) - dt) <= 0) { a.snd = 0.45; G.sfx.whoosh && G.sfx.whoosh(0.35, 1, false); G.sfx.stoneGrind && G.sfx.stoneGrind(this.bp, 0.4); }
          return false;
        }
        // stopped, over on its back, dizzy
        const t = a.t - a.W - RT;
        this.pz.flat = 0; this.pz.curl = 0; this.pz.plates = 0.35; this.pz.tuck = t < 1.8 ? 1 : 0; this.pz.roll = t < 1.8 ? Math.PI * 0.85 : 0; this.pz.mouth = t < 1.8 ? 0.6 : 0;
        if (!a.dz) { a.dz = true; this.stunT = 2.0; G.sfx.monster(this.bp.clone().setY(1), 'groan', 0.8, 1.0); }
        if (t > 2.4) { this.pz.roll = 0; this.pz.tuck = 0; return true; }
        return false;
      }
      // 移る: up onto a pillar's side (it watches from there a while, then comes down or attacks from there)
      a_perch(a, dt) {
        const P = Pl();
        if (!a.s) {
          a.s = 1; this.lastPerch = this.t;
          const L = this.standing().map((p) => [p, Math.hypot(p.x - this.bp.x, p.z - this.bp.z)]).filter(([, d]) => d < 24).sort((x, y) => x[1] - y[1]);
          if (!L.length) return true;
          const p = L[Math.min(L.length - 1, Math.floor(Math.random() * 2))][0], ws = this.wallSpot(p, P.pos, U.rand(6.6, 8));
          this.leapTo(ws.bp, ws.n, V(0, -1, 0), 0.8, 2.2, 'wall', () => { this.pil = p; this.landFx(1.5, 0.15); G.sfx.monster(this.bp.clone(), 'hiss', 0.7, 0.8); });
        }
        void dt;
        if (this.lp) return false;
        this.wallT = U.rand(0.6, 1.2); this.cd = 0.3;
        return true;
      }
      // ---------------------------------------------------------------- the fall: it reels and drops from where it clings, rolls onto
      // its back, its legs slow; the plates come off its back one by one, its colour goes to stone and its pillars sink
      kill() {
        if (this.dead) return;
        super.kill();
        this.deathT = 0; if (this.act && this.act.held) this.letGo(false); this.tgA = null; this.tg.alive = false;
        for (const o of this.objs.rocks) { if (o.tele) G.fx.endTelegraph(o.tele); o.live = false; o.m.visible = false; }
        for (const p of this.pillars) if (p.lane) { G.fx.endTeleLine(p.lane); p.lane = null; }
        if (this.mode !== 'floor' && !this.lp) this.dropOff();
      }
      updateDeath(dt) {
        this.deathT += dt; this.t += dt;
        const t = this.deathT, J = this.J, P = Pl();
        if (this.o) this.root.position.copy(this.o);
        if (this.lp) this.tickLeap(dt);
        if (!this._d0) { this._d0 = true; G.sfx.monster(this.bp.clone().setY(2), 'die', 0.7, 1.3); P.addShake(0.6); this.act = null; this.lookAt.copy(this.bp).add(V(0, 8, 0)); }
        this.pz.mouth = t < 2.5 ? 1 : 0.4; this.pz.rear = t < 0.8 ? 0.5 : 0; this.pz.plates = 0; this.pz.wheel = 0; this.pz.flat = 0; this.pz.coil = 0; this.pz.crouch = 0;
        this.pz.roll = t > 1.0 && !this.lp ? Math.PI * 0.9 * sstep(1.0, 2.2, t) : 0; this.pz.tuck = t > 1.4 ? 1 : 0; this.pz.curl = Math.sin(t * 6) * 0.4 * Math.max(0, 1 - t / 3);
        this.pz.camo = sstep(3.2, 6.0, t); this.pz.look = 0;
        if (t > 1.0 && t < 1.1 && !this._d1) { this._d1 = true; this.landFx(4, 0.6); }
        // the plates come off
        J.plates.forEach((p, i) => {
          const t0 = 2.0 + i * 0.12, k = clamp((t - t0) / 1.0, 0, 1);
          if (k > 0) { p.j.position.y += dt * (2.5 - k * 3) * (k < 1 ? 1 : 0); p.j.rotation.z += dt * (i % 2 ? 2 : -2) * (1 - k); if (!p.off) { p.off = true; G.fx.dust(p.j.getWorldPosition(V()), V(0, 1, 0), 0x7a7268, 3); if (i % 4 === 0) G.sfx.impact && G.sfx.impact(p.j.getWorldPosition(V()), 'stone'); } }
        });
        if (t > 2.6) for (const p of this.pillars) if (p.st === 'up' || p.st === 'lie' || p.st === 'crack' || p.st === 'rise') { p.st = 'sink'; p.t = 0; p.y0 = p.y; }
        if (t > 4.4 && !this._d2) { this._d2 = true; G.sfx.monster(this.bp.clone().setY(1), 'groan', 0.5, 0.9); }
        this.tickPillars(dt);
        this.pose(dt);
        this.vis(dt);
        this.putPillars(); this.syncCols();
        if (t > 7.2) {
          for (const p of this.pillars) { if (p.cols) { p.cols.up.alive = false; for (const q of p.cols.lie) q.alive = false; } }
          G.sfx.bell(); this.dispose(); BS.active = null; BS.defeated(this);
          return true;
        }
        return false;
      }
      extraDispose() {
        for (const o of this.objs.rocks) { if (o.tele) G.fx.endTelegraph(o.tele); o.live = false; }
        for (const p of this.pillars || []) { if (p.lane) G.fx.endTeleLine(p.lane); if (p.cols) { p.cols.up.alive = false; for (const q of p.cols.lie) q.alive = false; } }
        const P = Pl(); if (P && P.dragT > 0 && this.act && this.act.held) P.dragT = 0;
      }
      // the codex's pose: on the floor, its head up
      showPose() {
        this.mode = 'floor'; this.bp.set(this.pos.x, 0, this.pos.z); this.up.set(0, 1, 0); this.fwd.set(0, 0, -1); this.yaw = Math.PI;
        frameQ(this.up, this.fwd, this.q); this.qv.copy(this.q);
        this.pz.camo = 0; this.lookAt.copy(this.bp).add(V(0, 2.5, -10));
        for (const k in this.pz) this.pv[k] = this.pz[k];
        this.J.st.position.x = 0;
        this.pose(0.016);
      }
    }
    // the pillars' cracks fall on the host's clock (in its frame, after its attack)
    { const up0 = Monitor.prototype.tickPillars; Monitor.prototype.tickPillars = function (dt) { if (!this._pup) this.tickCracks(); return up0.call(this, dt); }; }
    // ---- the attacks it picks among (fboss_test forces each in turn; multiboss.js: the plain ones may run beside another's big move)
    // modes: where it may start it (f the floor, w a pillar's side, t a pillar's top)
    const ATK = [
      { k: 'pounce', ph: 1, w: 2.2, min: 5, max: 26, modes: 'fwt', plain: true },
      { k: 'tongue', ph: 1, w: 1.8, min: 6, max: 20, modes: 'fw', plain: true },
      { k: 'sweep', ph: 1, w: 2.0, max: 10, modes: 'f', plain: true },
      { k: 'spit', ph: 1, w: 1.6, min: 8, modes: 'fwt', plain: true },
      { k: 'charge', ph: 1, w: 1.6, min: 8, max: 32, modes: 'f', plain: true },
      { k: 'perch', ph: 1, w: 0.9, min: 6, modes: 'f', plain: true },
      { k: 'topple', ph: 2, w: 1.7, modes: 'f' },
      { k: 'rockfall', ph: 2, w: 1.2, max: 24, modes: 'f' },
      { k: 'camo', ph: 2, w: 1.0, modes: 'f' },
      { k: 'spin', ph: 3, w: 1.7, max: 30, modes: 'f' },
    ];
    BS.CLS[ID] = Monitor;
    BS.Monitor = Monitor;
    // ---- a group: its big moves one at a time like the others (multiboss.js)
    if (BS.isBig) { const ib = BS.isBig; BS.isBig = function (b, a) { if (b instanceof Monitor) return !!a && !(ATK.find((q) => q.k === a.k) || {}).plain && a.k !== 'roar'; return ib.apply(this, arguments); }; }
    // ---- the shaders of its body made with the hall's own (warmup.js lateKit)
    if (G.Warm && G.Warm.lateKit) {
      const lk = G.Warm.lateKit;
      G.Warm.lateKit = function () {
        const kit = lk.apply(this, arguments);
        try { const w = G.world; if (kit && w && (w.fbpSlots || w.abyssIds && w.abyssIds.includes(ID)) && BS.buildModelOnly) { const m = BS.buildModelOnly(ID, 5); if (m) { m.root.traverse((o) => { o.visible = true; o.frustumCulled = false; }); kit.add(m.root); } } } catch (e) { /* made at the fight's start */ }
        return kit;
      };
    }
    // ---- the entry, its depth and its element
    const def = { id: ID, name: '柱渡りの大蜥蜴', title: 'THE PILLAR STALKER', icon: '🦎', field: true,
      desc: '石柱の海の柱に張りついて暮らす大蜥蜴。背の六角の石板は柱の頭と同じ石で、動かずにいると柱の模様と見分けがつかない。',
      mech: ['腹・開いた口の中・尾の付け根が弱点', '舌に捕まったら舌を撃つ', '尾の薙ぎは跳んで避ける', '柱は倒れる向きに線が出る', '突進は柱に当たると止まる', 'HP65%で柱に化ける', 'HP30%で背の板を立てて転がる'] };
    if (!G.BOSS_BY_ID[ID]) G.BOSSES.push(def);
    G.BOSS_BY_ID[ID] = G.BOSSES.find((b) => b.id === ID);
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['earth', 'ice'];
    BS.fbPillars = { NUM, VAR };
  }
  // its field's own guardian: met in every guardian's hall of the sea of pillars (runplan.js R.FIELD_BOSS; its depth's strength from there)
  { const R0 = (G.Run = G.Run || {}); (R0.FIELD_BOSS = R0.FIELD_BOSS || {}).pillars = ID; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);
})();
