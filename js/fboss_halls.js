'use strict';
// 大回廊 (halls)'s own guardian: 六つ腕の空鎧 (fb_halls). The suits of armour that stand along the great gallery, come together into one
// hollow giant some eight metres tall: two trunks one on the other, six arms (sword, hammer, spear, shield, crossbow, a bare gauntlet),
// three helms. Nothing inside: a cold light shows through every joint and slit.
//  - The hall: its own arena 'gallery' (two rows of tall pillars, the decorative suits on their plinths behind them and at the far end, a
//    runner down the middle). The suits are drawn from this file into the world (no dice drawn); in the opening they turn their heads, step
//    down, walk in and fly apart into the giant's pieces.
//  - The body: root (its place only, never turned) -> yaw (its facing) -> hips -> legs, the lower trunk -> waist. The upper trunk (J.up)
//    is a child of the root too: it is set on the waist every frame, and in the last phase it tears off and floats on its own.
//    Pieces that fly (the opening, the scattering, an arm shot off, an arm put back, the fall) are worked out in the world and written
//    back as local transforms under the same parents: a shared game sends them like any other pose.
//  - Arms: each a target of its own (what it takes goes on to the guardian at a share); one shot off takes its move away until the next
//    phase, when it flies back to its socket. Weak points: the light in each helm, the socket of each arm (both head hits).
//  - The moves: one per arm and more (see ATK at the end). Each arm about to strike lights up at its socket first.
(function () {
  const ID = 'fb_halls';
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
  const PI = Math.PI;
  // ---------------------------------------------------------------- the numbers (all in one place)
  const NUM = {
    hp: 4550,                    // base health (R.TIER_POW.halls: the middle depths' big guardians)
    armK: 0.055,                 // one arm's health, of the guardian's
    armShare: 0.6,               // what an arm takes goes on to the guardian at this share
    guardK: 0.12,                // what the raised shield lets through
    grabFree: 0.25,              // of the gauntlet's health shot into it while it holds you: it lets go
    phase: [2 / 3, 1 / 3],         // health left at phase 2 / phase 3
    walk: 2.3,                   // its walking speed (m/s)
    dmg: { sweep: 26, slam: 30, ring: 18, thrust: 28, bolt: 12, bash: 26, grab: 8, grabTick: 3, toss: 16, stomp: 24, land: 28, plate: 12, spin: 24, pincer: 26 },
  };
  // ---------------------------------------------------------------- the hall (76 x 76; z grows towards the way in)
  const PIL_X = 13, PIL_Z = [13, 27, 41, 55];
  const STANDS = [[-17, 20, 1], [-17, 34, 1], [-17, 48, 1], [17, 20, -1], [17, 34, -1], [17, 48, -1], [-8, 7, 0], [8, 7, 0]]; // [dx from the middle, z, faces +x / -x / +z]
  const FIG_S = 0.28; // a standing suit to the giant
  // when each suit flies apart in the opening (by its plinth: the far end's two first, then the sides')
  const STAND_AT = [3.8, 4.04, 4.28, 3.92, 4.16, 4.4, 3.3, 3.55];
  function gallery(w, rng, W, AD, cx, cz) {
    const LG = G.LevelGen, H = LG._, PR = G.Props;
    for (const z of PIL_Z) for (const sx of [-1, 1]) { const x = cx + sx * PIL_X; LG.pillar(w, x, z, 0, 14, 1.9); w.bossPillars.push(V(x, 0, z)); }
    // the runner down the middle, its trims; the braziers along it
    w.visual('cloth', cx - 3, 0.01, 5, cx + 3, 0.04, AD - 6, { uv: 3, grad: false });
    w.visual('trim', cx - 3.3, 0.005, 5, cx - 3, 0.05, AD - 6, { uv: 1, grad: false }); w.visual('trim', cx + 3, 0.005, 5, cx + 3.3, 0.05, AD - 6, { uv: 1, grad: false });
    for (const z of [20, 48]) for (const sx of [-1, 1]) PR.brazier(w, cx + sx * 5.5, 0, z, 0.85, true);
    // the plinths (the suits on them are drawn below, standSuits)
    const st = [];
    for (const [dx, z, f] of STANDS) {
      const x = cx + dx;
      w.solid('trim', x - 0.95, 0, z - 0.95, x + 0.95, 0.42, z + 0.95, { uv: 1 });
      w.solid('block', x - 0.8, 0.42, z - 0.8, x + 0.8, 0.55, z + 0.8, { uv: 1 });
      const col = w.addCollider(x - 0.42, 0.55, z - 0.42, x + 0.42, 2.85, z + 0.42, { surf: 'metal' });
      st.push({ x, z, y: 0.55, ry: f === 0 ? 0 : f > 0 ? PI / 2 : -PI / 2, col });
    }
    // banners on the side walls, racks of arms at the far corners
    if (!w.mats.biome.outdoor) for (let z = 14; z < AD - 10; z += 14) { PR.banner(w, 0, 10, z, 'px', 6, 0x2a1a14); PR.banner(w, W, 10, z, 'nx', 6, 0x2a1a14); }
    PR.weaponRack(w, 5, 5, 0, true); PR.weaponRack(w, W - 5, 5, 0, true);
    // cold light from high up over the gallery, the braziers' warm below it
    for (const z of [16, 36, 56]) w.addLight(cx, 13, z, { flame: 0, intensity: 5, range: 24, color: '#8fa8c8', emit: false, prio: 0.7, steady: true });
    w.fbHalls = { stands: st, cx, cz };
    w.bossHome = V(cx, 0, cz);
    standSuits(w);
    void rng; void H;
  }
  // ---------------------------------------------------------------- a fixed random for shapes (the same on every machine)
  function rnd32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------------------------------------------------------------- the surface: old plate, tarnished, scratched, pitted, rust in its
  // hollows (gfx.js bakes it)
  const PLATE_SRC = [512, 0.7, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 3., 41.), n2 = fbm(uv, 12., 42.), n3 = fbm(uv, 40., 43.);
  vec3 dv = voro(uv, 6., 44.); float dent = smoothstep(.55, .0, dv.x);
  float scr = smoothstep(.86, .97, ridge(uv + vec2(n2 * .02, 0.), 9., 45.)) * smoothstep(.4, .7, fbm(uv, 4., 46.));
  float scr2 = smoothstep(.9, .985, ridge(vec2(uv.y, uv.x) + n1 * .03, 17., 47.)) * .6;
  vec3 pv = voro(uv, 64., 48.); float pit = smoothstep(.2, .0, pv.x) * step(.7, pv.z);
  float rust = smoothstep(.58, .76, fbm(uv, 6., 49.) + (n3 - .5) * .3);
  float tarn = smoothstep(.25, .8, n1);
  h = .5 + dent * .07 - (scr + scr2) * .05 - pit * .12 + rust * .04 + (n3 - .5) * .03;
  vec3 c = mix(vec3(.78, .77, .74), vec3(.5, .48, .45), tarn);
  c *= .9 + (n2 - .5) * .18;
  c = mix(c, vec3(.34, .19, .09) * (.75 + n3 * .5), rust * .8);
  c += (scr + scr2) * .2 * (1. - rust);
  c *= 1. - pit * .6;
  col = S(c);
  rough = .34 + tarn * .22 + rust * .45 - (scr + scr2) * .15 + (n2 - .5) * .1; metal = 0.;
}`];
  let TX = null;
  const plateTex = () => {
    if (TX !== null) return TX;
    const X = G.GFX; TX = null;
    if (X && X.EXSRC && X.tex) { if (!X.EXSRC.fbPlate) X.EXSRC.fbPlate = PLATE_SRC; TX = X.tex('fbPlate'); }
    return TX || (TX = false);
  };
  // the cloth of its surcoat: faded red, a pale tower on it, its hem torn (drawn once)
  let CLOTH = null;
  function clothTex() {
    if (CLOTH) return CLOTH;
    const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'), r = rnd32(17);
    x.fillStyle = '#d8d0c8'; x.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '40,30,25' : '255,250,240'},${0.04 + r() * 0.05})`; x.fillRect(r() * 128, r() * 256, 1 + r() * 3, 1 + r() * 8); }
    // the tower: a pale charge, worn
    x.fillStyle = 'rgba(240,226,190,0.55)'; x.fillRect(46, 70, 36, 70); for (let i = 0; i < 3; i++) x.fillRect(42 + i * 15, 58, 10, 14); x.fillStyle = 'rgba(30,20,15,0.6)'; x.fillRect(58, 112, 12, 28);
    // the torn hem and the holes: cut out
    x.globalCompositeOperation = 'destination-out';
    x.beginPath(); x.moveTo(0, 256); for (let i = 0; i <= 16; i++) x.lineTo(i * 8, 256 - 14 - r() * 46); x.lineTo(128, 256); x.closePath(); x.fill();
    for (let i = 0; i < 7; i++) { x.beginPath(); x.ellipse(r() * 128, 60 + r() * 160, 2 + r() * 6, 3 + r() * 9, r() * 3, 0, 7); x.fill(); }
    x.globalCompositeOperation = 'source-over';
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return (CLOTH = t);
  }

  // ---------------------------------------------------------------- shapes (made once)
  const GEO = {};
  const once = (k, f) => GEO[k] || (GEO[k] = f());
  const Mx = (x, y, z, rx, ry, rz, sx, sy, sz) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), V(sx ?? 1, sy ?? sx ?? 1, sz ?? sx ?? 1));
  // several shapes into one: [[geometry, matrix or null, grey or [r, g, b]]] (position, normal, uv, colour)
  function merge(list) {
    let n = 0; for (const it of list) n += it[0].attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), idx = [];
    const nm = new THREE.Matrix3(), v = V(), w = V(); let base = 0;
    for (const [g, m, c0] of list) {
      if (!g.attributes.normal) g.computeVertexNormals();
      const p = g.attributes.position, no = g.attributes.normal, u = g.attributes.uv, cc = g.attributes.color, c = c0 === undefined ? 1 : c0;
      const cr = typeof c === 'number' ? c : c[0], cg = typeof c === 'number' ? c : c[1], cb = typeof c === 'number' ? c : c[2];
      if (m) nm.getNormalMatrix(m);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i); w.fromBufferAttribute(no, i);
        if (m) { v.applyMatrix4(m); w.applyMatrix3(nm).normalize(); }
        const k = base + i; pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z; nor[k * 3] = w.x; nor[k * 3 + 1] = w.y; nor[k * 3 + 2] = w.z;
        uv[k * 2] = u ? u.getX(i) : 0; uv[k * 2 + 1] = u ? u.getY(i) : 0;
        col[k * 3] = cr * (cc ? cc.getX(i) : 1); col[k * 3 + 1] = cg * (cc ? cc.getY(i) : 1); col[k * 3 + 2] = cb * (cc ? cc.getZ(i) : 1);
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) idx.push(base + i);
      base += p.count;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx); g.computeBoundingSphere();
    return g;
  }
  // a shell turned about y: prof = [[r, y], ...] its outside from the top down; t its thickness (the inside comes back up, dark); the
  // seam at its back. o: { t, segs, sx, sz, phi0, phiL, fn(v, j) (j: the profile point), uv: [u, v] }
  function shell(prof, o) {
    o = o || {}; const t = o.t ?? 0.05, segs = o.segs || 28, np = prof.length;
    const pts = prof.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
    if (t > 0) { for (let i = np - 1; i >= 0; i--) pts.push(new THREE.Vector2(Math.max(0.001, prof[i][0] - t), prof[i][1] + (i === 0 ? -t * 0.3 : 0))); pts.push(pts[0].clone()); }
    const full = o.phiL === undefined;
    const g = new THREE.LatheGeometry(pts, segs, o.phi0 ?? PI, o.phiL ?? PI * 2), p = g.attributes.position, n = pts.length, col = new Float32Array(p.count * 3), q = V();
    for (let i = 0; i < p.count; i++) {
      const j = i % n, inner = j >= np && j < n - 1;
      q.set(p.getX(i) * (o.sx ?? 1), p.getY(i), p.getZ(i) * (o.sz ?? 1));
      if (o.fn) o.fn(q, inner ? 2 * np - 1 - j : j === n - 1 ? 0 : j, inner);
      p.setXYZ(i, q.x, q.y, q.z);
      const k = inner ? 0.32 : 1; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = g.attributes.uv, su = (o.uv && o.uv[0]) || (full ? 3 : 1.5), sv = (o.uv && o.uv[1]) || 1.5;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    g.computeVertexNormals();
    return g;
  }
  // a front ridge (a breastplate's, a helm's)
  const ridge = (w, h, y0, y1) => (v) => { if (v.z > 0) v.z += h * Math.exp(-Math.pow(v.x / w, 2)) * sstep(y0, y0 + 0.25, v.y) * (1 - sstep(y1 - 0.2, y1, v.y)); };
  const ball = (r, a, b) => new THREE.SphereGeometry(r, a || 8, b || 6);
  // rivets round a ring (radius rx / rz at height y): small domes, their bases inward
  function rivets(list, n, rx, rz, y, r, ph0, span) {
    const g = once('rivet', () => new THREE.SphereGeometry(1, 7, 4, 0, PI * 2, 0, PI / 2));
    for (let i = 0; i < n; i++) {
      const a = (ph0 || 0) + (span ? (i / Math.max(1, n - 1) - 0.5) * span : i / n * PI * 2), x = Math.sin(a) * rx, z = Math.cos(a) * rz;
      const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(Math.sin(a), 0, Math.cos(a) * rx / rz).normalize()), V(r, r * 0.7, r));
      list.push([g, m, 0.85]);
    }
    return list;
  }
  // ---- the trunks
  const upperTrunk = () => once('upT', () => {
    const L = [];
    L.push([shell([[0.6, 1.82], [0.66, 1.8], [0.9, 1.74], [1.2, 1.62], [1.45, 1.42], [1.58, 1.15], [1.6, 0.9], [1.5, 0.58], [1.32, 0.3], [1.2, 0.1], [1.25, 0.03], [1.23, 0]], { t: 0.07, sz: 0.7, segs: 36, uv: [4, 2], fn: ridge(0.32, 0.17, 0.1, 1.75) })]);
    // the plackart over the belly, its top in a point
    L.push([shell([[1.37, 0.66], [1.33, 0.4], [1.24, 0.15], [1.28, 0.05]], { t: 0.045, sz: 0.74, phi0: -1.05, phiL: 2.1, segs: 16, fn: (v, j) => { if (j === 0 || j === 7) v.y -= 0.32 * Math.pow(v.x / 1.25, 2); if (v.z > 0) v.z += 0.08 * Math.exp(-Math.pow(v.x / 0.3, 2)); } })]);
    // two lames under it over the waist, the gorget's three
    L.push([shell([[1.24, 0.03], [1.31, -0.16]], { t: 0.045, sz: 0.71, segs: 32 })], [shell([[1.29, -0.13], [1.37, -0.33]], { t: 0.045, sz: 0.72, segs: 32 })]);
    L.push([shell([[0.6, 2.06], [0.63, 1.94], [0.7, 1.88]], { t: 0.05, sz: 0.86, segs: 24 })], [shell([[0.68, 1.92], [0.8, 1.84], [0.94, 1.77]], { t: 0.05, sz: 0.8, segs: 24 })]);
    rivets(L, 18, 1.24, 0.88, 0.06, 0.05); rivets(L, 7, 1.36, 1.02, 0.42, 0.04, 0, 1.6); rivets(L, 10, 0.92, 0.75, 1.79, 0.04);
    return merge(L);
  });
  const lowerTrunk = () => once('loT', () => {
    const L = [];
    L.push([shell([[0.92, 1.4], [0.98, 1.36], [1.15, 1.24], [1.25, 0.96], [1.22, 0.62], [1.1, 0.32], [1.13, 0.08], [1.16, 0]], { t: 0.07, sz: 0.72, segs: 32, uv: [3.5, 1.5], fn: ridge(0.28, 0.12, 0.05, 1.35) })]);
    L.push([shell([[1.14, 0.03], [1.22, -0.16]], { t: 0.045, sz: 0.74 })], [shell([[1.2, -0.13], [1.29, -0.33]], { t: 0.045, sz: 0.75 })], [shell([[1.27, -0.3], [1.36, -0.5]], { t: 0.045, sz: 0.76 })]);
    rivets(L, 14, 1.16, 0.84, 0.05, 0.045);
    return merge(L);
  });
  const belt = () => once('belt', () => merge([[shell([[1.165, 0.14], [1.175, -0.02]], { t: 0.025, sz: 0.725, segs: 32 })], [new THREE.BoxGeometry(0.34, 0.26, 0.08), Mx(0, 0.06, 0.86)], [new THREE.BoxGeometry(0.22, 0.14, 0.06), Mx(0, 0.06, 0.9), 0.4]]));
  // a tasset: two lames hanging from its hinge (the origin), facing +z
  const tasset = () => once('tas', () => merge([
    [shell([[1.38, 0], [1.43, -0.56]], { t: 0.04, phi0: -0.42, phiL: 0.84, segs: 8 }), Mx(0, 0, -1.38)],
    [shell([[1.42, -0.5], [1.47, -1.02]], { t: 0.04, phi0: -0.4, phiL: 0.8, segs: 8 }), Mx(0, 0, -1.38)],
  ]));
  // a pauldron (the left one; the right is drawn mirrored): a dome, three lames down the outside, a flange standing on its inner edge
  const pauldron = () => once('pau', () => {
    const L = [];
    L.push([shell([[0.001, 0.78], [0.4, 0.73], [0.7, 0.55], [0.9, 0.3], [0.98, 0.05], [0.99, 0]], { t: 0.06, sx: 1.0, sz: 0.92, segs: 28 })]);
    for (let i = 0; i < 3; i++) L.push([shell([[1.0 + i * 0.05, 0.03 - i * 0.24], [1.06 + i * 0.05, -0.22 - i * 0.24]], { t: 0.045, phi0: PI / 2 - 1.45, phiL: 2.9, segs: 16, sz: 0.92 })]);
    L.push([new THREE.BoxGeometry(0.07, 0.5, 1.3, 1, 1, 4), Mx(-0.5, 0.88, 0, 0, 0, 0.32)]);
    rivets(L, 8, 0.99, 0.91, 0.02, 0.045, PI / 2, 2.6);
    return merge(L);
  });
  // a plate tube along -y: an arm's or a leg's (r0 at its top, r1 at its foot), a lame at its top
  const tube = (L, r0, r1, sz, calf) => once('tube' + [L, r0, r1, sz, calf].join(), () => merge([
    [shell([[r0 * 0.95, 0], [r0, -0.06], [r0 * 1.03, -L * 0.3], [(r0 + r1) * 0.52, -L * 0.62], [r1, -L * 0.94], [r1 * 0.96, -L]], { t: 0.045, sz, segs: 20, uv: [2, 2], fn: calf ? (v) => { if (v.z < 0) v.z -= calf * Math.exp(-Math.pow((v.y + L * 0.35) / (L * 0.2), 2)) * Math.max(0, -v.z / r0); } : null })],
    [shell([[r0 * 1.08, 0.12], [r0 * 1.1, -0.1]], { t: 0.035, sz, segs: 20 })],
  ]));
  // a cop for an elbow or a knee: a cup, its dome along +z, a fan-shaped wing on its outer side (+x)
  const cop = (r) => once('cop' + r, () => merge([
    [shell([[0.001, r], [r * 0.55, r * 0.88], [r * 0.88, r * 0.5], [r, r * 0.06], [r, 0]], { t: 0.04, segs: 18 }), Mx(0, 0, 0, PI / 2, 0, 0)],
    [new THREE.CylinderGeometry(r * 1.15, r * 1.15, 0.04, 14, 1, false, 0, PI), Mx(r * 0.75, 0, -r * 0.1, 0, 0, PI / 2, 1, 1, 0.8)],
  ]));
  // a gauntlet's cuff and the back of its hand (along -y from the wrist), the fist (closed about a grip running along z)
  const cuff = (s) => once('cuff' + s, () => merge([
    [shell([[0.3 * s, 0.06], [0.33 * s, -0.04], [0.45 * s, -0.36 * s]], { t: 0.035, sz: 0.85, segs: 16 })],
    [ball(1, 12, 8), Mx(0, -0.48 * s, 0.02, 0, 0, 0, 0.3 * s, 0.2 * s, 0.24 * s)],
    [shell([[0.24 * s, 0], [0.27 * s, -0.12 * s]], { t: 0.03, sz: 0.7, segs: 12, phi0: -1.2, phiL: 2.4 }), Mx(0, -0.4 * s, 0.03)],
  ]));
  const fist = (s) => once('fist' + s, () => merge([
    [new THREE.CapsuleGeometry(0.15 * s, 0.34 * s, 4, 10), Mx(0, -0.7 * s, 0.03 * s, 0, 0, PI / 2)],
    [new THREE.CapsuleGeometry(0.12 * s, 0.3 * s, 4, 8), Mx(0, -0.66 * s, 0.17 * s, 0, 0, PI / 2, 1, 1, 0.8)],
    [new THREE.CapsuleGeometry(0.07 * s, 0.22 * s, 3, 8), Mx(0.24 * s, -0.58 * s, 0.14 * s, 0.9, 0, 0.3)],
  ]));
  // a sabaton: lames over the foot to a point (+z forward), its ankle at the origin
  const sabaton = (s) => once('sab' + s, () => {
    const L = [];
    for (let i = 0; i < 5; i++) { const r = (0.3 - i * 0.035) * s; L.push([new THREE.CylinderGeometry(r, r, 0.46 * s * (1 - i * 0.08), 12, 1, true, 0, PI), Mx(0, -0.18 * s - i * 0.012 * s, (0.05 + i * 0.16) * s, 0, 0, PI / 2, 1, 1, 0.85)]); }
    L.push([new THREE.ConeGeometry(0.11 * s, 0.38 * s, 10), Mx(0, -0.26 * s, 0.95 * s, PI / 2, 0, 0, 1, 1, 0.6)]);
    L.push([new THREE.BoxGeometry(0.46 * s, 0.16 * s, 0.55 * s), Mx(0, -0.3 * s, 0.1 * s), 0.6]);
    L.push([shell([[0.22 * s, 0.1 * s], [0.3 * s, -0.12 * s]], { t: 0.03, segs: 14 })]);
    return merge(L);
  });
  // ---- the helms (each its crown up from 0, its face +z)
  const greatHelm = () => once('hC', () => {
    const L = [];
    L.push([shell([[0.001, 1.0], [0.3, 0.99], [0.5, 0.92], [0.56, 0.75], [0.57, 0.2], [0.55, 0.02], [0.56, 0]], { t: 0.05, sz: 0.92, segs: 28, fn: ridge(0.1, 0.07, 0.0, 0.98) })]);
    L.push([shell([[0.585, 0.72], [0.59, 0.6]], { t: 0.02, sz: 0.93, segs: 28 })]); // the brow band
    L.push([new THREE.BoxGeometry(0.1, 0.55, 0.05), Mx(0, 0.35, 0.585)]); // the cross down the face
    // the crest: a fan of iron along the crown
    const sh = new THREE.Shape(); sh.moveTo(-0.45, 0); sh.quadraticCurveTo(-0.5, 0.5, -0.1, 0.62); sh.lineTo(0, 0.48); sh.lineTo(0.12, 0.58); sh.lineTo(0.22, 0.42); sh.lineTo(0.36, 0.48); sh.quadraticCurveTo(0.5, 0.2, 0.42, 0); sh.lineTo(-0.45, 0);
    L.push([new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false, curveSegments: 6 }), Mx(0, 0.93, -0.02, 0, PI / 2, 0)]);
    rivets(L, 12, 0.59, 0.55, 0.66, 0.03);
    return merge(L);
  });
  const sallet = () => once('hL', () => {
    const L = [];
    L.push([shell([[0.001, 0.78], [0.3, 0.76], [0.46, 0.62], [0.52, 0.42], [0.53, 0.22], [0.54, 0.08], [0.58, 0]], { t: 0.045, sz: 0.95, segs: 28, fn: (v) => { if (v.z < 0) { const k = sstep(0.45, 0.0, v.y); v.z -= k * 0.45 * (-v.z / 0.5); v.y -= k * 0.12 * (-v.z / 0.6); } } })]);
    L.push([shell([[0.56, 0.36], [0.58, 0.05]], { t: 0.04, sz: 0.97, phi0: -1.25, phiL: 2.5, segs: 16 })]); // the visor
    L.push([new THREE.CylinderGeometry(0.03, 0.03, 0.1, 6), Mx(0.5, 0.3, 0.2, 0, 0, PI / 2)], [new THREE.CylinderGeometry(0.03, 0.03, 0.1, 6), Mx(-0.5, 0.3, 0.2, 0, 0, PI / 2)]);
    return merge(L);
  });
  const hounskull = () => once('hR', () => {
    const L = [];
    L.push([shell([[0.001, 1.02], [0.12, 0.92], [0.32, 0.7], [0.46, 0.45], [0.5, 0.2], [0.5, 0.0]], { t: 0.045, sz: 0.95, segs: 28 })]);
    // the snouted visor, its breaths
    L.push([new THREE.ConeGeometry(0.4, 0.62, 16, 1, true), Mx(0, 0.34, 0.45, PI / 2, 0, 0, 1, 1, 0.8)]);
    for (let i = 0; i < 6; i++) L.push([ball(0.025), Mx(0.1 * (i % 2 ? 1 : -1), 0.22 + Math.floor(i / 2) * 0.06, 0.6), 0.05]);
    // a mail cape under it
    L.push([shell([[0.5, 0.02], [0.56, -0.28], [0.62, -0.42]], { t: 0.02, sz: 0.95, segs: 24 }), null, 0.55]);
    return merge(L);
  });
  // the slits a helm sees through: dark, with its light behind (drawn on their own: the light is the glow material)
  const slitGeo = (w, h) => once('slit' + w + h, () => new THREE.PlaneGeometry(w, h));
  // ---- the arms in its hands (the grip at the origin, the weapon along +z)
  const sword = () => once('sword', () => {
    // the blade: a flat diamond tapering to its point, a fuller down its middle (darker)
    const N = 14, Lb = 4.0, pos = [], col = [], idx = [], uv = [];
    for (let i = 0; i <= N; i++) {
      const k = i / N, z = 0.3 + k * Lb, w = 0.19 * (1 - Math.pow(k, 2.2) * 0.92), th = 0.045 * (1 - k * 0.7);
      for (const [x, y, c] of [[w, 0, 1.1], [0, th, 0.75], [-w, 0, 1.1], [0, -th, 0.75]]) { pos.push(x, y, z); col.push(c, c, c); uv.push(x * 2, k * 6); }
    }
    pos.push(0, 0, 0.3 + Lb + 0.25); col.push(1, 1, 1); uv.push(0, 6.3);
    for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + (j + 1) % 4, c = a + 4, d = b + 4; idx.push(a, c, b, b, c, d); }
    for (let j = 0; j < 4; j++) idx.push(N * 4 + j, (N + 1) * 4, N * 4 + (j + 1) % 4);
    const bl = new THREE.BufferGeometry(); bl.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bl.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); bl.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bl.setIndex(idx); bl.computeVertexNormals();
    return { blade: bl, hilt: merge([
      [new THREE.BoxGeometry(1.0, 0.13, 0.15), Mx(0, 0, 0.24)], [new THREE.BoxGeometry(0.12, 0.12, 0.3), Mx(0.52, 0, 0.32, 0, 0.4, 0)], [new THREE.BoxGeometry(0.12, 0.12, 0.3), Mx(-0.52, 0, 0.32, 0, -0.4, 0)],
      [new THREE.CylinderGeometry(0.07, 0.08, 0.75, 8), Mx(0, 0, -0.18, PI / 2, 0, 0), 0.45], [new THREE.SphereGeometry(0.15, 10, 8), Mx(0, 0, -0.62, 0, 0, 0, 1, 1, 0.7)],
    ]) };
  });
  const hammer = () => once('hammer', () => ({ haft: merge([[new THREE.CylinderGeometry(0.075, 0.085, 3.6, 8), Mx(0, 0, 1.1, PI / 2, 0, 0)], [new THREE.CylinderGeometry(0.1, 0.1, 0.5, 8), Mx(0, 0, -0.1, PI / 2, 0, 0), 0.5]]),
    head: merge([[new THREE.BoxGeometry(0.5, 1.1, 0.55, 1, 3, 1), Mx(0, -0.15, 2.95)], [new THREE.BoxGeometry(0.62, 0.22, 0.66), Mx(0, -0.62, 2.95)], [new THREE.ConeGeometry(0.2, 0.75, 8), Mx(0, 0.75, 2.95)], [new THREE.BoxGeometry(0.12, 0.1, 0.9), Mx(0, 0, 2.4), 0.8]]) }));
  const spear = () => once('spear', () => ({ haft: merge([[new THREE.CylinderGeometry(0.07, 0.075, 7.2, 8), Mx(0, 0, 0.9, PI / 2, 0, 0)], [new THREE.CylinderGeometry(0.1, 0.1, 0.6, 8), Mx(0, 0, 0, PI / 2, 0, 0), 0.5]]),
    head: merge([[shell([[0.001, 1.2], [0.2, 0.72], [0.22, 0.42], [0.09, 0.1], [0.1, 0]], { t: 0, segs: 4, sz: 0.25 }), Mx(0, 0, 4.5, PI / 2, 0, 0)], [new THREE.CylinderGeometry(0.07, 0.11, 0.45, 8), Mx(0, 0, 4.4, PI / 2, 0, 0)], [new THREE.CylinderGeometry(0.2, 0.2, 0.05, 10), Mx(0, 0, 4.1, PI / 2, 0, 0)]]) }));
  const pennant = () => once('pen', () => { const g = new THREE.PlaneGeometry(0.8, 1.3, 3, 4); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (0.4 + (y + 0.65) / 1.3 * 0.6)); } g.translate(0.4, -0.65, 0); return g; });
  // a heater shield (its face +z, its middle at the origin), its rim, its boss, a band across it (paint, by the vertex colour)
  const shieldGeo = () => once('shield', () => {
    const sh = new THREE.Shape(); sh.moveTo(-1.0, 1.25); sh.lineTo(1.0, 1.25); sh.lineTo(1.0, 0.25); sh.quadraticCurveTo(0.95, -0.85, 0, -1.55); sh.quadraticCurveTo(-0.95, -0.85, -1.0, 0.25); sh.lineTo(-1.0, 1.25);
    const bend = (g, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, p.getZ(i) - x * x * k); } g.computeVertexNormals(); return g; };
    const face = bend(new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, curveSegments: 10 }), 0.22);
    const p = face.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), band = Math.abs(x * 0.62 + y * 0.78 - 0.1) < 0.28 && z > 0.05 ? 1 : 0; col[i * 3] = band ? 0.9 : 0.6; col[i * 3 + 1] = band ? 0.85 : 0.6; col[i * 3 + 2] = band ? 0.7 : 0.62; }
    face.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = face.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.8, uv.getY(i) * 0.8);
    const rimS = new THREE.Shape(); sh.getPoints(24).forEach((q, i) => (i ? rimS.lineTo(q.x * 1.04, q.y * 1.03 + 0.02) : rimS.moveTo(q.x * 1.04, q.y * 1.03 + 0.02)));
    const hole = new THREE.Path(); sh.getPoints(24).reverse().forEach((q, i) => (i ? hole.lineTo(q.x * 0.95, q.y * 0.95) : hole.moveTo(q.x * 0.95, q.y * 0.95))); rimS.holes.push(hole);
    const rim = bend(new THREE.ExtrudeGeometry(rimS, { depth: 0.2, bevelEnabled: false, curveSegments: 4 }), 0.22);
    return { face, metal: merge([[rim, Mx(0, 0, -0.02)], [new THREE.SphereGeometry(0.3, 16, 8, 0, PI * 2, 0, PI / 2), Mx(0, 0.15, 0.13, PI / 2, 0, 0, 1, 1, 0.6)]].concat(rivets([], 10, 0.92, 1.1, 0, 0.05, 0, 0).map((r) => [r[0], new THREE.Matrix4().multiplyMatrices(Mx(0, 0.1, 0.06, -PI / 2, 0, 0), r[1]), 0.85]))) };
  });
  // the crossbow on the lower right forearm: a stock along +z, its prod across the front, its stirrup; the string and the bolt drawn apart
  const crossbow = () => once('xbow', () => {
    const arc = new THREE.QuadraticBezierCurve3(V(-1.4, 0.05, 1.05), V(0, 0.05, 1.75), V(1.4, 0.05, 1.05));
    return { stock: merge([[new THREE.BoxGeometry(0.26, 0.28, 2.1), Mx(0, 0.02, 0.55)], [new THREE.BoxGeometry(0.2, 0.36, 0.5), Mx(0, -0.2, -0.3), 0.8]]),
      prod: merge([[new THREE.TubeGeometry(arc, 16, 0.07, 6), null], [new THREE.TorusGeometry(0.22, 0.035, 6, 12, PI), Mx(0, 0.02, 1.62, PI / 2, 0, 0)], [new THREE.BoxGeometry(0.34, 0.2, 0.3), Mx(0, 0.05, 1.45)]]) };
  });
  const stringGeo = () => once('str', () => new THREE.CylinderGeometry(0.018, 0.018, 1, 4).rotateZ(PI / 2));
  const boltGeo = () => once('bolt', () => merge([[new THREE.CylinderGeometry(0.035, 0.035, 1.4, 6), Mx(0, 0, 0.7, PI / 2, 0, 0)], [new THREE.ConeGeometry(0.07, 0.22, 6), Mx(0, 0, 1.45, PI / 2, 0, 0)]]));
  const fingerGeo = (l, r) => once('fing' + l + r, () => merge([[new THREE.CapsuleGeometry(r, l, 3, 8), Mx(0, -l / 2 - r * 0.5, 0)], [new THREE.CylinderGeometry(r * 1.25, r * 1.15, l * 0.75, 8, 1, true, -PI * 0.15, PI * 1.3), Mx(0, -l / 2 - r * 0.4, 0)]]));
  const glowGeo = () => once('glow', () => new THREE.SphereGeometry(1, 14, 10));
  const flameGeo = () => once('flame', () => { const g = new THREE.ConeGeometry(1, 2.6, 12, 4, true); g.translate(0, 1.3, 0); return g; });
  const clothGeo = () => once('cloth', () => { const g = new THREE.PlaneGeometry(1.25, 2.1, 4, 8); g.translate(0, -1.05, 0); return g; });

  // ---------------------------------------------------------------- a standing suit of the gallery (a man's height): its body, its
  // helm, its two legs (each one shape: they move in the opening)
  function suitShapes() {
    return once('suit', () => {
      const s = FIG_S, L = [];
      const put = (g, m) => L.push([g, m]);
      put(lowerTrunk(), Mx(0, 3.55 * s, 0, 0, 0, 0, s));
      put(upperTrunk(), Mx(0, 5.0 * s, 0, 0, 0, 0, s * 0.82, s * 0.82, s * 0.82));
      for (const sx of [-1, 1]) {
        put(pauldron(), Mx(sx * 1.32 * s, 6.1 * s, 0, 0, 0, -sx * 0.25, -sx * s * 0.62, s * 0.62, s * 0.62));
        put(tube(1.7, 0.4, 0.36, 0.9), Mx(sx * 1.45 * s, 6.05 * s, 0, 0, 0, sx * 0.12, s * 0.8));
        put(cop(0.38), Mx(sx * 1.6 * s, 4.7 * s, -0.05 * s, 0, PI, 0, s * 0.8));
        put(tube(1.6, 0.36, 0.3, 0.9), Mx(sx * 1.62 * s, 4.7 * s, 0.05 * s, -0.5, 0, sx * 0.08, s * 0.8));
        put(cuff(1), Mx(sx * 1.7 * s, 3.45 * s, 0.75 * s, -0.5, 0, 0, s * 0.8));
        put(fist(1), Mx(sx * 1.7 * s, 3.45 * s, 0.75 * s, -0.5, 0, 0, s * 0.8));
      }
      for (const a of [0.45, -0.45, 1.5, -1.5]) put(tasset(), Mx(Math.sin(a) * 1.34 * s, 3.05 * s, Math.cos(a) * 1.34 * 0.72 * s, 0, a, 0, s));
      const body = merge(L);
      const leg = merge([[tube(1.55, 0.6, 0.5, 0.85), Mx(0, 0, 0, 0, 0, 0, s)], [cop(0.42), Mx(0, -1.55 * s, 0.1 * s, 0, 0, 0, s)], [tube(1.45, 0.48, 0.34, 0.9, 0.12), Mx(0, -1.55 * s, 0, 0, 0, 0, s)], [sabaton(1), Mx(0, -3.0 * s, 0, 0, 0, 0, s)]]);
      const helm = merge([[[greatHelm(), sallet(), hounskull()][0], Mx(0, 0, 0, 0, 0, 0, s * 0.85)]]);
      const helms = [greatHelm(), sallet(), hounskull()].map((g) => merge([[g, Mx(0, 0, 0, 0, 0, 0, s * 0.85)]]));
      return { body, leg, helm, helms };
    });
  }
  // the suits on the gallery's plinths: drawn into the world's group as the hall is laid (the guardian takes them in its opening)
  let FIGMAT = null;
  function standSuits(w) {
    const S = suitShapes(), H = w.fbHalls;
    if (!FIGMAT) { const T = plateTex(); FIGMAT = new THREE.MeshStandardMaterial({ color: 0x8a8884, vertexColors: true, roughness: T ? 1 : 0.5, metalness: 0.55, side: THREE.DoubleSide }); if (T) { FIGMAT.map = T.map; FIGMAT.normalMap = T.normalMap; FIGMAT.roughnessMap = T.orm; } }
    // (the suits are the guardian's: bosses.js hideProps)
    w.fbHallsProps = [];
    H.stands.forEach((st, i) => {
      const g = new THREE.Group(); g.position.set(st.x, st.y, st.z); g.rotation.y = st.ry; g.name = 'fbSuit';
      const body = new THREE.Mesh(S.body, FIGMAT); g.add(body);
      const legs = [-1, 1].map((sx) => { const j = new THREE.Group(); j.position.set(sx * 0.78 * FIG_S, 3.3 * FIG_S, 0); g.add(j); const m = new THREE.Mesh(S.leg, FIGMAT); j.add(m); return j; });
      const hj = new THREE.Group(); hj.position.set(0, 6.95 * FIG_S, 0.02); g.add(hj); hj.add(new THREE.Mesh(S.helms[i % 3], FIGMAT));
      const eye = new THREE.Mesh(slitGeo(0.5, 0.06), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); eye.position.set(0, 0.58 * FIG_S * 0.85, 0.5 * FIG_S * 0.85); hj.add(eye);
      g.traverse((o) => { if (o.isMesh && o !== eye) { o.castShadow = true; o.receiveShadow = true; } });
      w.group.add(g); g.userData.col = st.col; w.fbHallsProps.push(g);
      st.fig = g; st.legs = legs; st.helm = hj; st.eye = eye; st.home = g.position.clone();
    });
  }

  // ---------------------------------------------------------------- the body's measures
  const HIPY = 3.35, L1 = 1.55, L2 = 1.45, ANK = 0.38, HIP_X = 0.78;
  // the six arms: where each grows from (on the upper trunk 'up' or the lower 'lo'), which side (s: -1 its right, +1 its left), its size
  const ARMS = [
    { key: 'S', s: -1, at: 'up', x: 1.9, y: 1.42, z: 0, k: 1 },
    { key: 'H', s: 1, at: 'up', x: 1.9, y: 1.42, z: 0, k: 1 },
    { key: 'P', s: -1, at: 'up', x: 1.5, y: 0.62, z: 0.2, k: 0.88 },
    { key: 'D', s: 1, at: 'up', x: 1.5, y: 0.62, z: 0.2, k: 0.88 },
    { key: 'X', s: -1, at: 'lo', x: 1.34, y: 1.0, z: 0.1, k: 0.8 },
    { key: 'G', s: 1, at: 'lo', x: 1.34, y: 1.0, z: 0.1, k: 0.8 },
  ];
  const ARM_NAME = { S: '剣の腕', H: '槌の腕', P: '槍の腕', D: '盾の腕', X: '弩の腕', G: '素手の腕' };
  // an arm's pose: [yaw (out), pitch (forward is -), abduction (out), elbow (bent), wrist x, wrist y]
  const IDLE = { S: [0.1, -0.3, 0.3, 1.3, 0.25, 0], H: [0.35, -0.15, 0.3, 2.15, 0.7, 0], P: [0.05, -0.4, 0.25, 1.25, 0.0, 0], D: [-0.45, -0.55, 0.35, 1.4, 0.0, 0], X: [0.05, -0.95, 0.15, 0.6, 0.15, 0], G: [0.1, -0.12, 0.24, 0.4, 0, 0] };
  // the sword arm as the blade goes round in the sweep, bent low over it: from its own side (yaw 1.75) across to the other (-1.75), the point
  // level at the knee all the way (found by turning the joints till it was; the point is where the blow is, by its angle)
  const SWEEP = [[1.348, -0.36, -0.141, 0, 0.837, 0.628], [1.213, -0.553, -0.306, 0.026, 0.779, 0.31], [1.066, -0.715, -0.443, 0.134, 0.809, -0.15], [0.994, -0.907, -0.761, 0.082, 0.883, -0.335], [0.725, -1.089, -0.829, 0.006, 0.963, -0.472],
    [0.476, -1.02, -0.876, 0, 1.059, -0.662], [0.142, -0.865, -0.78, 0, 1.121, -0.806], [-0.247, -0.717, -0.597, 0, 1.157, -0.921], [-0.79, -0.619, -0.357, 0, 1.187, -0.953]];
  // ---------------------------------------------------------------- colours of each one (k = 0 the first; 1, 2 in a group)
  const VAR = [
    { steel: 0x9a968e, glow: 0x9fd8ff, cloth: 0x7a1c16, wood: 0x5a3c24 }, // old steel, a pale blue light, a faded red surcoat
    { steel: 0x45403c, glow: 0xff8a3c, cloth: 0x1c2a44, wood: 0x3a2618 }, // blackened iron, an ember light, a dark blue surcoat
    { steel: 0x8a6a40, glow: 0x9affc4, cloth: 0x2a4020, wood: 0x6a4a2a }, // bronze gone green, a pale green light, a moss-green surcoat
  ];
  const TELE = 0xd04018;

  // ---------------------------------------------------------------- install (after every script of the page)
  function install() {
    const BS = G.bosses, U = G.U, LG = G.LevelGen, H = LG && LG._;
    if (!BS || !BS.Boss || BS.CLS[ID]) return;
    const Pl = () => G.player;
    const joint = BS.h.joint;
    const mesh = (p, g, m, sx, sy, sz, x, y, z, rx, ry, rz) => BS.h.mesh(p, g, m, sx ?? 1, sy ?? sx ?? 1, sz ?? sx ?? 1, x, y, z, rx, ry, rz);
    const keep = (o) => { o.userData.keep = true; return o; };
    // ---- the hall
    if (H && H.ARENA) {
      H.ARENA.gallery = gallery;
      const bst = LG.bossStyle;
      LG.bossStyle = function (bossId) { if (bossId === ID || (Array.isArray(bossId) && bossId[0] === ID)) return { facade: 'fortress', arena: 'gallery' }; return bst.apply(this, arguments); };
    }
    // the still meshes right under a node, one for each material (made the same on every machine)
    function fuse(node) {
      const by = new Map();
      for (const c of node.children.slice()) { if (!c.isMesh || c.userData.keep) continue; c.updateMatrix(); if (!by.has(c.material)) by.set(c.material, []); by.get(c.material).push(c); }
      for (const [m, list] of by) {
        if (list.length < 2) continue;
        const g = merge(list.map((c) => [c.geometry, c.matrix]));
        for (const c of list) node.remove(c);
        const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; node.add(o);
      }
    }
    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = V(), vb = V(), vc = V(), ma = new THREE.Matrix4(), mb = new THREE.Matrix4();

    // ================================================================ the guardian
    class Armour extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.S = { attacks: ATK, radius: 2.6 };
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = NUM.phase;
        this.bloodColor = 0x8a96a0;
        this.tempo = BS.tempo ? BS.tempo() : 1;
        this.yaw = 0; this.pos.y = 0;
        this.var = VAR[0]; this.vk = 0; this.mbN = BS._mbN || 1;
        this.state = 'intro'; this.introT = 0; this.cd2 = 2; this.act2 = null; this.split = false; this.last = null; this.dmgWin = []; this.flinchCd = 0;
        this.tips = {}; this.serial = 0; this.pieces = []; this.walk = 0; this.stride = 0; this.feet = [0, 0]; this.kick = 0; this.jit = 0;
        this.bp = { lean: 0, twist: 0, crouch: 0, roll: 0 }; this.bt = { lean: 0, twist: 0, crouch: 0, roll: 0, r: 4 };
        this.hi = { pos: V(), yaw: 0, y: 0, vy: 0, lean: 0, spin: 0 };
        this.build();
        const J = this.J, boss = this;
        // the body: trunks, legs, pauldrons, the helms (head hits); in the last phase the fire at its open waist (a head hit too)
        const helmHits = J.helms.map((h) => ({ n: h.j, r: 0.5 * h.s, part: 'head', o: V(0, 0.5 * h.s, 0.05) }));
        this.main = this.part({ name: def.name, blood: this.bloodColor, radius: 2.6, height: 7, hitW: [
          { n: J.upT, r: 1.45, part: 'body', o: V(0, 0.85, 0) }, { n: J.upT, r: 1.15, part: 'body', o: V(0, 1.6, 0.1) },
          { n: J.pau[0], r: 0.8, part: 'body', o: V(0, 0.3, 0) }, { n: J.pau[1], r: 0.8, part: 'body', o: V(0, 0.3, 0) },
          { n: J.lowT, r: 1.25, part: 'body', o: V(0, 0.65, 0) }, { n: J.lowT, r: 1.05, part: 'body', o: V(0, -0.35, 0) },
          { n: J.legs[0].hip, r: 0.62, part: 'body', o: V(0, -0.75, 0) }, { n: J.legs[0].knee, r: 0.5, part: 'body', o: V(0, -0.75, 0) },
          { n: J.legs[1].hip, r: 0.62, part: 'body', o: V(0, -0.75, 0) }, { n: J.legs[1].knee, r: 0.5, part: 'body', o: V(0, -0.75, 0) },
          { n: J.waist, r: 0.001, part: 'head', o: V(0, 0.35, 0) },
        ].concat(helmHits) });
        this.main.noFalloff = true;
        this.main.isInvuln = () => this.state === 'intro' || this.flag(1);
        this.waistHit = this.main.hitW[10];
        for (const a of this.arms) {
          const k = a.k, hw = [{ n: a.sh, r: 0.42 * k, part: 'head', o: V(0, -0.1, 0) }, { n: a.sh, r: 0.5 * k, part: 'body', o: V(0, -1.05 * k, 0) }, { n: a.el, r: 0.46 * k, part: 'body', o: V(0, -0.15, 0) }, { n: a.el, r: 0.42 * k, part: 'body', o: V(0, -1.0 * k, 0) }, { n: a.wr, r: 0.42 * k, part: 'body', o: V(0, -0.55 * k, 0) }];
          if (a.key === 'D') for (const y of [0.75, 0, -0.8]) hw.push({ n: J.shield, r: 0.78, part: 'body', o: V(0, y, 0.1) });
          if (a.key === 'X') hw.push({ n: J.xb, r: 0.5, part: 'body', o: V(0, 0, 0.7) });
          const p = this.part({ name: ARM_NAME[a.key], shared: false, blood: this.bloodColor, radius: 0.6, height: 1.2, hitW: hw });
          Object.defineProperty(p, 'maxHp', { configurable: true, get: () => boss.maxHp * NUM.armK });
          Object.defineProperty(p, 'hp', { configurable: true, get: () => a.hpK * boss.maxHp * NUM.armK, set: (v) => {
            const mx = boss.maxHp * NUM.armK, cur = a.hpK * mx; a.hpK = clamp(v / (mx || 1), 0, 1);
            const d = cur - a.hpK * mx; if (d > 0) boss.armHurt(a, d);
          } });
          p.noFalloff = true;
          if (a.key === 'D') p.dmgMul = (info) => (this.flag(2) ? this.blocked(info) : 0.6);
          p.isInvuln = () => this.state === 'intro' || this.flag(1);
          a.part = p;
        }
        if (G.Elem && G.Elem.BOSS && !G.Elem.BOSS[ID]) G.Elem.BOSS[ID] = ['ice', 'volt'];
        this.setVariant(0);
        this.poseNow();
        this.introHide();
      }
      // flags of its state on a node under the root (a guest reads them too): 0 split, 1 scattered (untouchable), 2 shield raised
      flag(i) { const p = this.J.st.position; return (i === 0 ? p.x : i === 1 ? p.y : p.z) > 0.5; }
      setFlag(i, on) { const p = this.J.st.position; if (i === 0) p.x = on ? 1 : 0; else if (i === 1) p.y = on ? 1 : 0; else p.z = on ? 1 : 0; }
      phaseText() { return ''; }
      rate() { const cap = [1.05, 1.12, 1.2, 1.3][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.tempo * (this.phase === 3 ? 1.14 : this.phase === 2 ? 1.07 : 1), cap); }
      atkRate() { return this.rate(); }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src || 'melee', pos, elem || 'ice'); }
      // a warning that fills over w seconds of its own clock (the same length on every screen: no teleK)
      tele(c, r, w, col, fan) { return G.fx.telegraph(c, r, w / this.rate(), col || TELE, fan); }
      teleL(a, b, wd, w, col) { return G.fx.teleLine(a, b, wd, w / this.rate(), col || TELE); }

      // ---------------------------------------------------------------- the body
      build() {
        const r = this.root, J = (this.J = {}), T = plateTex();
        const mA = (this.mA = new THREE.MeshStandardMaterial({ color: 0x9a968e, vertexColors: true, roughness: T ? 1 : 0.5, metalness: 0.6, side: THREE.DoubleSide }));
        if (T) { mA.map = T.map; mA.normalMap = T.normalMap; mA.roughnessMap = T.orm; }
        const mB = (this.mB = mA.clone()); mB.color.setHex(0xcfd0cc); mB.metalness = 0.8; mB.roughness = T ? 0.55 : 0.28;
        const tex = (n) => (G.GFX && G.GFX.tex ? G.GFX.tex(n) : null);
        const mW = (this.mW = new THREE.MeshStandardMaterial({ color: 0x5a3c24, roughness: 0.8 })); { const t = tex('walnut'); if (t) { mW.map = t.map; mW.normalMap = t.normalMap; mW.roughnessMap = t.orm; mW.roughness = 1; } }
        const mL = (this.mL = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.9 })); { const t = tex('leather'); if (t) { mL.map = t.map; mL.normalMap = t.normalMap; mL.roughnessMap = t.orm; mL.roughness = 1; } }
        const mC = (this.mC = new THREE.MeshStandardMaterial({ color: 0x7a1c16, map: clothTex(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }));
        const mG = (this.mG = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        const mK = (this.mK = mG.clone());
        const mF = (this.mF = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        const glow = (p, sx, sy, sz, x, y, z, m) => { const o = keep(mesh(p, glowGeo(), m || mG, sx, sy, sz ?? sx, x, y, z)); o.castShadow = false; o.renderOrder = 5; return o; };
        // root (its place, never turned) -> yaw -> hips
        J.yaw = joint(r); J.hips = joint(J.yaw, 0, HIPY, 0);
        J.legs = [-1, 1].map((s) => {
          const hip = joint(J.hips, s * HIP_X, -0.12, 0); hip.rotation.order = 'ZXY';
          mesh(hip, tube(1.55, 0.6, 0.5, 0.85), mA);
          const knee = joint(hip, 0, -L1, 0); mesh(knee, cop(0.44), mA, s, 1, 1, 0, 0.02, 0.18); mesh(knee, tube(1.45, 0.48, 0.34, 0.9, 0.12), mA);
          const kg = glow(knee, 0.2, 0.2, 0.2, 0, 0.05, -0.05);
          const ank = joint(knee, 0, -L2, 0); mesh(ank, sabaton(1), mA);
          fuse(hip); fuse(knee); fuse(ank);
          return { s, hip, knee, ank, kg, fz: 0, lift: 0 };
        });
        // the lower trunk: plates, belt, tassets, a surcoat front and back
        J.lowT = joint(J.hips, 0, 0.15, 0);
        mesh(J.lowT, lowerTrunk(), mA); mesh(J.lowT, belt(), mL);
        J.coreL = glow(J.lowT, 0.75, 0.8, 0.55, 0, 0.6, 0, mK);
        J.tas = [0.42, -0.42, 1.5, -1.5].map((a) => { const j = joint(J.lowT, Math.sin(a) * 1.32, -0.42, Math.cos(a) * 1.32 * 0.75); j.rotation.order = 'YXZ'; j.rotation.y = a; j.userData.a = a; mesh(j, tasset(), mA); return j; });
        J.tab = [[0.92, 0], [-0.92, PI]].map(([z, ry]) => { const j = joint(J.lowT, 0, 0.1, z); j.rotation.order = 'YXZ'; j.rotation.y = ry; const m = keep(mesh(j, clothGeo(), mC)); m.castShadow = true; return j; });
        J.waist = joint(J.lowT, 0, 1.42, -0.04); J.anchor = joint(J.waist, 0, 0.12, 0);
        J.flame = keep(mesh(J.waist, flameGeo(), mF, 0.75, 1, 0.6, 0, 0, 0)); J.flame.castShadow = false; J.flame.visible = false; J.flame.renderOrder = 6;
        fuse(J.lowT);
        // the upper trunk (a child of the root: set on the waist every frame; it tears off in the last phase)
        J.up = joint(r); J.upT = joint(J.up);
        mesh(J.upT, upperTrunk(), mA);
        J.coreU = glow(J.upT, 0.95, 1.0, 0.65, 0, 0.95, 0, mK);
        J.pau = [-1, 1].map((s) => { const j = joint(J.up, s * 1.7, 1.5, 0); j.rotation.z = -s * 0.32; mesh(j, pauldron(), mA, -s * -1 * (s < 0 ? -1 : 1), 1, 1); j.userData.rz = -s * 0.32; return j; });
        // three helms: a great helm in the middle, a sallet on the left shoulder, a snouted bascinet on the right
        J.helms = [[greatHelm(), 0, 1.97, 0.08, 1.05, [0.55, 0.07, 0, 0.58, 0.6]], [sallet(), 1.2, 2.02, -0.1, 0.8, [0.6, 0.06, 0, 0.36, 0.58]], [hounskull(), -1.2, 2.02, -0.1, 0.8, [0.36, 0.05, 0, 0.47, 0.66]]].map(([g, x, y, z, s, sl], i) => {
          const j = joint(J.up, x, y, z); j.rotation.order = 'YXZ';
          mesh(j, g, mA, s, s, s);
          const eye = keep(mesh(j, slitGeo(sl[0], sl[1]), mG, s, s, s, sl[2] * s, sl[3] * s, sl[4] * s)); eye.castShadow = false; eye.renderOrder = 6;
          const inner = glow(j, 0.28 * s, 0.2 * s, 0.25 * s, 0, 0.45 * s, 0.1 * s);
          return { j, s, eye, inner, i, look: 0, nod: 0 };
        });
        fuse(J.upT);
        // the light it gives: one of the world's own lights lent to it (world.js LightPool), as the other guardians' are. A light of its
        // own is one more in the scene, and every surface's shader is made for the number of lights: the hall's were all made twice
        this.light = { pos: V(), color: 0x9fd8ff, intensity: 0, range: 16, flame: 0, emit: false, ph: 0, prio: 5, steady: true };
        if (this.world && this.world.lightSources) this.world.lightSources.push(this.light);
        // ---- the arms
        this.arms = ARMS.map((d) => this.buildArm(d));
        this.armBy = {}; for (const a of this.arms) this.armBy[a.key] = a;
        // ---- what only says something (sent like the rest): its state, the clock, the rings of force on the floor, the scattering's plates
        J.st = joint(r);
        J.clk = joint(r);
        J.rings = [0, 1].map(() => { const j = joint(r); j.visible = false; j.scale.setScalar(0.01); return j; });
        J.plates = [0, 1, 2, 3, 4, 5].map((i) => { const j = joint(r); j.visible = false; const m = mesh(j, [pauldron(), tasset(), cop(0.44)][i % 3], mA, 0.6, 0.6, 0.6); m.castShadow = true; return j; });
      }
      buildArm(d) {
        const { mA, mB, mW, mL, mC } = this, J = this.J, s = d.s, k = d.k, par = d.at === 'up' ? J.up : J.lowT;
        const sh = joint(par, s * d.x, d.y, d.z); sh.rotation.order = 'YXZ';
        mesh(sh, tube(2.0, 0.42, 0.38, 0.92), mA, k, k, k);
        const gm = this.mG.clone();
        const glow = keep(mesh(sh, glowGeo(), gm, 0.3 * k, 0.3 * k, 0.3 * k, 0, -0.05, 0)); glow.castShadow = false; glow.renderOrder = 5;
        const el = joint(sh, 0, -2.0 * k, 0); mesh(el, cop(0.42), mA, -s * k, k, k, 0, 0, 0, 0, PI, 0); mesh(el, tube(1.9, 0.38, 0.32, 0.9), mA, k, k, k);
        const eg = keep(mesh(el, glowGeo(), this.mK, 0.12 * k, 0.12 * k, 0.12 * k, 0, 0.05, -0.05)); eg.castShadow = false;
        const wr = joint(el, 0, -1.9 * k, 0); wr.rotation.order = 'YXZ';
        mesh(wr, cuff(1), mA, k, k, k);
        const a = { key: d.key, s, k, d, sh, el, wr, glow, gm, rest: sh.position.clone(), cur: IDLE[d.key].slice(), tgt: IDLE[d.key].slice(), rate: 4, hpK: 1, alive: true, charge: 0, fing: null };
        if (d.key === 'G') {
          // a bare gauntlet: a palm, four fingers of two joints, a thumb
          mesh(wr, new THREE.BoxGeometry(0.46, 0.42, 0.2), mA, k, k, k, 0, -0.6 * k, 0);
          a.fing = [-0.17, -0.06, 0.05, 0.16].map((x) => { const f1 = joint(wr, x * k, -0.82 * k, 0); mesh(f1, fingerGeo(0.26, 0.07), mA, k, k, k); const f2 = joint(f1, 0, -0.36 * k, 0); mesh(f2, fingerGeo(0.2, 0.062), mA, k, k, k); fuse(f1); return [f1, f2]; });
          const th = joint(wr, s * 0.25 * k, -0.5 * k, 0.12 * k); th.rotation.set(0.5, 0, s * 0.7); mesh(th, fingerGeo(0.24, 0.075), mA, k, k, k); a.thumb = th;
          J.hand = joint(wr, 0, -0.85 * k, 0.15);
        } else mesh(wr, fist(1), mA, k, k, k);
        const wp = joint(wr, 0, -0.7 * k, 0); a.wp = wp;
        if (d.key === 'S') { const sw = sword(); mesh(wp, sw.blade, mB); mesh(wp, sw.hilt, mA); a.p0 = joint(wp, 0, 0, 0.5); a.p1 = joint(wp, 0, 0, 4.45); }
        if (d.key === 'H') { const hm = hammer(); mesh(wp, hm.haft, mW); mesh(wp, hm.head, mA); a.p0 = joint(wp, 0, -0.15, 2.95); a.p1 = joint(wp, 0, -0.75, 2.95); }
        if (d.key === 'P') { const sp = spear(); mesh(wp, sp.haft, mW); mesh(wp, sp.head, mB); const pn = joint(wp, 0, 0.05, 3.9); keep(mesh(pn, pennant(), mC, 1, 1, 1, 0, 0, 0, 0, PI / 2, 0)); a.pen = pn; a.p0 = joint(wp, 0, 0, 2.2); a.p1 = joint(wp, 0, 0, 5.6); }
        if (d.key === 'D') {
          const sg = shieldGeo(); J.shield = joint(el, s * 0.5 * k, -0.95 * k, 0.05); J.shield.rotation.set(0, s * PI / 2, 0);
          this.mS = this.mA.clone(); this.mS.vertexColors = true;
          mesh(J.shield, sg.face, this.mS); mesh(J.shield, sg.metal, mA); mesh(J.shield, new THREE.BoxGeometry(0.2, 0.9, 0.3), mL, 1, 1, 1, 0, 0.1, -0.2); fuse(J.shield);
          a.p0 = joint(J.shield, 0, 0, 0.4);
        }
        if (d.key === 'X') {
          const xb = crossbow(); J.xb = joint(wr, 0, -0.42 * k, 0); mesh(J.xb, xb.stock, mW); mesh(J.xb, xb.prod, mA);
          // the string (two lengths to its nut, set from J.xNut's z on every machine) and the bolt lying in it
          J.xNut = joint(J.xb, 0, 0.06, 0.35);
          J.xStr = [0, 1].map(() => { const m = keep(mesh(J.xb, stringGeo(), mL)); m.castShadow = false; return m; });
          J.xBolt = keep(mesh(J.xb, boltGeo(), mB, 1, 1, 1, 0, 0.18, 0.35));
          J.xMz = joint(J.xb, 0, 0.18, 1.9);
          fuse(J.xb);
        }
        fuse(sh); fuse(el); fuse(wr); fuse(wp);
        return a;
      }

      // ---------------------------------------------------------------- the pose
      // body targets (lean forward +, twist to its left +, crouch down in metres, roll) and how fast they are followed
      bodyTo(o, r) { const t = this.bt; for (const k in o) t[k] = o[k]; t.r = r || 4; }
      armTo(a, p, r) { if (!a) return; for (let i = 0; i < 6; i++) if (p[i] !== undefined && p[i] !== null) a.tgt[i] = p[i]; a.rate = r || 5; }
      armIdle(a, r) { this.armTo(a, IDLE[a.key], r || 3); }
      snapArm(a) { for (let i = 0; i < 6; i++) a.cur[i] = a.tgt[i]; }
      poseNow() { for (const a of this.arms) { a.tgt = IDLE[a.key].slice(); this.snapArm(a); } this.writePose(0, true); this.root.updateMatrixWorld(true); }
      writePose(dt, snap) {
        const J = this.J, b = this.bp, t = this.bt, kk = snap ? 1 : 1 - Math.exp(-t.r * dt);
        for (const k of ['lean', 'twist', 'crouch', 'roll']) b[k] += (t[k] - b[k]) * kk;
        this.kick *= Math.exp(-5 * dt);
        const breath = Math.sin(this.t * 1.15) * 0.04, lean = b.lean + this.kick;
        J.yaw.position.set(0, 0, 0); J.yaw.scale.setScalar(1); J.yaw.rotation.set(0, this.yaw, 0);
        J.hips.position.y = HIPY - b.crouch + breath - this.walkBob();
        J.hips.rotation.set(lean * 0.25, 0, b.roll * 0.4);
        J.lowT.rotation.y = b.twist * 0.3;
        J.waist.rotation.set(lean * 0.75 + breath * 0.3, b.twist * 0.7, b.roll * 0.6);
        // the legs: each foot to its place on the floor (2-bone IK in its own plane)
        for (const l of J.legs) {
          const hy = J.hips.position.y - 0.12 - ANK + l.lift, fz = l.fz - Math.sin(lean * 0.25) * 0.4;
          const d = clamp(Math.hypot(fz, hy), 0.5, L1 + L2 - 0.02), a0 = Math.atan2(fz, hy);
          const a1 = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), kn = PI - Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
          l.hip.rotation.set(-(a0 + a1) - lean * 0.25, 0, l.s * 0.06);
          l.knee.rotation.x = kn;
          l.ank.rotation.x = (a0 + a1) - kn + lean * 0.25 + l.lift * 0.4;
        }
        // the tassets and the surcoat swing with the thighs
        J.tas.forEach((j, i) => { const l = J.legs[i % 2 === 0 ? 1 : 0], sw = l.hip.rotation.x; j.rotation.x = i < 2 ? Math.min(0, sw) * 0.5 - this.jit * 0.08 * Math.sin(this.t * 31 + i) : -0.12 - this.jit * 0.05; });
        J.tab.forEach((j, i) => { j.rotation.x = (i ? 1 : -1) * Math.min(0.5, Math.max(-0.1, -(J.legs[0].hip.rotation.x + J.legs[1].hip.rotation.x) * 0.3 + this.walk * 0.1)) + Math.sin(this.t * 1.7 + i) * 0.04; });
        // the arms
        for (const a of this.arms) {
          const c = a.cur, ka = snap ? 1 : 1 - Math.exp(-a.rate * dt);
          for (let i = 0; i < 6; i++) c[i] += (a.tgt[i] - c[i]) * ka;
          a.sh.position.copy(a.rest); a.sh.quaternion.identity(); a.sh.scale.setScalar(1);
          a.sh.rotation.set(c[1], a.s * c[0], a.s * c[2]);
          a.el.rotation.x = -c[3];
          a.wr.rotation.set(c[4], a.s * c[5], 0);
          if (a.fing) { const g = a.grip || 0; a.fing.forEach(([f1, f2], i) => { f1.rotation.x = -(0.25 + g * 1.25 + Math.sin(this.t * 2 + i) * 0.04); f2.rotation.x = -(0.3 + g * 1.3); }); a.thumb.rotation.x = 0.5 + g * 0.6; }
        }
        // the plates: a little play in them (more after a blow or a footfall)
        this.jit *= Math.exp(-3 * dt);
        J.pau.forEach((j, i) => { j.rotation.z = j.userData.rz + Math.sin(this.t * 23 + i * 2) * this.jit * 0.05; j.position.y = 1.5 + Math.abs(Math.sin(this.t * 17 + i)) * this.jit * 0.06; });
        // the helms look round, then at you
        const P = Pl();
        for (const h of J.helms) {
          let want = 0, nod = 0;
          if (P && this.state !== 'intro') { h.j.updateWorldMatrix(true, false); const hp = h.j.getWorldPosition(va); want = wrap(Math.atan2(P.pos.x - hp.x, P.pos.z - hp.z) - this.facingOf(h)); nod = clamp(Math.atan2(hp.y - P.pos.y - 1.5, hd(hp, P.pos)) * 0.6, -0.4, 0.5); }
          if (h.i) want += Math.sin(this.t * 0.6 + h.i * 2.1) * 0.5 * (1 - (this.alert || 0));
          h.look += (clamp(want, -1.1, 1.1) - h.look) * (snap ? 1 : 1 - Math.exp(-(h.i ? 2 : 3.5) * dt)); h.nod += (nod - h.nod) * (snap ? 1 : 1 - Math.exp(-3 * dt));
          h.j.rotation.set(h.nod, h.look, 0);
        }
        // the upper trunk: on the waist, or free
        if (!this.split) this.followWaist(); else this.placeUpper();
      }
      facingOf(h) { return this.split && h ? this.hi.yaw : this.yaw + this.bp.twist * 1.0; }
      walkBob() { return this.walk > 0.05 ? Math.abs(Math.sin(this.stride * PI / 2.6)) * 0.1 * this.walk : 0; }
      followWaist() {
        const J = this.J; this.root.updateMatrixWorld(true);
        ma.copy(this.root.matrixWorld).invert().multiply(J.anchor.matrixWorld);
        ma.decompose(J.up.position, J.up.quaternion, va);
        J.up.scale.setScalar(1);
      }
      // (split) the upper trunk where it floats: its place, its turn, its lean
      placeUpper() {
        const J = this.J, h = this.hi, r = this.root;
        J.up.position.set((h.pos.x - r.position.x) / (r.scale.x || 1), h.y, (h.pos.z - r.position.z) / (r.scale.z || 1));
        J.up.rotation.set(h.lean, h.yaw + h.spin, Math.sin(this.t * 1.3) * 0.05, 'YXZ'); J.up.scale.setScalar(1);
      }
      // where the upper trunk is in the world (its origin)
      upWorld(out) { this.root.updateMatrixWorld(true); return this.J.up.getWorldPosition(out || V()); }

      // ---------------------------------------------------------------- pieces that fly or fall (in the world; written back as local)
      // mode 'fly': from where it was (its world matrix at the start) to where its pose puts it, on an arc; 'drop': falls and tumbles;
      // 'lie': stays where it fell
      fly(node, dur, o) {
        o = o || {}; let pc = this.pieces.find((q) => q.n === node);
        node.updateWorldMatrix(true, false);
        const m0 = o.from ? o.from.clone() : node.matrixWorld.clone();
        if (!pc) { pc = this.addPiece(node); }
        Object.assign(pc, { mode: 'fly', t: -(o.delay || 0), dur, m0, to: o.to || null, arc: o.arc ?? 3, spin: o.spin ?? 2, ax: o.ax || V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), s0: o.s0 ?? 1, land: o.land || null, hidden: !!o.hide });
        if (o.hide) node.visible = false;
        return pc;
      }
      // (parents before their children: a child's place is worked out from where its parent is now)
      addPiece(node) {
        let d = 0; for (let p = node.parent; p && p !== this.root; p = p.parent) d++;
        const pc = { n: node, depth: d }; this.pieces.push(pc); this.pieces.sort((a, b) => a.depth - b.depth);
        return pc;
      }
      // a piece held where it is (in the world) until it flies again
      pin(node) { node.updateWorldMatrix(true, false); let pc = this.pieces.find((q) => q.n === node); if (!pc) pc = this.addPiece(node); const p = V(), q = new THREE.Quaternion(), s = V(); node.matrixWorld.decompose(p, q, s); Object.assign(pc, { mode: 'lie', p, q, s: s.x }); return pc; }
      drop(node, o) {
        o = o || {}; let pc = this.pieces.find((q) => q.n === node);
        node.updateWorldMatrix(true, false);
        if (!pc) { pc = this.addPiece(node); }
        const p = V(), q = new THREE.Quaternion(), s = V(); node.matrixWorld.decompose(p, q, s);
        Object.assign(pc, { mode: 'drop', p, q, s: s.x, v: o.v || V((Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3), w: o.w || V((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 4), r: o.r || 0.5, roll: !!o.roll, bounces: 0, t: 0 });
        return pc;
      }
      freePiece(node) { const i = this.pieces.findIndex((q) => q.n === node); if (i >= 0) this.pieces.splice(i, 1); node.visible = true; }
      tickPieces(dt) {
        if (!this.pieces.length) return;
        const r = this.root; r.updateMatrixWorld(true);
        for (const pc of this.pieces.slice()) {
          const n = pc.n, par = n.parent; if (!par) continue;
          par.updateWorldMatrix(true, false);
          if (pc.mode === 'fly') {
            pc.t += dt;
            if (pc.t < 0) { if (pc.hidden) n.visible = false; ma.copy(pc.m0); }
            else {
              n.visible = true;
              const e = clamp(pc.t / pc.dur, 0, 1), k = e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2;
              if (pc.to) mb.copy(pc.to); else { n.updateMatrix(); mb.multiplyMatrices(par.matrixWorld, n.matrix); } // where it goes: a place given, or where its pose puts it now
              const p0 = va, q0 = qa, s0 = vc, p1 = vb, q1 = qb, s1 = V(); pc.m0.decompose(p0, q0, s0); mb.decompose(p1, q1, s1);
              const p = p0.clone().lerp(p1, k); p.y += pc.arc * Math.sin(PI * k);
              const q = q0.clone().slerp(q1, k); if (pc.spin) q.multiply(new THREE.Quaternion().setFromAxisAngle(pc.ax, pc.spin * Math.sin(PI * k) * PI));
              const sc = lerp(pc.s0 * s0.x, s1.x, sstep(0, 1, e));
              ma.compose(p, q, V(sc, sc, sc));
              if (e >= 1) {
                if (pc.to) { pc.mode = 'lie'; pc.p = V(); pc.q = new THREE.Quaternion(); const s = V(); pc.to.decompose(pc.p, pc.q, s); pc.s = s.x; }
                else { this.pieces.splice(this.pieces.indexOf(pc), 1); n.updateMatrixWorld(true); }
                if (pc.land) { const f = pc.land; pc.land = null; f(); }
                if (!pc.to) continue;
              }
            }
          } else {
            if (pc.mode === 'drop') {
              pc.t += dt; pc.v.y -= 18 * dt;
              pc.p.addScaledVector(pc.v, dt);
              const fl = this.floorAt(pc.p.x, pc.p.z);
              if (pc.p.y - pc.r < fl) {
                pc.p.y = fl + pc.r;
                if (pc.v.y < -2.5 && pc.bounces < 3) { pc.bounces++; pc.v.y = -pc.v.y * 0.3; pc.v.x *= 0.6; pc.v.z *= 0.6; pc.w.multiplyScalar(0.5); this.clank(pc.p, Math.min(1, -pc.v.y / 6)); }
                else { pc.v.y = 0; pc.v.x *= Math.exp(-3 * dt); pc.v.z *= Math.exp(-3 * dt); pc.w.multiplyScalar(Math.exp(-(pc.roll ? 1 : 4) * dt)); }
                if (pc.roll) { const sp = Math.hypot(pc.v.x, pc.v.z); if (sp > 0.05) pc.w.set(pc.v.z / pc.r, 0, -pc.v.x / pc.r); }
                if (pc.t > 2.5 && Math.hypot(pc.v.x, pc.v.y, pc.v.z) < 0.3) pc.mode = 'lie';
              }
              const wl = pc.w.length(); if (wl > 1e-4) pc.q.premultiply(qa.setFromAxisAngle(va.copy(pc.w).divideScalar(wl), wl * dt));
            }
            ma.compose(pc.p, pc.q, V(pc.s, pc.s, pc.s));
          }
          mb.copy(par.matrixWorld).invert().multiply(ma);
          mb.decompose(n.position, n.quaternion, n.scale);
          n.updateMatrixWorld(true);
        }
      }
      floorAt(x, z) { const w = G.world; const f = w && w.floorBelow ? w.floorBelow(x, 3, z) : 0; return f > -50 ? f : -60; }
      clank(p, k) { if (k < 0.15) return; G.sfx.impact(p, 'metal'); if (k > 0.5) { G.fx.sparks(p, V(0, 1, 0), 6, 0xffd8a0, 4); G.fx.dust(p.clone().setY(p.y - 0.3), V(0, 1, 0), 0x6a6460, 4); } }

      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt;
        if (!this.home) this.home = this.pos.clone();
        if (this.flinchCd > 0) this.flinchCd -= dt;
        this.groupLook();
        if (this.state === 'intro') this.tickIntro(dt);
        else {
          this.watch(dt);
          const r = this.rate();
          this.cd -= dt * r;
          if (this.act) {
            const a = this.act; a.t += dt * r;
            let done = true;
            try { const fn = this['a_' + a.k]; done = !fn || fn.call(this, a, dt); } catch (e) { console.error(e); done = true; }
            if (done && this.act === a) this.end();
          } else if (this.state === 'fight') { this.stroll(dt); if (this.cd <= 0 && !(this.graceT > 0)) this.choose(); }
          if (this.graceT > 0) this.graceT -= dt;
          // (split) the upper trunk's own moves beside the lower's
          if (this.split) this.tickUpper(dt, r);
        }
        this.J.clk.position.x = this.t % 600;
        this.root.position.copy(this.pos);
        this.legs(dt);
        this.writePose(dt);
        this.tickPieces(dt);
        this.vis(dt);
        this.updateHits();
        this.bar();
      }
      // a guest's copy: the pose comes from the host; the hall's suits, the rings and the glow are worked out here
      puppetTick(dt) {
        this._pup = true; this.t += dt; this.groupLook();
        if (this.state === 'intro') { this.introT += dt; this.suits(this.introT, dt); if (this.introT > 6.4) this.state = 'fight'; }
        this.split = this.flag(0);
        this.root.updateMatrixWorld(true); this.vis(dt);
      }
      get _intro() { return this.state === 'intro'; }
      groupLook() { const i = this.mbI | 0; if (this.vk !== i) this.setVariant(i); }
      updateHits() {
        this.root.updateMatrixWorld(true);
        this.waistHit.r = this.split ? 0.95 : 0.001;
        for (const p of this.parts) {
          for (const h of p.hitW) if (h.n) h.w.copy(h.o).applyMatrix4(h.n.matrixWorld);
          if (p.hitW.length) { p.centerRef.copy(p.hitW[0].w); p.pos.copy(p.hitW[0].w); p.pos.y -= p.height * 0.5; }
        }
      }
      // ---- the glow: the light inside, an arm about to strike, the rings of force on the floor (every machine)
      vis(dt) {
        const J = this.J, rage = this.phase === 3 ? 1 : this.phase === 2 ? 0.6 : 0.3, flick = 0.85 + 0.15 * Math.sin(this.t * 13) * Math.sin(this.t * 7.3);
        const op = (this.state === 'intro' ? clamp((this.introT - 4.2) / 1.2, 0, 1) : 1) * (this.dead ? clamp(1 - (this.deathT - 1) / 3, 0, 1) : 1);
        this.mG.opacity = (0.55 + rage * 0.35) * flick * op;
        this.mK.opacity = (0.18 + rage * 0.14) * flick * op;
        // (its strength as it stood with a light of its own, whatever the area's lights are multiplied by: a light of the pool fades sooner
        // with distance, so a little more of it - the same on the floor and the plates some 3 to 4 m off. The pool sets it a little higher up)
        if (this.light) { this.light.pos.set(0, 1.1, 1.2).applyMatrix4(J.upT.matrixWorld); this.light.pos.y -= 0.25; this.light.intensity = (5 + rage * 5) * 1.7 * flick * op / (G.LIGHT_K || 1); }
        J.coreU.scale.set(0.95, 1.0, 0.65).multiplyScalar(0.9 + 0.1 * Math.sin(this.t * 2.3)); J.coreL.scale.set(0.75, 0.8, 0.55).multiplyScalar(0.9 + 0.1 * Math.sin(this.t * 2.3 + 1));
        for (const a of this.arms) { const c = a.glow.scale.x / (0.3 * a.k); a.gm.opacity = Math.min(1, (0.5 + rage * 0.3) * op * flick + Math.max(0, c - 1) * 0.8); }
        J.flame.visible = this.split && !this.dead; if (J.flame.visible) { J.flame.scale.set(0.75 + Math.sin(this.t * 17) * 0.08, 1 + Math.sin(this.t * 11) * 0.2, 0.6); this.mF.opacity = 0.35 + 0.15 * Math.sin(this.t * 23); }
        // the crossbow's string to its nut
        const nz = J.xNut.position.z, tipX = 1.4, tz = 1.05; for (let i = 0; i < 2; i++) { const s = J.xStr[i], x0 = (i ? 1 : -1) * tipX, dx = -x0, dz = nz - tz; s.position.set(x0 / 2, 0.05, (tz + nz) / 2); s.scale.set(Math.hypot(dx, dz), 1, 1); s.rotation.set(0, -Math.atan2(dz, dx) + (i ? PI : 0), 0); }
        J.xBolt.visible = nz < 0.5; J.xBolt.position.z = nz - 0.25;
        // the rings
        J.rings.forEach((m, i) => this.ringAt(i, m, m.visible ? m.scale.x : 0, this.var.glow, 0.75, 12));
      }
      // ---------------------------------------------------------------- health: phases, flinches, arms shot off
      watch(dt) {
        const f = this.hp / this.maxHp;
        if (this.phase === 1 && f <= NUM.phase[0] && !this.act2) this.phaseUp(2);
        else if (this.phase === 2 && f <= NUM.phase[1]) this.phaseUp(3);
        const now = this.t; this.dmgWin = this.dmgWin.filter((q) => now - q[0] < 1.2);
        if (this.flinchCd <= 0 && this.state === 'fight' && this.dmgWin.reduce((s, q) => s + q[1], 0) > this.maxHp * 0.05) this.flinch();
        if (this._hp0 != null && this.hp < this._hp0) this.dmgWin.push([now, this._hp0 - this.hp]);
        this._hp0 = this.hp;
        void dt;
      }
      // a flinch: the plates rattle, it rocks back a step (what it was doing goes on: a stagger is only the look of it)
      flinch() { this.flinchCd = 4.5; this.dmgWin = []; this.kick = -0.35; this.jit = 1; G.sfx.impact(this.pos.clone().setY(5), 'metal'); G.sfx.monster(this.pos.clone().setY(6), 'groan', 0.5, 0.8); }
      phaseUp(ph) {
        this.phase = ph; this.gateT0 = this.t; this.end(1.2);
        const P = Pl(); P.addShake(0.55);
        G.sfx.monster(this.pos.clone().setY(6), 'roar', ph === 3 ? 0.3 : 0.38, 1.4); G.sfx.rumble && G.sfx.rumble(1.2, 0.8);
        G.vfx.nova(this.pos.clone().setY(0.1), 9, 0.5, { style: 'shock', dome: false, ground: this.var.glow });
        this.jit = 1.5;
        // the arms shot off come back to their sockets
        for (const a of this.arms) if (!a.alive) this.regrow(a);
        if (ph === 3) this.act = { k: 'split', t: 0 };
      }
      blocked() { return NUM.guardK; }
      armHurt(a, d) {
        if (this._pup || this.dead) return;
        a.dmgT = (a.dmgT || 0) + d;
        this.hp = this.toGate(Math.max(0, this.hp - d * NUM.armShare));
        if (this.hp <= 0 && !this.dead) { this.hp = 0; this.kill(); }
      }
      onPartDeath(p) {
        if (this.dead) return false;
        const a = this.arms.find((q) => q.part === p);
        if (a) { if (!this._pup) this.sever(a); return false; }
        if (this.hp > 0) return false;
        this.kill(); return true;
      }
      // an arm shot off: it falls from its socket and lies on the floor; its move is gone until the next phase
      sever(a) {
        if (!a.alive) return;
        a.alive = false; a.part.alive = false;
        // (the run of three strikes with whatever arm its blow of the moment uses: that one's arms count as its own)
        const u = this.act && [].concat(this.act.uses || [], (this.act.sub && this.act.sub.uses) || []);
        if (u && u.includes(a.key)) this.end(1.0);
        if (this.act2 && this.act2.uses && this.act2.uses.includes(a.key)) this.endUpper(1.0);
        this.root.updateMatrixWorld(true);
        const at = a.sh.getWorldPosition(V());
        G.fx.sparks(at, V(0, 1, 0), 18, 0xffe0b0, 8); G.fx.explosion(at, 1.2, this.var.glow, { decal: false, noSmoke: true, noRing: true });
        G.sfx.shieldBreak(at); G.sfx.monster(this.pos.clone().setY(6), 'groan', 0.6, 1);
        const out = V(at.x - this.pos.x, 0, at.z - this.pos.z).normalize();
        this.drop(a.sh, { v: out.multiplyScalar(3).setY(2.5), r: 0.6 });
        a.glow.visible = false;
        if (!this._cutTip) { this._cutTip = true; G.ui.toastSmall('🛡 ' + ARM_NAME[a.key] + 'を落とした'); }
      }
      regrow(a) {
        if (a.alive) return;
        a.alive = true; a.hpK = 1; a.part.alive = true; a.glow.visible = true;
        this.armIdle(a); this.snapArm(a);
        this.fly(a.sh, 1.1, { arc: 2.5, spin: 1, land: () => { this.root.updateMatrixWorld(true); const p = a.sh.getWorldPosition(V()); G.sfx.impact(p, 'metal'); G.fx.sparks(p, V(0, 1, 0), 10, 0xffe0b0, 5); this.jit = 1; } });
      }
      // ---------------------------------------------------------------- walking
      stroll(dt) {
        const P = Pl(), d = this.playerDistH();
        this.face(P.pos, dt, 1.6);
        let sp = 0;
        if (d > 7.5) sp = NUM.walk; else if (d < 3.5) sp = -NUM.walk * 0.6;
        this.moveBy(sp, dt);
        for (const a of this.arms) if (!a.busy) this.armIdle(a);
        this.bodyTo({ lean: 0.04, twist: 0, crouch: 0, roll: 0 }, 3);
      }
      // move along its facing (sp < 0 backs away); the stride is counted from what it covered
      moveBy(sp, dt, dir) {
        const fx = dir ? dir.x : Math.sin(this.yaw), fz = dir ? dir.z : Math.cos(this.yaw), x0 = this.pos.x, z0 = this.pos.z;
        if (sp) this.groundMove(fx * Math.sign(sp), fz * Math.sign(sp), Math.abs(sp), dt, 2.2);
        const moved = Math.hypot(this.pos.x - x0, this.pos.z - z0);
        this.walk = U.damp(this.walk, moved > 1e-4 ? 1 : 0, 6, dt);
        this.stride += moved * (sp < 0 ? -1 : 1);
        return moved;
      }
      // the feet: each set down on its own count of the stride; a footfall shakes the plates and the floor
      legs(dt) {
        const J = this.J, ph = this.stride * PI / 2.6;
        J.legs.forEach((l, i) => {
          const s = Math.sin(ph + i * PI), c = Math.cos(ph + i * PI);
          const want = this.walk * s * 0.85 + (this.stance ? this.stance[i] : 0), lift = this.walk * Math.max(0, c) * 0.55 + (this.liftLeg === i ? this.liftK || 0 : 0);
          l.fz = U.damp(l.fz, want, 10, dt); l.lift = U.damp(l.lift, lift, this.liftLeg === i ? 14 : 10, dt);
          const down = c < 0;
          if (this.walk > 0.3 && down && !l.down) { this.footfall(l); }
          l.down = down;
        });
      }
      footfall(l) {
        this.root.updateMatrixWorld(true); const p = l.ank.getWorldPosition(V()); p.y = 0.05;
        G.fx.dust(p, V(0, 1, 0), 0x6a645e, 4); this.jit = Math.max(this.jit, 0.5);
        if (Math.random() < 0.6) G.sfx.impact(p, 'metal');
        const P = Pl(), d = hd(P.pos, p); if (d < 14) P.addShake(0.08 * (1 - d / 14));
      }

      // ---------------------------------------------------------------- the opening: the suits along the gallery come to life, step down,
      // walk in and fly apart into the giant's pieces
      introHide() {
        const J = this.J; this.introT = 0;
        this.introNodes = [J.yaw, J.up].concat(this.arms.map((a) => a.sh));
        for (const n of this.introNodes) n.visible = false;
      }
      tickIntro(dt) {
        this.introT += dt; const t = this.introT, P = Pl(), J = this.J;
        const H = this.world.fbHalls, own = H && (this.mbI | 0) === 0 && H.stands.length >= 8;
        this.face(P.pos, dt, 2);
        this.suits(t, dt);
        // which piece comes from which suit: the far end's two the trunks, the sides' the arms (its right side's on the hall's right)
        if (!this._i0) {
          this._i0 = true; G.sfx.rumble && G.sfx.rumble(1.4, 0.4);
          this.root.updateMatrixWorld(true);
          const order = [[J.yaw, 6, 0], [J.up, 7, 0.25], [this.armBy.S.sh, 0, 0.5], [this.armBy.H.sh, 3, 0.62], [this.armBy.P.sh, 1, 0.74], [this.armBy.D.sh, 4, 0.86], [this.armBy.X.sh, 2, 0.98], [this.armBy.G.sh, 5, 1.1]];
          this.introPlan = order.map(([n, si, dl]) => ({ n, si, at: 3.3 + dl, done: false }));
          if (!own) for (const q of this.introPlan) q.at = 1.6 + (q.at - 3.3) * 1.3;
        }
        for (const q of this.introPlan) {
          if (q.done || t < q.at) continue;
          q.done = true;
          let from;
          if (own) {
            const st = H.stands[q.si]; st.fig.updateMatrixWorld(true);
            from = st.fig.matrixWorld.clone(); st.fig.visible = false; st.gone = true; q.at = STAND_AT[q.si];
            const p = V().setFromMatrixPosition(from).add(V(0, 1, 0)); G.fx.sparks(p, V(0, 1, 0), 12, 0xd8e8ff, 6); G.fx.dust(p.clone().setY(0.1), V(0, 1, 0), 0x6a6460, 6); G.sfx.impact(p, 'metal');
          } else {
            from = new THREE.Matrix4().compose(this.pos.clone().add(V(U.rand(-9, 9), U.rand(14, 18), U.rand(-9, 9))), new THREE.Quaternion().setFromEuler(new THREE.Euler(U.rand(-2, 2), U.rand(-3, 3), U.rand(-2, 2))), V(1, 1, 1));
          }
          this.fly(q.n, own ? 1.0 : 1.2, { from, s0: own ? FIG_S : 1, arc: own ? 3.5 : 0, spin: 1.5, hide: false, land: () => { this.root.updateMatrixWorld(true); const p = q.n.getWorldPosition(V()); G.sfx.impact(p, 'metal'); G.fx.sparks(p, V(0, 1, 0), 14, 0xffe0b0, 6); this.jit = 1.2; P.addShake(0.15); } });
          q.n.visible = true;
        }
        if (t > 4.8 && !this._i2) { this._i2 = true; this.jit = 2; G.sfx.monster(this.pos.clone().setY(6), 'roar', 0.34, 1.5); G.sfx.rumble && G.sfx.rumble(1.2, 0.9); P.addShake(0.7); G.ui.banner(this.def.name, '— 大回廊の甲冑が寄り集まる —', true); this.bodyTo({ lean: -0.25 }, 3); for (const a of this.arms) this.armTo(a, [IDLE[a.key][0] + 0.5, -1.2, 0.8, 0.6, 0.4, 0], 3); }
        if (t > 5.6 && !this._i3) { this._i3 = true; this.bodyTo({ lean: 0.04 }, 2); for (const a of this.arms) this.armIdle(a, 2); }
        if (t > 6.4) { this.state = 'fight'; this.cd = 1.2; for (const n of this.introNodes) n.visible = true; }
      }
      // the gallery's suits in the opening (every machine by its own clock): the slits light up one after another, the helms turn to the
      // middle, they step down from the plinths and walk in
      suits(t, dt) {
        const H = this.world.fbHalls; if (!H || (this.mbI | 0) !== 0) return;
        const c = this.pos;
        H.stands.forEach((st, i) => {
          if (st.gone || !st.fig) return;
          if (t >= STAND_AT[i]) { st.gone = true; st.fig.visible = false; return; }
          const lit = clamp((t - 0.3 - i * 0.14) / 0.4, 0, 1);
          st.eye.material.opacity = lit * (0.7 + 0.3 * Math.sin(t * 15 + i));
          st.eye.material.color.setHex(this.var.glow);
          const want = Math.atan2(c.x - st.fig.position.x, c.z - st.fig.position.z);
          if (t > 0.6 + i * 0.14) { st.helm.rotation.y = U.damp(st.helm.rotation.y, clamp(wrap(want - st.fig.rotation.y), -1.2, 1.2), 5, dt); if (!st.turned) { st.turned = true; G.sfx.stoneGrind && G.sfx.stoneGrind(st.fig.position, 0.3); } }
          const w0 = 1.5 + (i % 4) * 0.12;
          if (t > w0) {
            if (st.col && !st.colOff) { st.colOff = true; BS.clearCol(this.world, st.col); }
            st.fig.rotation.y += wrap(want - st.fig.rotation.y) * Math.min(1, dt * 4);
            st.helm.rotation.y = U.damp(st.helm.rotation.y, 0, 4, dt);
            const d = hd(st.fig.position, c), k = clamp((t - w0) / 0.35, 0, 1);
            if (d > 5) { const sp = 3.6 * dt; st.fig.position.x += (c.x - st.fig.position.x) / d * sp; st.fig.position.z += (c.z - st.fig.position.z) / d * sp; }
            st.fig.position.y = lerp(st.y, 0, k) + Math.abs(Math.sin(t * 7 + i)) * 0.06;
            const sw = Math.sin(t * 7 + i) * 0.5; st.legs[0].rotation.x = sw; st.legs[1].rotation.x = -sw;
            if (Math.sin(t * 7 + i) * Math.sin((t - dt) * 7 + i) < 0 && Math.random() < 0.5) G.sfx.impact(st.fig.position, 'metal');
          }
        });
      }

      // ---------------------------------------------------------------- choosing
      choose() {
        const d = this.playerDistH(), ph = this.phase, big = BS.bigFree ? BS.bigFree(this) : true;
        const L = ATK.filter((a) => !a.up && a.ph <= ph && d >= (a.min || 0) && d <= (a.max || 99) && (big || a.plain) && this.has(a) && (!this.split || a.low) && !this.clash(a.k, this.act2 && this.act2.k));
        if (!L.length) { this.cd = 0.4; return; }
        const pick = this.pickW(L, this.last);
        this.last = pick.k;
        this.act = { k: pick.k, t: 0, uses: pick.uses };
      }
      // the two halves never ask two things of you at once: no spin to crouch under while there is a stamp and its ring to jump, no hand
      // reaching for you while the upper trunk strikes
      clash(low, up) { return !!up && (low === 'grab' || (low === 'stomp' && up === 'spin')); }
      has(a) { return !a.uses || a.uses.every((k) => this.armBy[k].alive); }
      pickW(L, last) {
        const wt = (a) => a.w * (a.k === last ? 0.25 : 1);
        let tot = 0; for (const a of L) tot += wt(a);
        let x = Math.random() * tot; for (const a of L) { x -= wt(a); if (x <= 0) return a; }
        return L[0];
      }
      end(cd) {
        const a = this.act;
        if (a) this.clean(a);
        this.act = null;
        this.cd = cd ?? [1.45, 1.2, 1.05][this.phase - 1];
        this.liftLeg = -1; this.liftK = 0; this.stance = null;
        this.setFlag(2, false);
      }
      clean(a) {
        for (const o of a.tl || []) { G.fx.endTelegraph(o); G.fx.endTeleLine(o); }
        a.tl = [];
        if (a.ring != null) this.J.rings[a.ring].visible = false;
        if (a.held) this.letGo(a, false);
        for (const k of a.uses || []) { const arm = this.armBy[k]; arm.busy = null; arm.glow.scale.setScalar(0.3 * arm.k); }
        if (a.scat) this.reassembleNow();
        if (a.sub) { this.clean(a.sub); a.sub = null; }
      }
      tl(a, o) { (a.tl || (a.tl = [])).push(o); return o; }
      // an arm about to strike lights up at its socket
      charge(k, v) { const a = this.armBy[k]; if (a) a.glow.scale.setScalar(0.3 * a.k * (1 + v * 1.6)); }
      busy(a, keys) { for (const k of keys) this.armBy[k].busy = a; a.uses = Array.from(new Set((a.uses || []).concat(keys))); }
      tipW(arm, which, out) { this.root.updateMatrixWorld(true); return (which ? arm.p1 : arm.p0).getWorldPosition(out || V()); }
      fwd(yaw) { const y = yaw ?? this.yaw; return V(Math.sin(y), 0, Math.cos(y)); }
      // the player's body as a short upright line (feet to the top of the head): its nearest distance to a segment
      segD(A, B) {
        const P = Pl(), y0 = P.pos.y + 0.2, y1 = P.pos.y + (P.crouching ? 1.1 : 1.7);
        let best = 99;
        for (let i = 0; i <= 8; i++) { const k = i / 8, x = A.x + (B.x - A.x) * k, y = A.y + (B.y - A.y) * k, z = A.z + (B.z - A.z) * k; const dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0; const d = Math.hypot(x - P.pos.x, z - P.pos.z, dy); if (d < best) best = d; }
        return best;
      }
      feetUp() { const P = Pl(), f = Math.max(0, this.floorAt(P.pos.x, P.pos.z)); return P.pos.y - (this.aside && Math.abs(f - this.aside.y) > 0.1 ? 0 : f) >= 0.6; }
      // a ring of force running out over the floor from c (jump it): drawn on every machine from its marker
      ringStart(a, i, c) { const m = this.J.rings[i]; m.visible = true; m.position.set(c.x - this.root.position.x, 0.08, c.z - this.root.position.z); m.scale.setScalar(0.5); a.ring = i; a.ringC = c.clone(); a.ringHit = false; }
      ringStep(a, r, dmg) {
        const m = this.J.rings[a.ring]; if (!m) return;
        m.position.set(a.ringC.x - this.pos.x, 0.08, a.ringC.z - this.pos.z); m.scale.setScalar(Math.max(0.5, r));
        const P = Pl();
        this.area(() => { if (!a.ringHit && Math.abs(hd(P.pos, a.ringC) - r) < 0.75 && !this.feetUp()) { a.ringHit = true; this.hit(dmg, 'aoe', P.pos.clone()); P.vel.y = Math.max(P.vel.y, 4); } }, a, 0, { ringHit: false }, 0.6);
      }
      ringEnd(a) { if (a.ring != null) { this.J.rings[a.ring].visible = false; a.ring = null; } }
      tip(key, text) { if (this._pup) return; const k = '_tip_' + key; if ((this[k] || 0) >= 2) return; this[k] = (this[k] || 0) + 1; G.ui.toastSmall(text); }

      // ================================================================ the moves (a.t: its own clock, quicker with its tempo)
      // 剣の薙ぎ: bent low, it scythes the sword round over the floor from its right to its left (jump it). Phase 2: back again.
      a_sweep(a, dt) {
        const P = Pl(), S = this.armBy.S, q = a.quick ? 0.72 : 1, W = 1.05 * q, GO = 0.42, n = this.phase >= 2 && !a.quick ? 2 : 1;
        if (!a.i) { a.i = 1; a.t0 = 0; a.sd = 1; this.busy(a, ['S']); a.tc = this.tl(a, this.tele(this.pos, 8.6, W, 0, [this.yaw, 2.45])); this.tip('sweep', '⚠ 剣の薙ぎ — 跳べ'); G.sfx.attackWind(this.pos, true); }
        const t = a.t - a.t0, y0 = 1.75 * a.sd, y1 = -1.55 * a.sd, tw0 = -0.6 * a.sd, tw1 = 0.7 * a.sd;
        if (t < W) {
          this.face(P.pos, dt, 2.5); G.fx.teleMove(a.tc, this.pos, this.yaw); // (the sector the blade goes through, turning with it)
          const k = sstep(0, 1, t / W);
          this.bodyTo({ twist: tw0 * k, crouch: 0.6 * k, lean: 0.15 * k, roll: 0 }, 5);
          this.armTo(S, a.sd > 0 ? [y0, -1.25, 0.55, 0.55, 1.2, 0] : [y0, -0.9, 0.3, 0.3, 0.6, 0], 5);
          this.charge('S', k);
          return false;
        }
        const k = Math.min(1, (t - W) / GO), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        if (!a.go) { a.go = true; a._sw = null; a.arm0 = S.cur.slice(); G.sfx.whoosh(0.6, 1.5); G.sfx.swing && G.sfx.swing(true); this.charge('S', 0); }
        const yaw = lerp(y0, y1, e), tw = lerp(tw0, tw1, e), cr = 1.35 + Math.sin(PI * e) * 0.1;
        this.bt.twist = this.bp.twist = tw; this.bt.crouch = this.bp.crouch = cr; this.bt.lean = this.bp.lean = 0.5;
        const f = (1.75 - yaw) / 3.5 * 8, i0 = Math.max(0, Math.min(7, Math.floor(f))), kin = Math.min(1, k / 0.15);
        S.tgt = SWEEP[i0].map((x, i) => lerp(a.arm0[i], lerp(x, SWEEP[i0 + 1][i], f - i0), kin)); this.snapArm(S);
        // you are hit when the blade itself passes you unless your feet are up
        const g = this.tipW(S, 0), tip = this.tipW(S, 1), sd = a.sd;
        this.each(a, a.i, { hitP: false, _sw: null }, () => {
          if (a.hitP || !this.swung(a, g, tip, 1) || this.feetUp()) return;
          a.hitP = true; this.hit(NUM.dmg.sweep, 'melee', P.pos.clone());
          const o = V(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize(), tg = V(o.z, 0, -o.x).multiplyScalar(sd);
          P.vel.addScaledVector(o, 6).addScaledVector(tg, 7); P.vel.y = Math.max(P.vel.y, 4.5);
        });
        if (k > 0.1 && k < 0.95 && Math.random() < dt * 40) { const tp = this.tipW(S, 1, vb); G.fx.sparks(tp.setY(0.15), V(0, 1, 0), 2, 0xffd0a0, 3); }
        if (t > W + GO + 0.35) {
          if (a.i < n) { a.i++; a.t0 = a.t - W * 0.45; a.sd = -a.sd; a.go = false; a.hitP = false; a.tc = this.tl(a, this.tele(this.pos, 8.6, W * 0.55, 0, [this.yaw, 2.45])); return false; }
          if (t > W + GO + 0.75) return true;
          this.bodyTo({ twist: 0, crouch: 0.2, lean: 0.05 }, 3); this.armIdle(S, 3);
        }
        return false;
      }
      // 槌の叩きつけ: the hammer raised high, brought down on where you stand (leave the circle); from phase 2 a ring of force runs out
      // from it over the floor (jump it)
      a_slam(a, dt) {
        const P = Pl(), H = this.armBy.H, q = a.quick ? 0.75 : 1, W = 1.15 * q, GO = 0.24;
        if (!a.T) {
          this.busy(a, ['H']);
          const d = this.playerDistH(), dir = V(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize();
          a.step = clamp(d - 6.6, 0, 3.5); a.dir = dir; a.yaw = Math.atan2(dir.x, dir.z);
          // where the head comes down: ahead of it, a little to its left (the hammer's side)
          const side = V(dir.z, 0, -dir.x);
          a.T = this.pos.clone().addScaledVector(dir, a.step + 6.2).addScaledVector(side, 0.9).setY(0);
          this.tl(a, this.tele(a.T, 3.4, W + GO));
          G.sfx.attackWind(this.pos, true);
        }
        const t = a.t;
        if (t < W) {
          const k = sstep(0, 1, t / W);
          this.yaw += wrap(a.yaw - this.yaw) * Math.min(1, dt * 6);
          if (a.step > 0) this.moveBy(a.step / W * this.rate(), dt, a.dir);
          this.bodyTo({ twist: -0.35 * k, lean: -0.22 * k, crouch: 0.1, roll: 0 }, 5);
          this.armTo(H, [0.15, -2.95, 0.3, 1.25, 0.7, 0], 4.5);
          this.charge('H', k);
          return false;
        }
        const k = Math.min(1, (t - W) / GO), e = k * k;
        this.bt.lean = this.bp.lean = lerp(-0.22, 0.55, e); this.bt.crouch = this.bp.crouch = lerp(0.1, 1.0, e); this.bt.twist = this.bp.twist = lerp(-0.35, -0.3, e);
        H.tgt = [lerp(0.15, -0.3, e), lerp(-2.95, -0.62, e), lerp(0.3, 0.1, e), lerp(1.25, 0.1, e), lerp(0.7, 0.55, e), 0]; this.snapArm(H);
        if (k >= 1 && !a.hitDone) {
          a.hitDone = true; this.charge('H', 0);
          const T = a.T; P.addShake(Math.max(0.15, 0.9 - hd(P.pos, T) * 0.05));
          G.sfx.impact(T, 'metal'); G.sfx.explosion && G.sfx.explosion(T, 1.4); G.sfx.rumble && G.sfx.rumble(0.5, 0.7);
          G.fx.dust(T.clone().setY(0.1), V(0, 1, 0), 0x6a645e, 26); G.fx.sparks(T.clone().setY(0.3), V(0, 1, 0), 22, 0xffd8a0, 9);
          G.vfx.nova(T.clone().setY(0.05), 3.4, 0.35, { style: 'shock', dome: false, ground: this.var.glow });
          G.vfx.quake && G.vfx.quake(T, 3.4, a.dir);
          this.area(() => { if (hd(P.pos, T) < 3.4 && P.pos.y < 2.6) { this.hit(NUM.dmg.slam, 'aoe', T.clone()); P.vel.y = Math.max(P.vel.y, 5); } });
          if (this.phase >= 2) { this.ringStart(a, 0, T); this.tip('ring', '⚠ 床を走る衝撃 — 跳べ'); }
          this.jit = 1.2;
        }
        if (a.ring != null) { const rr = 0.5 + (t - W - GO) / 1.0 * 11; this.ringStep(a, rr, NUM.dmg.ring); if (rr > 11.5) this.ringEnd(a); }
        if (t > W + GO + 0.55) { this.bodyTo({ lean: 0.05, crouch: 0.15, twist: 0 }, 2.5); this.armIdle(H, 2.5); }
        return t > W + GO + 1.15 && a.ring == null;
      }
      // 槍の突き: the spear drawn back, then driven along a line at you (step aside); phase 2: three running thrusts
      a_thrust(a, dt) {
        const P = Pl(), S = this.armBy.P, n = a.quick ? 1 : this.phase >= 2 ? 3 : 1, GO = 0.26, L = 10; // (L: as far as the spear's head gets)
        if (!a.i) { a.i = 1; a.t0 = 0; this.busy(a, ['P']); }
        const W = (a.i === 1 ? 0.95 : 0.62) * (a.quick ? 0.75 : 1), t = a.t - a.t0;
        if (!a.dir) {
          const side = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(-1.5), o = this.pos.clone().add(side);
          a.o = o; a.dir = V(P.pos.x - o.x, 0, P.pos.z - o.z).normalize(); a.yaw = Math.atan2(a.dir.x, a.dir.z);
          a.line = this.tl(a, this.teleL(o.clone().setY(0.05), o.clone().addScaledVector(a.dir, L).setY(0.05), 2.4, W));
          this.tip('thrust', '⚠ 槍の突き — 横へ');
          G.sfx.attackWind(this.pos, false);
        }
        if (t < W) {
          const k = sstep(0, 1, t / W);
          this.yaw += wrap(a.yaw + 0.25 - this.yaw) * Math.min(1, dt * 7);
          this.bodyTo({ twist: 0.35 * k, lean: -0.05, crouch: 0.35 * k }, 5);
          this.armTo(S, [0.15, 0.45, 0.2, 1.9, 1.5, 0], 6);
          this.charge('P', k);
          return false;
        }
        const k = Math.min(1, (t - W) / GO), e = 1 - Math.pow(1 - k, 3);
        if (!a.go) { a.go = true; G.sfx.whoosh(0.35, 1.7); this.charge('P', 0); }
        this.bt.twist = this.bp.twist = lerp(0.35, -0.3, e); this.bt.lean = this.bp.lean = lerp(-0.05, 0.4, e); this.bt.crouch = this.bp.crouch = 0.5;
        S.tgt = [lerp(0.15, -0.1, e), lerp(0.45, -1.22, e), lerp(0.2, 0.05, e), lerp(1.9, 0.05, e), lerp(1.5, 1.2, e), 0]; this.snapArm(S);
        if (k < 1) this.moveBy(4.5 * this.rate() * (1 - k), dt, a.dir);
        if (k > 0.35 && t < W + GO + 0.3) {   // (not once the spear is drawn back)
          const o = a.o, was = a.hitP;
          this.each(a, a.i, { hitP: false }, () => {
            const dx = P.pos.x - o.x, dz = P.pos.z - o.z, al = dx * a.dir.x + dz * a.dir.z, lat = Math.abs(dx * a.dir.z - dz * a.dir.x);
            if (!a.hitP && al > 0 && al < L && lat < 1.2 && P.pos.y < 3.5) { a.hitP = true; this.hit(NUM.dmg.thrust, 'melee', P.pos.clone()); P.vel.addScaledVector(a.dir, 9); P.vel.y = Math.max(P.vel.y, 3); }
          });
          if (!was && k > 0.6 && !a.spk) { a.spk = true; const tp = this.tipW(S, 1, vb); G.fx.dust(tp.setY(0.1), V(0, 1, 0), 0x6a645e, 6); }
        }
        if (t > W + GO + 0.3) {
          if (a.i < n) { a.i++; a.t0 = a.t; a.dir = null; a.go = false; a.hitP = false; a.spk = false; return false; }
          if (t > W + GO + 0.8) return true;
          this.bodyTo({ twist: 0, lean: 0.05, crouch: 0.15 }, 2.5); this.armIdle(S, 2.5);
        }
        return false;
      }
      // 弩の斉射: the crossbow on its lower right arm raised and aimed; heavy bolts loosed one by one along a thin line (behind a pillar,
      // or keep moving)
      a_volley(a, dt) {
        const P = Pl(), X = this.armBy.X, J = this.J, n = this.phase >= 2 ? 4 : 3, W = 0.75, AIM = 0.55, GAP = 0.36;
        if (!a.s) { a.s = true; a.i = 0; a.nt = W; this.busy(a, ['X', 'G']); this.tip('volley', '⚠ 弩 — 柱の陰へ'); G.sfx.chain && G.sfx.chain(0.3, 0.5); }
        this.face(P.pos, dt, 2.2);
        const from = this.tipMuzzle(), d = Math.max(4, hd(from, P.pos)), pitch = -1.5 + Math.atan2(from.y - 1.2, d);
        this.bodyTo({ twist: 0.25, lean: 0.05, crouch: 0.25 }, 4);
        this.armTo(X, [0.05, pitch, 0.18, 0.05, 1.5, 0], 6);
        this.armTo(this.armBy.G, [-0.2, -1.1, -0.1, 1.5, 0.3, 0], 5);
        J.xNut.position.z = U.damp(J.xNut.position.z, a.loose > 0 ? 1.05 : 0.35, a.loose > 0 ? 40 : 6, dt);
        if (a.loose > 0) a.loose -= dt;
        if (a.i < n && a.t >= a.nt - AIM && !a.aim) {
          a.aim = true; a.at = P.chestPos().addScaledVector(P.vel, 0.22);
          const dir = V().subVectors(a.at, from).normalize();
          a.ln = this.teleL(from.clone().setY(0.06), from.clone().addScaledVector(dir, 40).setY(0.06), 0.45, AIM, this.var.glow); this.tl(a, a.ln);
          this.charge('X', 1);
        }
        // (the line follows its aim, so that the bolt goes down the line you see)
        if (a.aim && a.ln && a.ln.active) {
          const dir = P.chestPos().addScaledVector(P.vel, 0.22).sub(from).setY(0).normalize();
          a.ln.m.position.set(from.x + dir.x * 20, a.ln.m.position.y, from.z + dir.z * 20); a.ln.m.rotation.y = Math.atan2(dir.x, dir.z);
        }
        if (a.i < n && a.t >= a.nt) {
          a.i++; a.aim = false; a.nt = a.t + AIM + GAP; a.loose = 0.18;
          G.fx.endTeleLine(a.ln);
          const f = this.tipMuzzle(), aim = P.chestPos().addScaledVector(P.vel, 0.22), dir = V().subVectors(aim, f).normalize();
          G.combat.spawnProjectile({ kind: 'spear', pos: f.clone(), vel: dir.multiplyScalar(36), owner: 'enemy', dmg: NUM.dmg.bolt * this.dmgScale, radius: 0.42, life: 3, attacker: this.main });
          G.sfx.whoosh(0.25, 1.9); G.sfx.impact(f, 'wood'); G.fx.sparks(f, dir, 6, 0xffe0b0, 4); this.charge('X', 0); this.kick = -0.06;
        }
        return a.i >= n && a.t > a.nt - AIM + 0.4;
      }
      tipMuzzle() { this.root.updateMatrixWorld(true); return this.J.xMz.getWorldPosition(V()); }
      // 盾の構え → 突進: the shield raised in front (shots on it do little; get round it), then it runs at you behind it (step aside)
      a_bash(a, dt) {
        const P = Pl(), D = this.armBy.D, G1 = 1.35, W = 0.9, GO = 0.75, L = 15;
        if (!a.s) { a.s = true; this.busy(a, ['D']); this.setFlag(2, true); G.sfx.impact(this.pos.clone().setY(4), 'metal'); this.tip('guard', '🛡 盾の正面は硬い — 回り込め'); }
        if (a.t < G1) {
          this.face(P.pos, dt, a.t < G1 - W ? 2.2 : 1.2);
          this.bodyTo({ twist: -0.3, lean: 0.18, crouch: 0.5 }, 4);
          this.armTo(D, [-0.55, -1.4, -0.15, 1.45, 0.1, 0], 5);
          if (a.t >= G1 - W && !a.ln) {
            a.dir = this.fwd(); a.yaw = this.yaw;
            a.ln = this.tl(a, this.teleL(this.pos.clone().setY(0.05), this.pos.clone().addScaledVector(a.dir, L).setY(0.05), 5.2, W));
            G.sfx.attackWind(this.pos, true); this.tip('bash', '⚠ 突進 — 横へ');
          }
          if (a.ln) { this.yaw += wrap(a.yaw - this.yaw) * Math.min(1, dt * 8); this.charge('D', (a.t - (G1 - W)) / W); }
          return false;
        }
        if (!a.go) { a.go = true; a.ran = 0; G.sfx.monster(this.pos.clone().setY(6), 'roar', 0.45, 1.0); this.charge('D', 0); }
        if (a.crash > 0) { a.crash -= dt; this.bodyTo({ lean: -0.3, crouch: 0.6, twist: 0.2 }, 6); this.setFlag(2, false); return a.crash <= 0; }
        const t = a.t - G1;
        if (t < GO) {
          const sp = L / GO * this.rate(), moved = this.moveBy(sp, dt, a.dir);
          a.ran += moved; this.bodyTo({ lean: 0.4, crouch: 0.6, twist: -0.3 }, 8);
          this.each(a, 0, { hitP: false }, () => { if (!a.hitP && this.playerDistH() < 3.0 && P.pos.y < 4) { a.hitP = true; this.hit(NUM.dmg.bash, 'melee', P.pos.clone()); P.vel.addScaledVector(a.dir, 12); P.vel.y = Math.max(P.vel.y, 5); P.addShake(0.5); } });
          // into a pillar or a wall: it reels
          if (moved < sp * dt * 0.35 && t > 0.1) { a.crash = 1.0; this.jit = 2; this.kick = -0.5; P.addShake(0.35); const p = this.pos.clone().addScaledVector(a.dir, 2.4).setY(2); G.sfx.impact(p, 'stone'); G.sfx.rumble && G.sfx.rumble(0.4, 0.7); G.fx.dust(p, a.dir.clone().negate(), 0x6a645e, 18); G.fx.sparks(p, a.dir.clone().negate(), 14, 0xffd8a0, 7); }
          return false;
        }
        this.setFlag(2, false); this.bodyTo({ lean: 0.05, crouch: 0.15, twist: 0 }, 2.5); this.armIdle(D, 2.5);
        return t > GO + 0.6;
      }
      // 掴み投げ: the bare gauntlet on its lower left reaches for you (back off or step aside); caught, you are held up in front of the helms
      // and then thrown. Shoot the gauntlet and it lets go.
      a_grab(a, dt) {
        const P = Pl(), Gm = this.armBy.G, W = 0.85, GO = 0.32, J = this.J;
        if (!a.s) {
          a.s = true; this.busy(a, ['G']); a.d0 = Gm.dmgT || 0;
          a.dir = V(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize(); a.yaw = Math.atan2(a.dir.x, a.dir.z);
          this.tl(a, this.teleL(this.pos.clone().setY(0.05), this.pos.clone().addScaledVector(a.dir, 9).setY(0.05), 1.9, W));
          G.sfx.attackWind(this.pos, false); this.tip('grab', '⚠ 掴み — 下がれ');
        }
        if (a.held) return this.holdGrab(a, dt);
        if (a.t < W) {
          this.yaw += wrap(a.yaw - this.twistFor(Gm) - this.yaw) * Math.min(1, dt * 6);
          this.bodyTo({ twist: 0.5, lean: -0.1, crouch: 0.3 }, 5);
          this.armTo(Gm, [0.5, 0.5, 0.55, 1.3, 0.2, 0], 5); Gm.grip = 0;
          this.charge('G', a.t / W);
          return false;
        }
        const k = Math.min(1, (a.t - W) / GO), e = 1 - Math.pow(1 - k, 2);
        if (!a.go) { a.go = true; G.sfx.whoosh(0.4, 1.4); this.charge('G', 0); a.hp0 = null; }
        this.bt.twist = this.bp.twist = lerp(0.5, -0.25, e); this.bt.lean = this.bp.lean = lerp(-0.1, 0.55, e); this.bt.crouch = this.bp.crouch = lerp(0.3, 1.1, e);
        Gm.tgt = [lerp(0.5, -0.1, e), lerp(0.5, -0.85, e), lerp(0.55, 0.1, e), lerp(1.3, 0.1, e), 0.3, 0]; this.snapArm(Gm);
        if (k < 1) this.moveBy(3.5 * this.rate() * (1 - k), dt, a.dir);
        this.root.updateMatrixWorld(true);
        const hp = J.hand.getWorldPosition(vc);
        if (!a.hitP && k > 0.15 && a.t < W + GO + 0.1 && !P.dead && (a.hp0 ? this.segD(a.hp0, hp) : 9) < 1.4) {   // (only as it reaches out: not on the way back)
          a.hitP = true; a.held = true; a.ht = 0; a.tick = 0.5; this.hit(NUM.dmg.grab, 'melee', P.pos.clone()); Gm.grip = 1;
          G.sfx.impact(hp, 'metal'); G.sfx.chain && G.sfx.chain(0.4, 0.6); this.tip('grab2', '✋ 掴まれた — 手を撃て');
          return false;
        }
        a.hp0 = (a.hp0 || V()).copy(hp);
        if (a.t > W + GO + 0.55) { this.bodyTo({ twist: 0, lean: 0.05, crouch: 0.15 }, 2.5); this.armIdle(Gm, 2.5); }
        return a.t > W + GO + 1.0;
      }
      twistFor() { return 0; }
      holdGrab(a, dt) {
        const P = Pl(), Gm = this.armBy.G, J = this.J;
        a.ht += dt;
        const lift = sstep(0, 0.6, a.ht), thr = a.ht > 2.0;
        this.bodyTo({ twist: thr ? 0.9 : 0.1, lean: thr ? 0.2 : -0.15, crouch: 0.2 }, thr ? 10 : 4);
        this.armTo(Gm, thr ? [1.2, -1.6, 0.6, 0.2, 0.3, 0] : [-0.25, lerp(-0.85, -1.85, lift), 0.1, lerp(0.1, 1.35, lift), 0.4, 0], thr ? 12 : 4);
        Gm.grip = 1;
        this.root.updateMatrixWorld(true);
        const hp = J.hand.getWorldPosition(vc);
        if (!P.dead) { P.carry(V(hp.x, Math.max(0.05, hp.y - 1.0), hp.z).sub(P.pos)); P.vel.set(0, 0, 0); P.grounded = false; P.dragT = Math.max(P.dragT || 0, 0.15); }
        a.tick -= dt; if (a.tick <= 0) { a.tick = 0.5; this.hit(NUM.dmg.grabTick, 'melee', P.pos.clone()); this.jit = 0.4; }
        // shot enough: it lets go
        if ((Gm.dmgT || 0) - a.d0 >= Gm.part.maxHp * NUM.grabFree || !Gm.alive) { this.letGo(a, false); Gm.grip = 0; this.kick = -0.3; G.sfx.monster(this.pos.clone().setY(6), 'groan', 0.6, 0.9); a.t = 99; return true; }
        if (a.ht >= 2.25 || P.dead) {
          const o = V(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize(), side = V(o.z, 0, -o.x);
          this.letGo(a, true, o.multiplyScalar(11).addScaledVector(side, 4)); Gm.grip = 0; a.t = 99;
          G.sfx.whoosh(0.4, 1.2);
          return true;
        }
        return false;
      }
      letGo(a, thrown, v) {
        const P = Pl(); a.held = false; P.dragT = 0;
        if (thrown && !P.dead) { P.vel.copy(v || V(0, 0, 0)); P.vel.y = 7; this.hit(NUM.dmg.toss, 'melee', P.pos.clone()); P.addShake(0.4); }
        else P.vel.set(0, 2, 0);
      }
      // 踏みつけ: one foot raised high and brought down (leave the circle); from phase 2 a ring of force runs out from it (jump it)
      a_stomp(a, dt) {
        const P = Pl(), W = 0.9, GO = 0.16, J = this.J;
        if (a.leg == null) {
          this.root.updateMatrixWorld(true);
          const l0 = J.legs[0].ank.getWorldPosition(V()), l1 = J.legs[1].ank.getWorldPosition(V());
          a.leg = hd(l0, P.pos) < hd(l1, P.pos) ? 0 : 1;
          const side = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(J.legs[a.leg].s * HIP_X);
          a.T = this.pos.clone().add(side).addScaledVector(this.fwd(), 1.4).setY(0);
          this.tl(a, this.tele(a.T, 5.2, W + GO));
          G.sfx.attackWind(this.pos, true);
        }
        if (a.t < W) {
          const k = sstep(0, 1, a.t / W);
          this.liftLeg = a.leg; this.liftK = 1.7 * k; this.stance = a.leg ? [0, 1.4 * k] : [1.4 * k, 0];
          this.bodyTo({ lean: -0.12 * k, roll: (a.leg ? -1 : 1) * 0.18 * k, crouch: 0.1, twist: 0 }, 5);
          for (const r of this.arms) if (!r.busy) this.armTo(r, [IDLE[r.key][0] + 0.35, IDLE[r.key][1] - 0.2, IDLE[r.key][2] + 0.35, IDLE[r.key][3], IDLE[r.key][4], 0], 3);
          return false;
        }
        const k = Math.min(1, (a.t - W) / GO);
        this.liftK = 1.7 * (1 - k); this.bt.lean = this.bp.lean = lerp(-0.12, 0.25, k); this.bt.crouch = this.bp.crouch = lerp(0.1, 0.55, k);
        if (k >= 1 && !a.hitDone) {
          a.hitDone = true; this.liftLeg = -1; this.liftK = 0;
          const T = a.T; P.addShake(Math.max(0.12, 0.8 - hd(P.pos, T) * 0.05));
          G.sfx.impact(T, 'stone'); G.sfx.impact(T, 'metal'); G.sfx.rumble && G.sfx.rumble(0.5, 0.8);
          G.fx.dust(T.clone().setY(0.1), V(0, 1, 0), 0x6a645e, 28); G.vfx.nova(T.clone().setY(0.05), 5.2, 0.4, { style: 'shock', dome: false, ground: this.var.glow });
          this.area(() => { if (hd(P.pos, T) < 5.2 && !this.feetUp()) { this.hit(NUM.dmg.stomp, 'aoe', T.clone()); P.vel.y = Math.max(P.vel.y, 5); } }, null, 0, null, 0.6);
          if (this.phase >= 2) this.ringStart(a, 1, T);
          this.jit = 1.5;
        }
        if (a.ring != null) { const rr = 0.5 + (a.t - W - GO) / 0.9 * 10; this.ringStep(a, rr, NUM.dmg.ring); if (rr > 10.5) this.ringEnd(a); }
        if (a.t > W + GO + 0.35) { this.stance = null; this.bodyTo({ lean: 0.05, roll: 0, crouch: 0.1 }, 3); }
        return a.t > W + GO + 0.9 && a.ring == null;
      }
      // 組み直し: it bursts apart into the gallery's suits along the walls, then flies together again on top of you (leave the circle)
      a_scatter(a, dt) {
        const P = Pl(), J = this.J;
        if (!a.s) {
          a.s = true; this.busy(a, this.arms.map((r) => r.key)); this.jit = 1.5;
          G.sfx.monster(this.pos.clone().setY(6), 'roar', 0.42, 1.2); G.sfx.chain && G.sfx.chain(0.8, 0.7);
          this.tip('scatter', '⚠ 鎧が散る — 落ちる場所から離れろ');
        }
        if (a.t < 0.55) { this.bodyTo({ crouch: 0.8, lean: 0.2 }, 6); for (const r of this.arms) this.armTo(r, [IDLE[r.key][0] + 0.6, -0.6, 1.0, 0.4, 0.2, 0], 6); return false; }
        if (!a.scat) {
          a.scat = true; this.setFlag(1, true);
          this.root.updateMatrixWorld(true);
          const c = this.pos.clone(); G.fx.sparks(c.clone().setY(5), V(0, 1, 0), 30, 0xffe0b0, 12); G.fx.explosion(c.clone().setY(4.5), 2.4, this.var.glow, { decal: false, noSmoke: true }); G.sfx.shieldBreak(c.clone().setY(5)); P.addShake(0.4);
          const spots = this.scatterSpots();
          a.nodes = [J.yaw, J.up].concat(this.arms.filter((r) => r.alive).map((r) => r.sh));
          a.nodes.forEach((n, i) => {
            const sp = spots[i % spots.length], arm = i >= 2, m = new THREE.Matrix4().compose(sp.p, new THREE.Quaternion().setFromEuler(new THREE.Euler(arm ? PI : 0, sp.ry, 0)), V(sp.s, sp.s, sp.s));
            this.fly(n, 0.75, { to: m, arc: 4, spin: 1, delay: i * 0.04 });
          });
          // where it comes together: on you
          a.T = P.pos.clone().addScaledVector(P.vel, 0.3).setY(0);
        }
        const tT = 1.35, tL = 2.55;
        if (a.t >= tT && !a.tel) { a.tel = true; a.T = P.pos.clone().setY(0); this.tl(a, this.tele(a.T, 4.6, tL - tT)); G.sfx.attackWind(a.T, true); }
        if (a.t >= tL - 0.4 && !a.back) {
          a.back = true;
          this.pos.set(a.T.x, 0, a.T.z); this.root.position.copy(this.pos); this.yaw = Math.atan2(P.pos.x - a.T.x, P.pos.z - a.T.z) || this.yaw;
          this.bp.crouch = this.bt.crouch = 0.6; for (const r of this.arms) { this.armIdle(r); this.snapArm(r); }
          this.writePose(0, true);
          a.nodes.forEach((n, i) => this.fly(n, 0.4 - i * 0.015, { arc: 1, spin: 0.5 }));
        }
        if (a.t >= tL && !a.landed) {
          a.landed = true; this.setFlag(1, false); a.scat = false;
          const T = a.T; P.addShake(0.8); G.sfx.impact(T, 'metal'); G.sfx.explosion && G.sfx.explosion(T, 1.6); G.sfx.rumble && G.sfx.rumble(0.6, 0.9);
          G.fx.dust(T.clone().setY(0.1), V(0, 1, 0), 0x6a645e, 34); G.fx.sparks(T.clone().setY(1), V(0, 1, 0), 30, 0xffd8a0, 10);
          G.vfx.nova(T.clone().setY(0.05), 4.6, 0.4, { style: 'shock', dome: false, ground: this.var.glow });
          this.area(() => { if (hd(P.pos, T) < 4.6 && P.pos.y < 2.6) { this.hit(NUM.dmg.land, 'aoe', T.clone()); const o = V(P.pos.x - T.x, 0, P.pos.z - T.z).normalize(); P.vel.addScaledVector(o, 9); P.vel.y = 6; } });
          this.jit = 2;
        }
        if (a.landed) this.bodyTo({ crouch: 0.15, lean: 0.05 }, 2.5);
        return a.t > tL + 0.8;
      }
      // the suits' places along the walls (where the gallery has none: floating in a ring about it)
      scatterSpots() {
        const H = this.world.fbHalls, out = [];
        if (H && H.stands && H.stands.length >= 8 && (this.mbN || 1) < 2) for (const st of H.stands) out.push({ p: V(st.x, st.y + 0.05, st.z), ry: st.ry, s: FIG_S * 1.6 });
        else { const c = this.world.arenaCenter || this.pos; for (let i = 0; i < 8; i++) { const an = i / 8 * PI * 2; out.push({ p: V(c.x + Math.sin(an) * 11, 6 + (i % 2) * 1.5, c.z + Math.cos(an) * 11), ry: an + PI, s: 0.5 }); } }
        return out;
      }
      // (a move cut short while it is in pieces: everything back where it belongs at once)
      reassembleNow() {
        for (const n of [this.J.yaw, this.J.up].concat(this.arms.filter((r) => r.alive).map((r) => r.sh))) this.freePiece(n);
        this.setFlag(1, false);
        this.writePose(0, true);
      }
      // 六腕の連撃: the sword, the spear and the hammer one after another, each sooner than alone
      a_combo(a, dt) {
        if (!a.list) { a.list = ['sweep', 'thrust', 'slam'].filter((k) => this.has(ATK.find((q) => q.k === k))); a.j = 0; a.sub = null; this.tip('combo', '⚠ 連撃'); }
        // (one whose arm has gone since: passed over)
        if (!a.sub) while (a.j < a.list.length && !this.has(ATK.find((q) => q.k === a.list[a.j]))) a.j++;
        if (!a.sub) { if (a.j >= a.list.length) return true; const k = a.list[a.j]; a.sub = { k, t: 0, quick: true, tl: [] }; }
        a.sub.t += dt * this.rate();
        let done = true; try { done = this['a_' + a.sub.k](a.sub, dt); } catch (e) { console.error(e); done = true; }
        if (done) { this.clean(a.sub); a.sub = null; a.j++; for (const r of this.arms) r.busy = r.busy === a ? null : r.busy; }
        return false;
      }
      // the last phase begins: the upper trunk tears itself off the waist and floats free (the fire in the open waist is a weak point)
      a_split(a, dt) {
        const J = this.J, P = Pl();
        if (!a.s) { a.s = true; this.setFlag(1, true); G.sfx.chain && G.sfx.chain(1.2, 0.8); G.sfx.stoneGrind && G.sfx.stoneGrind(this.pos, 1.0); }
        if (a.t < 1.1) { this.jit = 1.6; this.bodyTo({ crouch: 0.4, lean: -0.1 }, 3); for (const r of this.arms) this.armTo(r, [IDLE[r.key][0] + 0.5, -0.8, 0.9, 0.6, 0.3, 0], 3); return false; }
        if (!this.split) {
          this.root.updateMatrixWorld(true);
          const p = J.up.getWorldPosition(V()), h = this.hi;
          h.pos.set(p.x, 0, p.z); h.y = p.y; h.vy = 0; h.yaw = this.yaw; h.lean = 0; h.spin = 0; h.ty = 4.2;
          this.split = true; this.setFlag(0, true); this.setFlag(1, false);
          const w = J.waist.getWorldPosition(V());
          G.fx.explosion(w, 2.2, this.var.glow, { decal: false, noSmoke: true }); G.fx.sparks(w, V(0, 1, 0), 30, 0xffe0b0, 12);
          G.sfx.shieldBreak(w); G.sfx.monster(w, 'roar', 0.3, 1.5); P.addShake(0.6);
          G.ui.toastSmall('🔥 上の胴が外れた — 腰の火が弱点');
          this.cd2 = 1.8;
        }
        return a.t > 1.8;
      }
      // ---------------------------------------------------------------- (split) the upper trunk on its own
      tickUpper(dt, r) {
        const h = this.hi, P = Pl();
        this.cd2 -= dt * r;
        if (this.act2) {
          const a = this.act2; a.t += dt * r;
          let done = true; try { done = this['u_' + a.k](a, dt); } catch (e) { console.error(e); done = true; }
          if (done && this.act2 === a) this.endUpper();
        } else {
          // hold the far side of you from the lower body: the two close on you from both sides
          const lo = this.pos, away = V(P.pos.x - lo.x, 0, P.pos.z - lo.z); if (away.lengthSq() < 1e-3) away.set(1, 0, 0); away.normalize();
          const want = P.pos.clone().addScaledVector(away, 6.5);
          this.hoverTo(want, 4.2, dt, 3.2);
          h.yaw += wrap(Math.atan2(P.pos.x - h.pos.x, P.pos.z - h.pos.z) - h.yaw) * Math.min(1, dt * 2.5);
          for (const k of ['S', 'H', 'P', 'D']) { const a = this.armBy[k]; if (!a.busy) this.armIdle(a); }
          if (this.cd2 <= 0 && !(this.graceT > 0)) this.chooseUpper();
        }
        h.lean = U.damp(h.lean, h.tLean || 0, 4, dt);
      }
      hoverTo(p, y, dt, sp) {
        const h = this.hi, d = hd(h.pos, p), w = this.world;
        if (d > 0.1) { const m = Math.min(d, sp * dt); h.pos.x += (p.x - h.pos.x) / d * m; h.pos.z += (p.z - h.pos.z) / d * m; }
        h.pos.x = clamp(h.pos.x, 3, (w.W || 76) - 3); h.pos.z = clamp(h.pos.z, 3, (w.arenaD || w.D || 76) - 3);
        h.y = U.damp(h.y, y + Math.sin(this.t * 1.6) * 0.25, 3, dt);
      }
      chooseUpper() {
        const lo = this.act && this.act.k, L = ATK.filter((a) => a.up && this.has(a) && (!a.both || !this.act) && !this.clash(lo, a.k));
        if (!L.length) { this.cd2 = 0.35; return; }
        const pick = this.pickW(L, this.last2); this.last2 = pick.k;
        this.act2 = { k: pick.k, t: 0, uses: pick.uses };
        if (pick.both) this.act = { k: 'brace', t: 0 };
      }
      endUpper(cd) {
        const a = this.act2; if (a) this.clean(a);
        this.act2 = null; this.cd2 = cd ?? 1.5; this.hi.tLean = 0; this.hi.spinV = 0;
        if (this.act && this.act.k === 'brace') this.act.over = true;
      }
      // the lower body holds while the upper rams (the pincer)
      a_brace(a, dt) { this.face(Pl().pos, dt, 1.5); this.bodyTo({ crouch: 0.45, lean: 0.25, twist: 0 }, 3); if (a.go) this.moveBy(3.2, dt); return !!a.over || a.t > 6; }
      // 回転斬り: down near the floor, the sword and the hammer held straight out, it spins (crouch under it)
      u_spin(a, dt) {
        const h = this.hi, P = Pl(), W = 1.1, SP = 1.8, R = 7.2, S = this.armBy.S, Hm = this.armBy.H;
        if (!a.s) { a.s = true; this.busy(a, ['S', 'H', 'P', 'D']); this.tip('spin', '⚠ 回転斬り — しゃがめ'); G.sfx.attackWind(h.pos, true); a.c = P.pos.clone(); }
        if (a.t < W) {
          this.hoverTo(a.c, 0.6, dt, 7);
          if (!a.tel && a.t > 0.25) { a.tel = true; this.tl(a, this.tele(h.pos.clone().setY(0), R, W - 0.25)); }
          for (const k of ['S', 'H']) this.armTo(this.armBy[k], [0.1, -1.0, 1.45, 0.1, 0, 0], 5);
          for (const k of ['P', 'D']) this.armTo(this.armBy[k], [0.2, -0.2, 0.2, 2.2, 0.2, 0], 5);
          this.charge('S', a.t / W); this.charge('H', a.t / W);
          return false;
        }
        const t = a.t - W;
        h.spin += dt * this.rate() * 10 * sstep(0, 0.25, t) * (1 - sstep(SP - 0.3, SP, t));
        this.hoverTo(h.pos, 0.6, dt, 0);
        if (Math.random() < dt * 30) { const an = Math.random() * PI * 2; G.fx.sparks(V(h.pos.x + Math.sin(an) * 6, 0.2, h.pos.z + Math.cos(an) * 6), V(0, 1, 0), 2, 0xffd0a0, 3); }
        this.each(a, 0, { nh: 0 }, () => { a.nh = (a.nh || 0) - dt;
        if (t < SP && a.nh <= 0 && hd(P.pos, h.pos) < R && !P.crouching && P.pos.y < 2.6) { a.nh = 0.5; this.hit(NUM.dmg.spin, 'melee', P.pos.clone()); const o = V(P.pos.x - h.pos.x, 0, P.pos.z - h.pos.z).normalize(); P.vel.addScaledVector(o, 9); P.vel.y = 3.5; } });
        if (!a.snd || t - a.snd > 0.4) { a.snd = t || 0.001; G.sfx.whoosh(0.35, 1.3); }
        if (t > SP) { this.charge('S', 0); this.charge('H', 0); h.spin = wrap(h.spin); }
        return t > SP + 0.5;
      }
      // 降下: it climbs high over you and comes down hammer first (leave the circle; a ring of force runs out, jump it)
      u_dive(a, dt) {
        const h = this.hi, P = Pl(), W = 1.3, GO = 0.28, Hm = this.armBy.H;
        if (!a.s) { a.s = true; this.busy(a, ['H']); G.sfx.attackWind(h.pos, true); }
        if (a.t < W) {
          a.T = P.pos.clone().setY(0);
          if (a.t > W - 0.75 && !a.tel) { a.tel = true; a.T0 = a.T.clone(); this.tl(a, this.tele(a.T0, 3.6, 0.75 + GO)); }
          this.hoverTo(a.tel ? a.T0 : a.T, 7.5, dt, a.tel ? 14 : 9); h.tLean = -0.3;
          this.armTo(Hm, [0.15, -2.95, 0.3, 1.25, 0.7, 0], 5); this.charge('H', a.t / W);
          return false;
        }
        const k = Math.min(1, (a.t - W) / GO), T = a.T0;
        h.y = lerp(7.5, 1.2, k * k); h.tLean = 0.6; this.hoverTo(T, h.y, dt, 0);
        Hm.tgt = [lerp(0.15, -0.3, k), lerp(-2.95, -0.62, k), 0.1, lerp(1.25, 0.1, k), 0.55, 0]; this.snapArm(Hm);
        if (k >= 1 && !a.hitDone) {
          a.hitDone = true; this.charge('H', 0); P.addShake(0.8); G.sfx.impact(T, 'metal'); G.sfx.explosion && G.sfx.explosion(T, 1.5); G.sfx.rumble && G.sfx.rumble(0.5, 0.8);
          G.fx.dust(T.clone().setY(0.1), V(0, 1, 0), 0x6a645e, 28); G.vfx.nova(T.clone().setY(0.05), 3.6, 0.35, { style: 'shock', dome: false, ground: this.var.glow });
          this.area(() => { if (hd(P.pos, T) < 3.6 && P.pos.y < 2.6) { this.hit(NUM.dmg.slam, 'aoe', T.clone()); P.vel.y = Math.max(P.vel.y, 5); } });
          this.ringStart(a, 0, T);
        }
        if (a.ring != null) { const rr = 0.5 + (a.t - W - GO) / 1.0 * 11; this.ringStep(a, rr, NUM.dmg.ring); if (rr > 11.5) this.ringEnd(a); }
        if (a.t > W + GO + 0.4) { h.tLean = 0; this.hoverTo(h.pos, 4.2, dt, 0); this.armIdle(Hm, 2); }
        return a.t > W + GO + 1.2 && a.ring == null;
      }
      // 挟み撃ち: the upper on the far side of you rams straight through to the lower body, which steps in from its side (step aside)
      u_pincer(a, dt) {
        const h = this.hi, P = Pl(), W = 1.3, GO = 0.6;
        if (!a.s) { a.s = true; this.busy(a, ['D']); this.tip('pincer', '⚠ 挟み撃ち — 横へ'); G.sfx.attackWind(P.pos, true); }
        if (a.t < W) {
          const lo = this.pos, away = V(P.pos.x - lo.x, 0, P.pos.z - lo.z).normalize();
          if (!a.ln) this.hoverTo(P.pos.clone().addScaledVector(away, 7), 1.6, dt, 9);
          h.yaw += wrap(Math.atan2(lo.x - h.pos.x, lo.z - h.pos.z) - h.yaw) * Math.min(1, dt * 5);
          this.armTo(this.armBy.D, [-0.55, -1.4, -0.15, 1.45, 0.1, 0], 5);
          if (a.t > W - 0.85 && !a.ln) {
            a.A = h.pos.clone(); a.B = this.pos.clone(); a.dir = V(a.B.x - a.A.x, 0, a.B.z - a.A.z); a.len = a.dir.length(); a.dir.normalize();
            a.ln = this.tl(a, this.teleL(a.A.clone().setY(0.05), a.B.clone().setY(0.05), 3.4, 0.85));
            if (this.act && this.act.k === 'brace') this.act.go = false;
          }
          return false;
        }
        const k = Math.min(1, (a.t - W) / GO), e = k * k * (3 - 2 * k), along = (a.len - 3.5) * e;
        h.pos.copy(a.A).addScaledVector(a.dir, along); h.y = U.damp(h.y, 1.4, 8, dt); h.tLean = 0.45;
        if (this.act && this.act.k === 'brace') { this.act.go = k < 0.7; }
        if (!a.go) { a.go = true; G.sfx.whoosh(0.6, 1.2); G.sfx.monster(h.pos.clone().setY(3), 'roar', 0.5, 1); }
        this.each(a, 0, { hitP: false }, () => { const dx = P.pos.x - a.A.x, dz = P.pos.z - a.A.z, al = dx * a.dir.x + dz * a.dir.z, lat = Math.abs(dx * a.dir.z - dz * a.dir.x);
        if (!a.hitP && lat < 1.8 && al < along + 1.5 && al > along - 2.5 && P.pos.y < 4) { a.hitP = true; this.hit(NUM.dmg.pincer, 'melee', P.pos.clone()); P.vel.addScaledVector(V(a.dir.z, 0, -a.dir.x), Math.sign(a.dir.z * dx - a.dir.x * dz) * 10 || 10); P.vel.y = 5; } });
        if (k >= 1 && !a.clash) { a.clash = true; const m = h.pos.clone().setY(2.5); G.sfx.impact(m, 'metal'); G.fx.sparks(m, V(0, 1, 0), 30, 0xffe0b0, 10); P.addShake(0.4); this.jit = 2; }
        if (a.t > W + GO + 0.3) { h.tLean = 0; this.hoverTo(h.pos, 4.2, dt, 0); }
        return a.t > W + GO + 0.9;
      }

      // ---------------------------------------------------------------- the fall: the light goes out, the pieces come off one by one
      kill() {
        if (this.dead) return;
        if (this.act) this.clean(this.act); if (this.act2) this.clean(this.act2);
        this.act = null; this.act2 = null;
        super.kill();
        this.deathT = 0; this.dq = null;
      }
      updateDeath(dt) {
        this.deathT += dt; this.t += dt;
        const t = this.deathT, J = this.J, P = Pl();
        J.clk.position.x += dt;
        if (!this.dq) {
          this.setFlag(1, false); this.setFlag(2, false);
          for (const m of J.rings) m.visible = false;
          if (P && P.dragT > 0) P.dragT = 0;
          G.sfx.monster(this.pos.clone().setY(6), 'roar', 0.28, 1.4); G.sfx.monster(this.pos.clone().setY(5), 'die', 0.35, 1.2); P.addShake(0.6);
          const q = [];
          let at = 0.5;
          for (const a of this.arms) if (a.alive) { q.push([at, () => { a.glow.visible = false; this.drop(a.sh, { v: V(U.rand(-3, 3), 1, U.rand(-3, 3)), r: 0.6 }); this.clank(a.sh.getWorldPosition(V()), 0.8); }]); at += 0.22; }
          J.helms.forEach((hm, i) => q.push([1.9 + i * 0.2, () => { hm.eye.visible = false; hm.inner.visible = false; this.drop(hm.j, { v: V(U.rand(-2.5, 2.5), 2, U.rand(-2.5, 2.5)), r: 0.45 * hm.s, roll: true }); }]));
          J.pau.forEach((p, i) => q.push([2.4 + i * 0.2, () => this.drop(p, { v: V((i ? 1 : -1) * 2, 1, U.rand(-1, 1)), r: 0.6 })]));
          q.push([2.8, () => { this.drop(J.up, { v: V(U.rand(-1, 1), 0, U.rand(-1, 1)), r: 1.2, w: V(U.rand(-1.5, 1.5), 0, U.rand(-1.5, 1.5)) }); G.sfx.impact(this.pos.clone().setY(3), 'metal'); }]);
          q.push([3.3, () => { this.drop(J.lowT, { v: V(0, 0, 0), r: 1.0, w: V(U.rand(-1, 1), 0, U.rand(-1, 1)) }); for (const l of J.legs) this.drop(l.hip, { v: V(l.s * 1.5, 0, U.rand(-1, 1)), r: 0.6 }); G.sfx.rumble && G.sfx.rumble(0.8, 0.6); P.addShake(0.4); }]);
          this.dq = q;
        }
        for (const e of this.dq) if (!e.done && t >= e[0]) { e.done = true; try { e[1](); } catch (err) { console.error(err); } }
        if (t < 3.3) { this.bodyTo({ crouch: Math.min(1.6, t * 0.5), lean: Math.sin(t * 7) * 0.04 + 0.2, roll: Math.sin(t * 5) * 0.05 }, 2); this.jit = 0.6; }
        this.writePose(dt);
        this.tickPieces(dt);
        this.vis(dt);
        if (t > 3.4 && Math.random() < dt * 3) G.fx.smoke && G.fx.smoke(this.pos.clone().add(V(U.rand(-2, 2), 0.5, U.rand(-2, 2))), 3, 1.4, 0x3a3836);
        if (t > 5.4) { G.sfx.bell(); this.dispose(); BS.active = null; BS.defeated(this); return true; }
        return false;
      }
      extraDispose() {
        const P = Pl(); if (P && P.dragT > 0 && ((this.act && this.act.held) || this.dead)) P.dragT = 0;
        if (this.light) { this.light.intensity = 0; const L = this.world && this.world.lightSources, i = L ? L.indexOf(this.light) : -1; if (i >= 0) L.splice(i, 1); this.light = null; }
      }
      // ---------------------------------------------------------------- colours of one of a group (0 the first)
      setVariant(k) {
        const v = VAR[k % VAR.length] || VAR[0]; this.var = v; this.vk = k;
        this.mA.color.setHex(v.steel); this.mS.color.setHex(v.steel);
        this.mB.color.copy(new THREE.Color(v.steel)).lerp(new THREE.Color(0xe0e0dc), 0.5);
        this.mG.color.setHex(v.glow); this.mK.color.setHex(v.glow); this.mF.color.setHex(v.glow); if (this.light) this.light.color = v.glow;
        for (const a of this.arms) a.gm.color.setHex(v.glow);
        this.mC.color.setHex(v.cloth); this.mW.color.setHex(v.wood);
      }
      // the codex's pose: put together, standing
      showPose() { for (const n of this.introNodes || []) n.visible = true; this.state = 'fight'; this.pieces.length = 0; this.poseNow(); }
    }
    // ---- the attacks it picks among (bosstest.js forces each in turn; multiboss.js: the plain ones may run beside another's big move).
    // uses: the arms it needs (one shot off: not picked); low: the lower body's own, used after the split too; up: the free upper trunk's
    const ATK = [
      { k: 'sweep', ph: 1, w: 2.6, max: 9.5, plain: true, uses: ['S'] },
      { k: 'slam', ph: 1, w: 2.4, min: 3, max: 11.5, plain: true, uses: ['H'] },
      { k: 'thrust', ph: 1, w: 2.2, min: 3.5, max: 10, plain: true, uses: ['P'] },
      { k: 'volley', ph: 1, w: 1.5, min: 8, plain: true, uses: ['X'], low: true },
      { k: 'bash', ph: 1, w: 1.4, min: 6, max: 18, uses: ['D'] },
      { k: 'grab', ph: 1, w: 1.5, min: 2.5, max: 8.5, uses: ['G'], low: true },
      { k: 'stomp', ph: 1, w: 2.2, max: 6.5, plain: true, low: true },
      { k: 'scatter', ph: 2, w: 1.1, min: 5 },
      { k: 'combo', ph: 2, w: 1.3, max: 10 },
      { k: 'spin', ph: 3, w: 1.6, up: true, uses: ['S', 'H'] },
      { k: 'dive', ph: 3, w: 1.6, up: true, uses: ['H'] },
      { k: 'pincer', ph: 3, w: 1.2, up: true, both: true },
    ];
    // (forced from a test while it is whole, the upper trunk's moves run as the whole body's nearest one)
    Armour.prototype.a_spin = function (a, dt) { return this.split ? true : this.a_sweep(a, dt); };
    Armour.prototype.a_dive = function (a, dt) { return this.split ? true : this.a_slam(a, dt); };
    Armour.prototype.a_pincer = function (a, dt) { return this.split ? true : this.a_bash(a, dt); };
    BS.CLS[ID] = Armour;
    BS.SixArmed = Armour;
    // ---- a group: its big moves one at a time like the others (multiboss.js)
    if (BS.isBig) { const ib = BS.isBig; BS.isBig = function (b, a) { if (b instanceof Armour) return !!a && !(ATK.find((q) => q.k === a.k) || {}).plain; return ib.apply(this, arguments); }; }
    // ---- the codex's model: put together, standing
    if (BS.buildModelOnly) {
      const bm = BS.buildModelOnly;
      BS.buildModelOnly = function (id) {
        const m = bm.apply(this, arguments);
        if (m && m.boss instanceof Armour) { try { m.boss.showPose(); } catch (e) { console.error(e); } }
        return m;
      };
    }
    // ---- the shaders of its plate, glow and cloth made with the hall's own (warmup.js lateKit)
    if (G.Warm && G.Warm.lateKit) {
      const lk = G.Warm.lateKit;
      G.Warm.lateKit = function () {
        const kit = lk.apply(this, arguments);
        try { const w = G.world; if (kit && w && (w.fbHalls || w.abyssIds && w.abyssIds.includes(ID)) && BS.buildModelOnly) { const m = BS.buildModelOnly(ID, 5); if (m) { m.root.traverse((o) => { o.visible = true; o.frustumCulled = false; }); kit.add(m.root); } } } catch (e) { /* made at the fight's start */ }
        return kit;
      };
    }
    // ---- the entry, its depth and its element
    const def = { id: ID, name: '六つ腕の空鎧', title: 'THE HOLLOW ARMOUR', icon: '🛡', field: true,
      desc: '大回廊に並ぶ飾りの甲冑が寄り集まった巨体。中は空で、継ぎ目から青白い光が漏れる。',
      mech: ['兜の中の光が弱点', '腕を落とすとその技は出ない', '構えた盾の正面は硬い', '薙ぎ払いは跳ぶ・回転斬りはしゃがむ', 'HP32%で上の胴が外れる'] };
    if (!G.BOSS_BY_ID[ID]) G.BOSSES.push(def);
    G.BOSS_BY_ID[ID] = G.BOSSES.find((b) => b.id === ID);
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['ice', 'volt'];
    BS.fbHalls = { NUM, VAR, ARMS };
  }
  // its field's own guardian: met in every guardian's hall of the great gallery (runplan.js R.FIELD_BOSS; its depth's strength from there)
  { const R0 = (G.Run = G.Run || {}); (R0.FIELD_BOSS = R0.FIELD_BOSS || {}).halls = ID; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);
})();
