'use strict';
// The fields' own foes as the ten variants the common ones have (古き, 炎獄の, ... 深淵の: data_enemies.js VARIANTS, by the same sum,
// G.FOE_VARY). Read after every file that gives those foes their bodies (fieldbody_g.js) and before their moves (foemoves.js).
// Each keeps the foe it comes from in .base: whatever is looked up by a foe's own id - its moves, its names of them, its skills, its
// body - goes by (d.base || d.id).
(function () {
  const E = G.enemies, FV = G.FOE_VARY;

  // ---------------------------------------------------------------- the pairs that are not made
  // what a foe's body is, where that rules a variant out
  const BODY = {
    ff_sentinel: ['stone'], ff_cloudguard: ['stone'], ff_rockwarden: ['stone'], ff_slag: ['stone'], ff_icewarden: ['stone', 'crystal'],
    ff_rover: ['machine'], ff_orebeetle: ['shell', 'crystal'], ff_leech: ['shell'], ff_archer: ['bone'], ff_bonecrawler: ['bone'],
    ff_voidray: ['shadow'], ff_sinker: ['shadow', 'stone'], ff_wiring: ['machine'],
  };
  // element: it has one already (no second one, no poison over it). rises: it gets up again already. The rest by its body
  const NOT = {
    element: ['fire', 'frost', 'venom', 'storm', 'tide'], rises: ['bone'],
    stone: ['bone'], shell: ['bone'], bone: ['bone'], machine: ['elder', 'shadow', 'bone'], shadow: ['shadow'], crystal: ['crystal'],
  };
  const marks = (d) => [d.el || d.elem ? 'element' : null, d.revive ? 'rises' : null].concat(BODY[d.id] || []).filter(Boolean);
  const fits = (d, key) => !marks(d).some((m) => NOT[m].includes(key));

  // ---------------------------------------------------------------- the foes
  const tier = (r) => (G.RARITY && G.RARITY[r] ? G.RARITY[r].tier : 0);
  const all = [], left = [];
  for (const d of G.ENEMIES) {
    all.push(d); if (!d.fieldFoe) continue;
    for (const v of G.ENEMY_VARIANTS) {
      if (v.key === 'normal') continue;
      if (!fits(d, v.key)) { left.push([d.id, v.key]); continue; }
      const s = FV.vary(d, v), unlockK = FV.unlockK[v.key], [text, home] = d.desc.split('\n');
      all.push(Object.assign({}, d, s, {
        id: d.id + '_' + v.key, base: d.id, variant: v.key, unlockK, minArea: unlockK * 5 + 1,
        rarity: tier(d.rarity) > tier(s.rarity) ? d.rarity : s.rarity,
        desc: text + FV.varyDesc(v) + FV.elDesc(v.el) + (home ? '\n' + home : ''),
      }));
    }
  }
  G.ENEMIES.length = 0; for (const d of all) G.ENEMIES.push(d);
  G.ENEMY_BY_ID = Object.fromEntries(G.ENEMIES.map((e) => [e.id, e]));
  G.FieldVars = { BODY, NOT, fits, left };

  // ---------------------------------------------------------------- what they look like
  // The body is the plain one's own, built as it always is. Two things are done to it: its colours are drawn towards the variant's
  // (recolour) and what marks the variant is grown out of its surface (grow). Both are worked out once for a foe and a variant and
  // shared by every one of it after; nothing is thrown by dice, so every screen shows the same body.
  const X = E._, V3 = THREE.Vector3, { min, max, pow, sqrt } = Math, c01 = (x) => max(0, min(1, x));
  const v3 = (x, y, z) => new V3(x, y, z);
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const VARY = Object.fromEntries(G.ENEMY_VARIANTS.map((v) => [v.key, v]));

  // ---- the colours. How far each stuff goes: the foe's own hide, shell or stone the furthest, then what it wears; iron and wood hardly
  const LUM = (r, g, b) => r * 0.3 + g * 0.59 + b * 0.11;
  let WOOD = null;
  const woods = () => WOOD || (WOOD = new Set(G.GFX && G.GFX.tex ? ['walnut', 'steel', 'castIron', 'al_mail'].map((n) => { const t = G.GFX.tex(n); return t && t.map; }).filter(Boolean) : []));
  function share(mat, M) {
    if (mat === M.eye || mat === M.dark || mat === M.tooth || mat === M.orn || !mat.color) return 0;
    if (mat.emissive && mat.emissiveIntensity > 0 && LUM(mat.emissive.r, mat.emissive.g, mat.emissive.b) > 0.05) return 0; // (a flame, a lamp, melted iron: its own light)
    if (mat === M.skin) return mat.metalness > 0.4 ? 0.55 : 0.78;
    if (mat.metalness > 0.4 || woods().has(mat.map)) return 0.22;
    return 0.45;
  }
  // a colour drawn towards the variant's: as light or dark against the rest of its piece (mid) as it was
  const TO = new THREE.Color(), OUT = [0, 0, 0];
  const draw = (r, g, b, mid, w) => {
    const L = LUM(r, g, b), k = min(2.2, 0.25 + 0.75 * L / max(0.004, mid)) * 1.2;
    // (down to a darker one by the ratio of the two: pale stone goes black, not grey. Of its hue only as much as it comes near it in depth)
    const Lt = LUM(TO.r, TO.g, TO.b), P = max(0.0015, Lt * k);
    if (P < L) { const N = pow(L, 1 - w) * pow(P, w), h = w * sqrt(P / N); OUT[0] = N * (r / L + (TO.r / Lt - r / L) * h); OUT[1] = N * (g / L + (TO.g / Lt - g / L) * h); OUT[2] = N * (b / L + (TO.b / Lt - b / L) * h); return; }
    OUT[0] = r + (min(1, TO.r * k) - r) * w; OUT[1] = g + (min(1, TO.g * k) - g) * w; OUT[2] = b + (min(1, TO.b * k) - b) * w;
  };
  const PAINT = new WeakMap(); // (a shape painted at its corners -> { variant and share: the same shape in the variant's colours })
  function repaint(geo, key, w, mine) {
    const at = geo.attributes.color, n = at.count; let mid = 0;
    for (let i = 0; i < n; i++) mid += LUM(at.getX(i), at.getY(i), at.getZ(i)); mid /= n || 1;
    if (mine) { for (let i = 0; i < n; i++) { draw(at.getX(i), at.getY(i), at.getZ(i), mid, w); at.setXYZ(i, OUT[0], OUT[1], OUT[2]); } at.needsUpdate = true; return geo; }
    let by = PAINT.get(geo); if (!by) PAINT.set(geo, by = {});
    const k = key + w; if (by[k]) return by[k];
    // (everything but the colours is the plain one's own: neither shape is ever thrown away, so what they share stays)
    const g = by[k] = new THREE.BufferGeometry(), col = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++) { draw(at.getX(i), at.getY(i), at.getZ(i), mid, w); col[i * 3] = c01(OUT[0]) * 255 + 0.5; col[i * 3 + 1] = c01(OUT[1]) * 255 + 0.5; col[i * 3 + 2] = c01(OUT[2]) * 255 + 0.5; }
    for (const name in geo.attributes) if (name !== 'color') g.setAttribute(name, geo.attributes[name]);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); g.setIndex(geo.index);
    for (const q of geo.groups) g.addGroup(q.start, q.count, q.materialIndex);
    g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox; return g;
  }
  function recolour(m, v) {
    if (!v.color) return; // (古き: its own colours, as the common ones')
    const M = m.M, own = new Set(M.all), W = new Map(); TO.set(v.color);
    for (const mat of M.all) {
      const w = share(mat, M); W.set(mat, w); if (!w || mat.vertexColors) continue;
      const c = mat.color; draw(c.r, c.g, c.b, mat === M.skin ? LUM(c.r, c.g, c.b) : 0.12, w); c.setRGB(OUT[0], OUT[1], OUT[2]);
    }
    const done = new Set();
    m.inner.traverse((o) => {
      const mat = o.isMesh && o.material; if (!mat || Array.isArray(mat) || !mat.vertexColors || !own.has(mat) || !W.get(mat) || !o.geometry.attributes.color) return;
      const mine = !!(m.own && m.own.includes(o.geometry)); if (mine && done.has(o.geometry)) return; done.add(o.geometry);
      o.geometry = repaint(o.geometry, v.key, W.get(mat), mine);
    });
  }

  // ---- the shapes of what grows on them, gathered into one shape for each joint and stuff
  const Q = new THREE.Quaternion(), UP = v3(0, 1, 0);
  const sideOf = (d, hint) => { const s = v3().crossVectors(hint || (Math.abs(d.y) > 0.9 ? v3(0, 0, 1) : UP), d); return s.lengthSq() < 1e-6 ? v3(1, 0, 0) : s.normalize(); };
  class Heap {
    constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
    vert(x, y, z, nx, ny, nz, a, b) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(a, b); return this.p.length / 3 - 1; }
    // a drawn-out thing along a bent line: from p along d, bending towards b (as much as its length times k), round or flat (f), its
    // radius given along it by rad(t); rings: how many; wave: swaying to its sides
    tusk(p, d, len, rad, o) {
      o = o || {}; const sides = o.sides || 7, rings = o.rings || 8, b = o.bend || UP, k = o.k || 0, f = o.flat || 1, c = v3(), t0 = v3(), first = this.p.length / 3;
      for (let j = 0; j <= rings; j++) {
        const t = j / rings; c.copy(p).addScaledVector(d, len * t * (1 - 0.35 * k * t)).addScaledVector(b, len * k * t * t);
        if (o.wave) c.addScaledVector(sideOf(d, o.hint), o.wave * t * Math.sin(t * 7 + o.at));
        t0.copy(d).multiplyScalar(1 - 0.7 * k * t).addScaledVector(b, 2 * k * t).normalize();
        const s = sideOf(t0, o.hint), u = v3().crossVectors(t0, s), r = Math.max(0.0004, rad(t));
        for (let i = 0; i < sides; i++) { const a = i / sides * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), n = v3().addScaledVector(s, x * f).addScaledVector(u, y).normalize(); this.vert(c.x + s.x * x * r + u.x * y * r * f, c.y + s.y * x * r + u.y * y * r * f, c.z + s.z * x * r + u.z * y * r * f, n.x, n.y, n.z, i / sides * 2, t * len * 6); }
      }
      for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) { const a = first + j * sides + i, b2 = first + j * sides + (i + 1) % sides; this.i.push(a, b2, a + sides, b2, b2 + sides, a + sides); }
      return c;
    }
    // a six-sided crystal: from p along d, high h, thick r, cut to a point off its middle
    crystal(p, d, h, r, seed) {
      const s = sideOf(d), u = v3().crossVectors(d, s), first = this.p.length / 3, q = v3(), lean = (hash(seed) - 0.5) * r * 0.7;
      const ring = (y, rr, off) => { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + seed, k = rr * (0.86 + 0.28 * hash(seed + i * 7)); q.copy(p).addScaledVector(d, y + (off ? (hash(seed + i) - 0.5) * h * 0.1 : 0)).addScaledVector(s, Math.cos(a) * k + off * lean).addScaledVector(u, Math.sin(a) * k); this.vert(q.x, q.y, q.z, Math.cos(a) * s.x + Math.sin(a) * u.x, Math.cos(a) * s.y + Math.sin(a) * u.y, Math.cos(a) * s.z + Math.sin(a) * u.z, i / 6, y); } };
      ring(0, r * 0.8, 0); ring(h * 0.7, r, 1); q.copy(p).addScaledVector(d, h).addScaledVector(s, lean * 1.4); const top = this.vert(q.x, q.y, q.z, d.x, d.y, d.z, 0.5, h);
      for (let i = 0; i < 6; i++) { const a = first + i, b = first + (i + 1) % 6; this.i.push(a, b, a + 6, b, b + 6, a + 6, a + 6, b + 6, top); }
    }
    // a pebble pressed into the surface at p: broad a by b, thick c along n; t: the way it is long
    lump(p, n, t, a, b, c) {
      const s = v3().crossVectors(n, t).normalize(), first = this.p.length / 3, R = 5, S = 9, q = v3(), k = v3();
      for (let j = 0; j <= R; j++) for (let i = 0; i <= S; i++) {
        const y = Math.cos(j / R * Math.PI), rr = Math.sin(j / R * Math.PI), an = i / S * Math.PI * 2, x = Math.cos(an) * rr, z = Math.sin(an) * rr;
        q.copy(p).addScaledVector(t, x * a).addScaledVector(s, z * b).addScaledVector(n, y * c); k.set(0, 0, 0).addScaledVector(t, x / a).addScaledVector(s, z / b).addScaledVector(n, y / c).normalize();
        this.vert(q.x, q.y, q.z, k.x, k.y, k.z, i / S, j / R);
      }
      for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) { const v = first + j * (S + 1) + i, w = v + S + 1; this.i.push(v, w, v + 1, v + 1, w, w + 1); }
    }
    // a cord, a rib: a tube through the points given
    tube(pts, rad, sides) {
      sides = sides || 6; const L = new THREE.CatmullRomCurve3(pts), n = Math.max(6, pts.length * 3), first = this.p.length / 3; let s = null;
      for (let j = 0; j <= n; j++) {
        const t = j / n, c = L.getPoint(t), d = L.getTangent(t); s = s ? s.addScaledVector(d, -s.dot(d)).normalize() : sideOf(d); const u = v3().crossVectors(d, s), r = rad(t);
        for (let i = 0; i < sides; i++) { const a = i / sides * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); this.vert(c.x + (s.x * x + u.x * y) * r, c.y + (s.y * x + u.y * y) * r, c.z + (s.z * x + u.z * y) * r, s.x * x + u.x * y, s.y * x + u.y * y, s.z * x + u.z * y, i / sides, t * 3); }
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < sides; i++) { const a = first + j * sides + i, b = first + j * sides + (i + 1) % sides; this.i.push(a, b, a + sides, b, b + sides, a + sides); }
    }
    // one of the props' own shapes (gfx.js), at p, its length along d, scaled
    shape(g, p, d, sx, sy, sz) {
      const M4 = new THREE.Matrix4().compose(p, Q.setFromUnitVectors(UP, d), v3(sx, sy, sz)), N3 = new THREE.Matrix3().getNormalMatrix(M4), P = g.attributes.position, N = g.attributes.normal, uv = g.attributes.uv, first = this.p.length / 3, a = v3(), b = v3();
      for (let i = 0; i < P.count; i++) { a.fromBufferAttribute(P, i).applyMatrix4(M4); b.fromBufferAttribute(N, i).applyMatrix3(N3).normalize(); this.vert(a.x, a.y, a.z, b.x, b.y, b.z, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0); }
      if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(first + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(first + i);
    }
    geo() {
      if (!this.i.length) return null; const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
    }
  }

  // ---- where on the body. A trunk is a joint with its own shapes on it: an axis (up a man's back, along a beast's), the way its back
  // faces, and how far along the axis it is bare enough to grow on. What stands furthest out along a line from its middle is its surface
  const SOUP = 9000;
  function soup(n, only) {
    const out = [], a = v3(), b = v3(), N3 = new THREE.Matrix3(), L = n.children.filter((o) => o.isMesh && o.geometry.attributes.normal && (!only || o.material === only)), st = Math.max(1, Math.ceil(L.reduce((s, o) => s + o.geometry.attributes.position.count, 0) / SOUP));
    for (const o of L) {
      const P = o.geometry.attributes.position, N = o.geometry.attributes.normal; o.updateMatrix(); N3.getNormalMatrix(o.matrix);
      for (let i = 0; i < P.count; i += P.count > 200 ? st : 1) { a.fromBufferAttribute(P, i).applyMatrix4(o.matrix); b.fromBufferAttribute(N, i).applyMatrix3(N3).normalize(); out.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    }
    return out;
  }
  // (a body drawn anew each frame has no shape of its own to ask yet: a hoop of the thickness it has there)
  const hoop = (r, a, b) => { const L = []; for (let i = -4; i <= 10; i++) for (let j = 0; j < 36; j++) { const g = j / 36 * Math.PI * 2, x = Math.cos(g), y = Math.sin(g); L.push(x * r, (y > 0 ? 0.78 : 0.4) * y * r, a + (b - a) * i / 6, x, y, 0); } return L; };
  const narrow = (S, x) => { const L = []; for (let i = 0; i < S.length; i += 6) if (Math.abs(S[i]) < x) L.push(...S.slice(i, i + 6)); return L; };
  // the surface met going out from o along d (within r of that line): { p, n }, the way out there drawn a little towards d
  function meet(S, o, d, r) {
    for (let k = 1; k < 4; k *= 1.7) {
      let best = -1, at = -1; const rr = r * k * r * k;
      for (let i = 0; i < S.length; i += 6) { const x = S[i] - o.x, y = S[i + 1] - o.y, z = S[i + 2] - o.z, t = x * d.x + y * d.y + z * d.z; if (t <= best) continue; const e = x * x + y * y + z * z - t * t; if (e < rr) { best = t; at = i; } }
      if (at >= 0) { // (what stood furthest out stood a little beside the line: down or up to where the line itself goes through that bit of surface)
        const nx = S[at + 3], ny = S[at + 4], nz = S[at + 5], f = nx * d.x + ny * d.y + nz * d.z, w = Math.sqrt(rr); if (f > 0.3) best = Math.max(best - w, Math.min(best + w * 0.3, ((S[at] - o.x) * nx + (S[at + 1] - o.y) * ny + (S[at + 2] - o.z) * nz) / f));
        return { p: v3(o.x, o.y, o.z).addScaledVector(d, best), n: v3(S[at + 3], S[at + 4], S[at + 5]).multiplyScalar(0.55).addScaledVector(d, 0.6).normalize() }; }
    }
    return null;
  }
  const bare = (n) => { let g = n; for (let i = 0; i < 3 && g && !g.children.some((c) => c.isMesh) && g.children.length === 1; i++) g = g.children[0]; return g; };
  // the trunks of a body: [{ node, man, a, b (the stretch of the axis), c (its middle across), w (half its width) }] - the first the main one
  function trunks(m, id) {
    const o = m.orn, L = [], hard = (BODY[id] || []).some((k) => k === 'stone' || k === 'shell'); // (off the stone or the shell itself, not off the crystals and the iron standing in it)
    const one = (node, a, b, x, ring) => {
      let S = ring ? hoop(ring, a, b) : hard ? soup(node, m.M.skin) : soup(node); if (!S.length) S = soup(node); if (x) S = narrow(S, x); if (!S.length) return; const man = o.backZ[0] === o.backZ[1] && o.backZ[0] < 0, ax = man ? 1 : 2, ac = man ? 2 : 1;
      if (a === undefined) { let hi = -1e9; for (let i = 0; i < S.length; i += 6) hi = Math.max(hi, S[i + 1]); if (man) { b = hi * 0.92; a = hi * 0.3; } else { a = o.backZ[0]; b = o.backZ[1]; } }
      const xs = []; let lo = 1e9, hi = -1e9; const mid = (a + b) / 2, half = Math.max(0.04, (b - a) * 0.3);
      for (let i = 0; i < S.length; i += 6) if (Math.abs(S[i + ax] - mid) < half) { xs.push(Math.abs(S[i])); lo = Math.min(lo, S[i + ac]); hi = Math.max(hi, S[i + ac]); }
      if (!xs.length) return; xs.sort((p, q) => p - q);
      L.push({ node, S, man, a, b, c: (lo + hi) / 2, w: xs[Math.floor(xs.length * 0.93)] });
    };
    const T = TRUNK[id]; if (T && T.segs) { for (const [i, a, b] of T.segs) one(m.J.segs[i], a, b, T.x, m.J.rad && m.J.rad[i]); return L; }
    one(o.back, T && T.a, T && T.b, T && T.x); return L;
  }
  // (a beetle's rings and a leech's: each its own, and what grows is dealt out among them; a bird's trunk without its tail; the ray's
  // middle, clear of its wings; the scarecrow's sacking without its arms. h: how big what grows on it is; front: its back is under a
  // cloak, so what lies flat goes on its breast; eye: where a face without eyes would have them;
  // crown: how big what the head bears is, against how far apart its eyes are)
  const TRUNK = {
    ff_orebeetle: { h: 1.6, crown: 0.55, x: 0.34, segs: [[3, -0.12, 0.12], [1, -0.08, 0.1], [2, -0.1, 0.12], [4, -0.1, 0.1]] },
    ff_leech: { h: 1.2, segs: [[2, -0.06, 0.06], [4, -0.06, 0.06], [6, -0.06, 0.06], [8, -0.06, 0.06]] },
    ff_vulture: { a: -0.2, b: 0.22 }, ff_crow: { a: -0.14, b: 0.12 }, ff_voidray: { a: -0.26, b: 0.24, x: 0.3, h: 1.35, crown: 0.45 },
    ff_scarecrow: { a: -0.3, b: 0.42, x: 0.34, h: 1.25 }, ff_seraph: { a: -0.25, b: 0.42, x: 0.3, h: 1.25, eye: [0.085, 0.05, 0.1] }, ff_knight: { front: true, eye: [0.034, 0.18, 0.09] }, ff_cloudguard: { eye: [0.034, 0.12, 0.09] },
    ff_lost: { eye: [0.034, 0.19, 0.09] }, ff_wiring: { a: -0.26, b: 0.24, x: 0.17 },
    ff_treant: { a: -0.3, b: 0.42, x: 0.32, h: 1.5, eye: [0.053, 0.208, 0.11] }, ff_orbspider: { h: 1.1, crown: 0.5, x: 0.2 },
    ff_spacesuit: { eye: [0.05, 0.19, 0.1] }, ff_parasite: { h: 0.9, x: 0.2 },
    ff_sporeman: { a: -0.28, b: 0.3, x: 0.2 }, ff_toad: { h: 1.15, crown: 0.5, x: 0.34 },
    ff_halfman: { eye: [0.034, 0.18, 0.09] }, ff_block: { h: 1.5, x: 0.4 },
  };
  // the one of several trunks whose turn it is
  let OF = 1, TURN = 0;
  const mine = (i) => OF < 2 || i % OF === TURN;
  // a place on a trunk: s along it (0..1), ang round it from the middle of its back (radians, + to its left), lift: leaning along the axis
  const place = (T, s, ang, lift) => {
    lift = (lift || 0) * Math.min(1, (T.b - T.a) / (1.2 * T.w)); // (a short ring: not so far along that the line leaves it)
    const y = T.a + (T.b - T.a) * s, o = T.man ? v3(0, y, T.c) : v3(0, T.c, y), d = T.man ? v3(Math.sin(ang), lift, -Math.cos(ang)) : v3(Math.sin(ang), Math.cos(ang), lift);
    return meet(T.S, o, d.normalize(), Math.max(0.02, T.w * 0.16));
  };
  // the head: what it looks out of tells where its temples are
  function crown(m, id) {
    const h = bare(m.orn.head); if (!h) return null; const S = soup(h); if (!S.length) return null;
    const e = v3(); let n = 0; h.traverse((o) => { if (!o.isMesh || o.material !== m.M.eye) return; const P = o.geometry.attributes.position, p = v3(); for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); for (let q = o; q && q !== h; q = q.parent) p.multiply(q.scale).applyQuaternion(q.quaternion).add(q.position); e.x += Math.abs(p.x); e.y += p.y; e.z += p.z; n++; } });
    const T = TRUNK[id]; if (T && T.eye) { e.set(...T.eye); n = 1; } if (!n) return null; e.multiplyScalar(1 / n); const w = Math.max(0.012, e.x) * ((T && T.crown) || 1);
    return { node: h, S, e, w };
  }

  // ---- what grows, for each of the marks (v.orn; 水禍の has drops of its own instead of 影の's murk). T: the trunk, h: its size against a
  // man's; O, D: the heaps of the variant's stuff and of the dark one
  const horn = (r) => (t) => r * Math.pow(1 - t, 0.75) * (1 + 0.07 * Math.sin(t * 34) * (1 - t));
  const thorn = (r) => (t) => r * Math.pow(1 - t, 0.9);
  const out = (T, q, back, up) => { const d = q.n.clone(); if (T.man) d.addScaledVector(UP, up); else d.addScaledVector(UP, up).add(v3(0, 0, -back)); return d.normalize(); };
  const sink = (q, d) => q.p.clone().addScaledVector(q.n, -d);
  const along = (T) => (T.man ? v3(0, 1, 0) : v3(0, 0, 1));
  const GROW = {
    // a few blunt horns down the shoulders (the great ones are on the head)
    horns(T, h, O) {
      for (const [i, [s, a, l]] of [[0.9, 1.0, 0.1], [0.72, 1.25, 0.075], [0.86, 0.45, 0.07]].entries()) for (const k of [-1, 1]) { if (!mine(i)) continue; const q = place(T, s, a * k, 0.45); if (q) O.tusk(sink(q, 0.014 * h), out(T, q, 0.3, 0.35), l * h, horn(0.026 * h), { k: 0.35, bend: UP }); }
    },
    // cracks burnt open over the fire inside, their edges charred
    ember(T, h, O, D) {
      [[0.95, 0.35, -0.5, 0.5], [0.95, -0.7, -0.42, -0.35], [0.7, -0.15, -0.55, -0.3], [0.85, 1.25, -0.4, 0.2], [0.8, -1.5, -0.36, 0.15], [0.5, 0.75, -0.42, -0.45]].forEach(([s, a, ds, da], c) => {
        if (!mine(c)) return; if (T.front) a += Math.PI; const N = 6, P = []; for (let i = 0; i <= N; i++) { const t = i / N, q = place(T, s + ds * t, a + da * t + (hash(c * 11 + i * 3) - 0.5) * 0.34, 0.05); if (q) P.push(q); }
        if (P.length < 4) return;
        O.tube(P.map((q) => sink(q, 0.002 * h)), (t) => (0.0018 + 0.0064 * Math.sin(Math.PI * Math.pow(t, 0.7)) * (0.55 + 0.8 * hash(c + Math.round(t * 18)))) * h);
        for (let i = 0; i < P.length - 1; i++) for (const k of [-1, 1]) { const g = hash(c * 5 + i * 3 + k); if (g < 0.3) continue; const q = P[i], f = P[i + 1].p.clone().sub(q.p).normalize(), u = v3().crossVectors(q.n, f).normalize(); D.lump(q.p.clone().lerp(P[i + 1].p, 0.5).addScaledVector(u, k * (0.012 + 0.012 * g) * h), q.n, f.addScaledVector(u, (g - 0.6) * 0.8).normalize(), (0.018 + 0.024 * g) * h, (0.009 + 0.011 * g) * h, 0.0058 * h); }
      });
    },
    // ice grown over the shoulders and down the back, in clumps
    ice(T, h, O) { spires(T, h * 0.8, O, [[0.92, 0.75, 1], [0.92, -0.85, 0.85], [0.78, 0, 0.8], [0.58, 0.35, 0.6], [0.55, -0.4, 0.7], [0.32, 0.05, 0.5]], 0.9); },
    crystal(T, h, O) { spires(T, h, O, [[0.9, 0.95, 1.25], [0.86, -0.7, 0.9], [0.72, 0.2, 1], [0.5, -0.45, 0.8], [0.45, 0.5, 0.62], [0.24, 0.0, 0.55], [0.7, -1.35, 0.6]], 1.15); },
    // spines in a ridge, lesser ones beside it, all lying back
    spikes(T, h, O) {
      for (let i = 0; i < 7; i++) { if (OF > 1 && i % 3) continue; const s = 0.06 + i * 0.15, l = (0.11 + 0.07 * Math.sin(i * 0.55 + 0.4)) * h; let q = place(T, s, 0, 0.15); if (q) O.tusk(sink(q, 0.012 * h), out(T, q, 0.55, 0.55), l, thorn(0.02 * h), { k: 0.3, bend: T.man ? v3(0, -1, 0) : v3(0, -0.2, -1), flat: 0.6 }); for (const k of [-1, 1]) { q = place(T, s + 0.05, k * (0.5 + 0.12 * (i % 2)), 0.15); if (q) O.tusk(sink(q, 0.01 * h), out(T, q, 0.5, 0.4), l * 0.55, thorn(0.013 * h), { k: 0.3, bend: T.man ? v3(0, -1, 0) : v3(0, -0.2, -1), rings: 5 }); } }
    },
    // black quills, their tips alight: what jumps between them is enemies.js's
    sparks(T, h, O, D) {
      for (const [i, [s, a, l]] of [[0.94, 0.95, 1], [0.94, -0.95, 1], [0.82, 0.3, 0.8], [0.66, -0.3, 0.9], [0.46, 0.35, 0.75], [0.26, -0.2, 0.65], [0.74, 1.4, 0.75], [0.72, -1.4, 0.75], [0.84, -0.62, 0.6], [0.56, 0.95, 0.6]].entries()) {
        if (!mine(i)) continue;
        const q = place(T, s, a, 0.15); if (!q) continue; const d = out(T, q, 0.35, 0.3), L = 0.1 * h * l, b = T.man ? v3(0, 0.7, -0.7) : v3(0, 0.3, -1), k = 0.3;
        const tip = D.tusk(sink(q, 0.012 * h), d, L, (t) => 0.0165 * h * (1 - 0.72 * t) * (1 + 0.12 * Math.sin(t * 22)), { rings: 9, k, bend: b }), e = d.clone().multiplyScalar(1 - 0.7 * k).addScaledVector(b, 2 * k).normalize();
        O.tusk(tip.clone().addScaledVector(e, -0.012 * h), e, 0.042 * h * (0.7 + 0.5 * l), (t) => 0.0068 * h * Math.pow(1 - t, 0.8), { rings: 5, sides: 6 });
      }
    },
    // tongues of murk trailing off it
    wisps(T, h, O) {
      for (let i = 0; i < 13; i++) { if (!mine(i)) continue; const s = 0.95 - (i % 6) * 0.15, a = (i % 2 ? 1 : -1) * (0.12 + 0.95 * hash(i * 3 + 1)), q = place(T, s, a, 0.1); if (!q) continue; const l = (0.13 + 0.12 * hash(i + 5)) * h, back = T.man ? v3(0, 0.15, -1) : v3(0, 0.3, -1); O.tusk(sink(q, 0.02 * h), out(T, q, 0.7, 0.2), l, (t) => 0.024 * h * Math.sin(Math.PI * Math.pow(0.16 + 0.84 * t, 0.5)), { k: 0.75, bend: back.normalize(), flat: 0.45, rings: 12, wave: 0.02 * h, at: i }); }
    },
    // water standing on it in beads, and running down it
    drops(T, h, O) {
      for (let i = 0; i < 30; i++) {
        if (!mine(i)) continue; const s = 0.1 + 0.86 * hash(i * 5 + 2), a = (hash(i * 7 + 3) * 2 - 1) * (T.man ? 2.7 : 1.5) + (T.front ? Math.PI : 0), q = place(T, s, a, 0); if (!q) continue;
        const r = (0.008 + 0.011 * hash(i + 11)) * h, up = [q]; if (i % 3) for (let j = 1; j < 4; j++) { const w = 0.05 * (hash(i + j * 3) - 0.5), p = T.man ? place(T, Math.min(1, s + 0.055 * j), a + w, 0) : place(T, s + w, a * (1 - 0.13 * j), 0); if (p && p.p.distanceTo(up[up.length - 1].p) < 0.075 * h) up.push(p); }
        const dn = up.length > 1 ? q.p.clone().sub(up[1].p).normalize() : sideOf(q.n);
        O.lump(q.p.clone(), q.n, dn, r * 1.3, r, r * 0.7);
        if (up.length > 2) O.tube(up.map((e) => e.p), (t) => r * 0.6 * (1 - 0.85 * t));
      }
    },
    // ribs not its own closed about it, long bones lashed across them
    bones(T, h, O, D) {
      const LB = G.GFX && G.GFX.propGeo && G.GFX.propGeo('longbone'), lb = LB && LB[0] && LB[0].g, span = T.man ? 2.2 : 1.75;
      for (let i = 0; i < 4; i++) for (const k of [-1, 1]) {
        const s = 0.9 - i * 0.2, pts = []; for (let j = 0; j <= 5; j++) { const q = place(T, s - (T.man ? 0.05 * j * j / 6 : -0.02 * j), k * (0.06 + span * j / 5 * (1 - i * 0.08)), 0); if (q) pts.push(q.p.addScaledVector(q.n, 0.007 * h)); }
        if (pts.length > 3) O.tube(pts, (t) => 0.012 * h * (1 - 0.72 * t * t) + 0.0015 * h);
      }
      const c = []; for (let i = 0; i < 6; i++) { const q = place(T, 0.97 - i * 0.16, 0, 0); if (!q) continue; c.push(q.p.clone()); O.lump(q.p.clone().addScaledVector(q.n, 0.006 * h), q.n, sideOf(q.n, along(T)), 0.03 * h, 0.02 * h, 0.02 * h); O.tusk(q.p.clone(), out(T, q, 0.3, 0.1), 0.05 * h, thorn(0.011 * h), { rings: 4, sides: 5 }); }
      if (lb) for (const [s, tilt] of [[0.8, 0.35], [0.56, -0.3]]) {
        const l = place(T, s + tilt * 0.12, 0.85, 0), r = place(T, s - tilt * 0.12, -0.85, 0), b = place(T, s, 0, 0); if (!l || !r || !b) continue;
        const d = l.p.clone().sub(r.p), L = d.length() * 1.18, mid = l.p.clone().add(r.p).multiplyScalar(0.5), off = Math.max(0, b.p.clone().sub(mid).dot(b.n)) + 0.028 * h; mid.addScaledVector(b.n, off); d.normalize(); O.shape(lb, mid, d, 0.014 * h, L, 0.014 * h);
        for (const e of [-0.3, 0.3]) D.tube([0, 1, 2, 3, 4, 5, 6].map((j) => { const g = j / 6 * Math.PI * 2; return mid.clone().addScaledVector(d, e * L).addScaledVector(b.n, Math.cos(g) * 0.02 * h - 0.006 * h).addScaledVector(v3().crossVectors(d, b.n), Math.sin(g) * 0.022 * h); }), () => 0.0042 * h, 5);
      }
    },
    // black thorns, crowding the shoulders
    abyss(T, h, O) {
      for (let i = 0; i < 15; i++) { if (!mine(i)) continue; const s = i < 8 ? 0.95 - 0.12 * hash(i) : 0.8 - (i - 8) * 0.12, a = i < 8 ? (i % 2 ? 1 : -1) * (0.35 + 0.28 * (i >> 1)) : (i % 2 ? 0.3 : -0.3), q = place(T, s, a, 0.2); if (!q) continue; const l = (0.13 + 0.11 * hash(i * 9 + 4)) * h * (i < 8 ? 1 : 0.8); O.tusk(sink(q, 0.014 * h), out(T, q, 0.45, 0.4), l, thorn(0.021 * h), { k: 0.28, bend: T.man ? v3(0, 0.6, -0.8) : v3(0, 0.1, -1), flat: 0.55 }); }
    },
  };
  // clumps of crystals: [along, round, size]; each a tall one with lesser ones leaning off it
  function spires(T, h, O, at, tall) {
    at.forEach(([s, a, z], i) => {
      if (!mine(i)) return; const q = place(T, s, a, 0.2); if (!q) return; const d = out(T, q, 0.15, 0.3), sd = sideOf(d), u = v3().crossVectors(d, sd), H = 0.17 * h * z * tall;
      O.crystal(sink(q, 0.02 * h), d, H, 0.027 * h * z, i * 3.1 + 1);
      for (let j = 0; j < 3; j++) { const g = j * 2.1 + i, w = sd.clone().multiplyScalar(Math.cos(g)).addScaledVector(u, Math.sin(g)), e = d.clone().addScaledVector(w, 0.55 + 0.3 * hash(i + j * 5)).normalize(); O.crystal(sink(q, 0.018 * h).addScaledVector(w, 0.022 * h * z), e, H * (0.4 + 0.3 * hash(i * 5 + j)), 0.016 * h * z, i * 7 + j); }
    });
  }
  // the head's: horns from the temples (古き and 深淵の), a clump of crystals, a crest of spines
  function onHead(C, kind, O) {
    const z = C.w * 2.6, e = C.e, S = C.S, tm = (y, back, up) => [-1, 1].map((k) => [k, meet(S, v3(0, e.y + z * y, e.z - z * back), v3(k, up, 0).normalize(), z * 0.14)]);
    const pair = (y, back, up, f) => { for (const [k, q] of tm(y, back, up)) if (q) f(q, k); };
    if (kind === 'horns') pair(0.5, 0.75, 0.55, (q, k) => { const d = v3(k * 0.8, 0.45, -0.25).normalize(); O.tusk(sink(q, z * 0.1), d, z * 1.7, horn(z * 0.17), { k: 0.75, bend: v3(-k * 0.15, 0.85, 0.35).normalize(), rings: 16, sides: 9 }); });
    if (kind === 'abyss') { pair(0.5, 0.75, 0.55, (q, k) => { const d = v3(k * 0.7, 0.55, -0.45).normalize(); O.tusk(sink(q, z * 0.1), d, z * 2.0, horn(z * 0.155), { k: 0.6, bend: v3(-k * 0.25, 1, -0.15).normalize(), rings: 14, sides: 8, flat: 0.75 }); }); pair(0.7, 0.35, 1.1, (q, k) => O.tusk(sink(q, z * 0.05), v3(k * 0.4, 0.8, -0.3).normalize(), z * 0.7, thorn(z * 0.075), { k: 0.3, bend: v3(0, 0.3, -1).normalize() })); }
    // (one side only: a clump over one temple, not a pair of ears)
    if (kind === 'ice' || kind === 'crystal') { const [, q] = tm(0.6, 0.8, 0.75)[0], b = kind === 'crystal' ? 1.2 : 0.95; if (q) [[-0.5, 0.85, -0.35, 1.05, 0.15], [-0.95, 0.45, -0.3, 0.7, 0.11], [-0.35, 0.6, -0.9, 0.6, 0.1], [-0.15, 1, 0.1, 0.45, 0.085]].forEach(([x, y, w, l, r], i) => O.crystal(sink(q, z * 0.1).add(v3(-0.05 * i * z, -0.06 * i * z, (i - 1.5) * 0.09 * z)), v3(x, y, w).normalize(), z * l * b, z * r * b, i + 2)); }
    // (a crest over the skull)
    if (kind === 'spikes') for (let i = 0; i < 6; i++) { const g = -0.35 + i * 0.36, q = meet(S, v3(0, e.y + z * 0.35, e.z - z * 0.85), v3(0, Math.cos(g), -Math.sin(g)), z * 0.13); if (q) O.tusk(sink(q, z * 0.06), v3(0, Math.cos(g + 0.45), -Math.sin(g + 0.45)), z * (0.42 + 0.3 * Math.sin(i * 0.7 + 0.3)), thorn(z * 0.085), { k: 0.3, bend: v3(0, -0.5, -1).normalize(), flat: 0.5 }); }
  }

  // what a foe and a variant grow, made at the first of them: { node (which trunk, or -1 the head), stuff, geo }
  const GROWN = new Map();
  const markOf = (v) => (v.key === 'tide' ? 'drops' : v.orn);
  function grown(m, id, v) {
    const key = id + '|' + v.key; let L = GROWN.get(key); if (L) return L; GROWN.set(key, L = []);
    const kind = markOf(v), Ts = trunks(m, id);
    Ts.forEach((T, i) => { OF = Ts.length; TURN = i; T.front = !!(TRUNK[id] && TRUNK[id].front); const O = new Heap(), D = new Heap(), h = (TRUNK[id] && TRUNK[id].h) || Math.max(0.5, Math.min(2.4, T.w / (T.man ? 0.2 : 0.14))); GROW[kind](T, h, O, D); for (const [H, dark] of [[O, false], [D, true]]) { const g = H.geo(); if (g) L.push({ at: i, dark, g }); } });
    const C = !(BODY[id] || []).includes('machine') && crown(m, id); if (C) { const O = new Heap(); onHead(C, kind, O); const g = O.geo(); if (g) L.push({ at: -1, dark: false, g }); }
    return L;
  }
  const nodesOf = (m, id) => { const T = TRUNK[id]; return T && T.segs ? T.segs.map((s) => m.J.segs[s[0]]) : [m.orn.back]; };
  // (水禍の: its water, dark and wet)
  const wetMat = () => new THREE.MeshStandardMaterial({ color: 0x24506e, emissive: 0x06121c, roughness: 0.05, metalness: 0.15 });

  const bm0 = E.buildModel;
  E.buildModel = function (def, opts) {
    const b = def && def.base && G.ENEMY_BY_ID[def.base], v = b && VARY[def.variant];
    if (!v) return bm0.apply(this, arguments);
    const m = bm0.call(this, Object.assign({}, def, { color: b.color, eye: v.eye || b.eye, orn: null }), opts);
    try {
      recolour(m, v);
      const M = m.M; M.orn = v.key === 'tide' ? wetMat() : X.ornMat(v.orn); M.all.push(M.orn);
      const N = nodesOf(m, b.id), h = bare(m.orn.head);
      for (const q of grown(m, b.id, v)) { const o = new THREE.Mesh(q.g, q.dark ? M.dark : M.orn); o.castShadow = o.receiveShadow = false; (q.at < 0 ? h : N[q.at]).add(o); }
    } catch (e) { console.warn('fieldvars: ' + def.id, e); }
    return m;
  };
  G.FieldVars.grown = GROWN;
})();
