'use strict';
// What the last guardian's field is made of (fieldgen.js F.finalArena lays it out, bosses6.js BS.terrain moves it): the colours of the
// run's own difficulty, the slabs of its floor and how each shows what it is about to do, and the four pillars that stand on it.
// A slab is pale on top with a worn bright edge, its sides and underside dark: floor and void are told apart at a glance. One about to
// fall is stained from the first moment and a white-hot line closes in from its edges - where it stands is how long is left, and the slab
// goes as it meets in the middle; towards the end it cracks and shakes. One coming back is lit along its edge in the field's colour and
// flashes once as it can be stood on.
(function () {
  const U = G.U, V = G.U.V;
  const FF = (G.FinalFloor = {});

  // ---------------------------------------------------------------- the colours: the difficulty's own (runplan.js R.look), read each time
  const c1 = new THREE.Color(), c2 = new THREE.Color(), H0 = { h: 0, s: 0, l: 0 };
  const hex = (c) => '#' + c.getHexString();
  const hsl = (h, s, l) => hex(c1.setHSL(((h % 1) + 1) % 1, s, l, THREE.SRGBColorSpace));
  const mix = (a, b, k) => hex(c1.set(a).lerp(c2.set(b), k));
  const hueOf = (col) => { c1.set(col).getHSL(H0, THREE.SRGBColorSpace); return H0.h; };
  // (one chosen guardian put here on a lower difficulty has the extra's first colours)
  FF.tone = function (d) {
    const R = G.Run, L = R.look(d), X = L.bg ? L : R.XT[0], h = hueOf(X.col);
    const lit = new THREE.Color(); lit.setHSL(h, 0.75, 0.62, THREE.SRGBColorSpace);
    const m = Math.max(lit.r, lit.g, lit.b) || 1; // (its light: as strong in every colour)
    return { t: L.bg ? L.t : 1, col: X.col, col2: X.col2, bg: X.bg, h, num: new THREE.Color(X.col).getHex(), rgb: [lit.r / m, lit.g / m, lit.b / m] };
  };
  // the field's table of stone, light and air in those colours (textures.js T.BIOMES): one for each, made when it is first asked for
  FF.biome = function (T) {
    const B = G.Tex.BIOMES, key = 'last' + T.t;
    if (B[key] && B[key].col === T.col) return key;
    const h = T.h, moon = mix('#eceaf0', T.col, 0.22), dark = mix(T.bg, '#000000', 0.55), e = new THREE.Color(mix(T.bg, T.col, 0.12)), mc = new THREE.Color(moon);
    const b255 = [e.r, e.g, e.b].map((v) => Math.round(255 * Math.pow(Math.max(0, v), 1 / 2.2)));
    B[key] = Object.assign({}, B.crimson, { name: '終焉の床', col: T.col,
      stone: hsl(h, 0.07, 0.46), stone2: hsl(h, 0.06, 0.38), floor: hsl(h, 0.05, 0.42), trim: hsl(h, 0.1, 0.62), rock: hsl(h, 0.1, 0.24),
      fog: mix(T.bg, '#000000', 0.35), fogD: 0.0085, hemiS: hsl(h, 0.2, 0.68), hemiG: hsl(h, 0.16, 0.16), amb: 0.92, moon, moonI: 2.5,
      torch: T.col, flame: T.num, cloth: mix(T.bg, T.col, 0.22), sky: [mix(T.bg, '#000000', 0.8), dark, mix(T.bg, T.col, 0.3)], sunCol: [mc.r, mc.g, mc.b], mtnCol: new THREE.Color(dark).getHex(),
      far: { style: 'jagged', rock: hsl(h, 0.14, 0.2), veg: hsl(h, 0.16, 0.12), vegK: 0.2, vegY: 20, snowY: 999, snowK: 0, con: 0, dead: 1 },
      voidC: mix(T.bg, '#000000', 0.9), voidE: T.col, voidK: 0.5,
      mood: { c: T.bg, dread: dark, moon, edge: b255.map((v) => Math.round(v * 0.5)).join(','), live: T.rgb, bolt: T.num, bolt2: new THREE.Color(T.col2).getHex() } });
    return key;
  };

  // ---------------------------------------------------------------- the slabs
  // (k: how far in from the corners' square, 0 its middle; the sides and the broken underside are cut into pieces so that no two run alike)
  const TOP = 0.5, CUT = 10, geos = new Map();
  const nz = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
  function slabGeo(H, kind) {
    const key = H.toFixed(3) + ':' + kind; if (geos.has(key)) return geos.get(key);
    const P = [], N = [], C = [], T = [], uvK = 1 / 3, du = kind * 0.37, dv = kind * 0.61;
    const quad = (a, b, c, d, ca, cb, top) => { // (a, b: along the upper edge; c, d: below them)
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, n3 = ux * wy - uy * wx; const l = Math.hypot(nx, ny, n3) || 1; nx /= l; ny /= l; n3 /= l;
      const uv = (p) => (top ? [p[0] * uvK + du, p[2] * uvK + dv] : [(Math.abs(nx) > Math.abs(n3) ? p[2] : p[0]) * uvK + du, p[1] * uvK + dv]);
      for (const [p, k] of [[a, ca], [d, cb], [b, ca], [b, ca], [d, cb], [c, cb]]) { P.push(p[0], p[1], p[2]); N.push(-nx, -ny, -n3); C.push(k, k, k); const q = uv(p); T.push(q[0], q[1]); }
    };
    const turn = (s, x, y, z) => (s === 0 ? [x, y, z] : s === 1 ? [-z, y, x] : s === 2 ? [-x, y, -z] : [z, y, -x]);
    const chip = (s, i) => 0.1 + 0.15 * (i === 0 || i === CUT ? 0.4 : nz(s, i, kind)); // (how far the worn edge runs in)
    const ring = (s, i, d, y, j) => { // the i-th point of side s, d m in from the edge
      const h = H - d, x = -h + 2 * h * i / CUT, r = j ? (nz(s + 0.5, i, kind + j) - 0.5) * j : 0, c = i === 0 || i === CUT;
      return turn(s, x, y + (c ? 0 : r), h - (c ? 0 : Math.abs(r)));
    };
    for (let s = 0; s < 4; s++) for (let i = 0; i < CUT; i++) {
      const rows = [
        [chip(s, i), chip(s, i + 1), TOP, 1.0, 0], [0, 0, TOP - 0.13, 1.5, 0], [0, 0, -0.45, 0.42, 0], [0.35, 0.35, -0.95, 0.2, 0.5], [1.5, 1.5, -1.7, 0.1, 0.9],
      ];
      for (let k = 0; k + 1 < rows.length; k++) {
        const A = rows[k], B = rows[k + 1];
        quad(ring(s, i, A[0], A[2], A[4]), ring(s, i + 1, A[1], A[2], A[4]), ring(s, i + 1, B[1], B[2], B[4]), ring(s, i, B[0], B[2], B[4]), k === 0 ? 1.5 : k === 1 ? 0.55 : A[3], B[3], false);
      }
      const a = ring(s, i, rows[0][0], TOP, 0), b = ring(s, i + 1, rows[0][1], TOP, 0), o = [0, TOP, 0]; quad(o, o, b, a, 1, 1, true);
      const e = ring(s, i, 1.5, -1.7, 0.9), f = ring(s, i + 1, 1.5, -1.7, 0.9), u = [0, -2.3, 0]; quad(e, f, u, u, 0.1, 0.05, false);
    }
    // (the middle's pieces are three-sided: of each quad's two triangles the one without a width is left out)
    const p2 = [], n2 = [], k2 = [], t2 = [];
    for (let i = 0; i < P.length; i += 9) {
      const ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, n3 = ax * by - ay * bx; const l = Math.hypot(nx, ny, n3); if (l < 1e-7) continue;
      const q = i / 3; for (let j = 0; j < 3; j++) { p2.push(P[i + j * 3], P[i + j * 3 + 1], P[i + j * 3 + 2]); n2.push(nx / l, ny / l, n3 / l); k2.push(C[i + j * 3], C[i + j * 3], C[i + j * 3]); t2.push(T[(q + j) * 2], T[(q + j) * 2 + 1]); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n2, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(k2, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t2, 2));
    geos.set(key, g); return g;
  }
  const FF_V = 'varying vec3 vTP;\n', FF_F = `varying vec3 vTP; uniform vec4 uFF; uniform float uFP; uniform float uFH; uniform vec3 uTier;
float ffh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ffn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ffh(i), ffh(i + vec2(1, 0)), f.x), mix(ffh(i + vec2(0, 1)), ffh(i + vec2(1, 1)), f.x), f.y); }
float ffc(vec2 p) { vec2 n = floor(p), f = fract(p); float a = 9.0, b = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), o = vec2(ffh(n + g), ffh(n + g + 17.3)); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return b - a; }
`;
  const FF_E = `#include <emissivemap_fragment>
{
  float eD = max(abs(vTP.x), abs(vTP.z)) / uFH, mIn = (1.0 - eD) * uFH, top = smoothstep(0.3, 0.42, vTP.y);
  float inlay = smoothstep(0.34, 0.38, mIn) * (1.0 - smoothstep(0.45, 0.49, mIn)) * top; // (a line let into the stone just inside the edge)
  totalEmissiveRadiance += uTier * inlay * 0.3;
  if (uFF.x > 0.0) { // about to fall: k of its time gone, the line that far in from the edge
    float k = uFF.x, late = smoothstep(0.62, 1.0, k), fr = 1.0 - k;
    float dd = eD + (ffn(vTP.xz * 1.6 + uFF.w * 9.0) - 0.5) * 0.035 * smoothstep(0.0, 0.15, fr);
    float fill = smoothstep(fr - 0.012, fr + 0.012, dd), q = (dd - fr) * uFH / 0.17, line = exp(-q * q);
    float ck = ffc(vTP.xz * 0.62 + uFF.w * 5.0 + (ffn(vTP.xz * 2.3) - 0.5) * 0.35);
    float crack = (1.0 - smoothstep(0.02, 0.05 + 0.05 * late, ck)) * late;
    diffuseColor.rgb *= mix(0.42, 0.2, fill);
    vec3 em = vec3(0.95, 0.46, 0.03) * (0.1 + 0.14 * k);
    em = mix(em, mix(vec3(0.86, 0.43, 0.03), vec3(1.0, 0.72, 0.16), late) * 0.62, fill) * uFP;
    em += vec3(1.0, 0.92, 0.62) * (line * 1.15 + crack * 1.1 * uFP);
    totalEmissiveRadiance += em * mix(0.3, 1.0, top);
  }
  if (uFF.y > 0.0) { // on its way back up: its edge lit, its face still dim
    diffuseColor.rgb *= mix(1.0, 0.35, uFF.y);
    totalEmissiveRadiance += uTier * uFF.y * (exp(-mIn / 0.55) * 1.3 + 0.04);
  }
  totalEmissiveRadiance += uTier * uFF.z * 0.75 * mix(0.25, 1.0, top); // (and the moment it can be stood on)
}`;
  // one slab: its mesh (the top at y = 0.5 of its own frame) with what it shows (userData.ff)
  FF.slab = function (w, S, i, j) {
    const T = w.tier, H = S / 2 - 0.04, m = w.mats.floor.clone(), u = { uFF: { value: new THREE.Vector4(0, 0, 0, nz(i, j, 3)) }, uFP: { value: 1 }, uFH: { value: H }, uTier: { value: new THREE.Color(T.rgb[0], T.rgb[1], T.rgb[2]) } };
    m.color.set(hsl(T.h, 0.045, (i + j) % 2 ? 0.62 : 0.68)); m.vertexColors = true; m.roughness = 0.92; m.emissive = new THREE.Color(0x000000);
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = FF_V + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTP = position;');
      sh.fragmentShader = FF_F + sh.fragmentShader.replace('#include <emissivemap_fragment>', FF_E);
    };
    m.customProgramCacheKey = () => 'finalslab';
    const mesh = new THREE.Mesh(slabGeo(H, (i * 3 + j * 5) % 4), m);
    mesh.receiveShadow = true; mesh.ffU = u;
    return mesh;
  };
  // what a slab shows: fill (0..1, how much of its warning is gone), edge (coming back), flash (just back), pulse
  FF.show = function (t, fill, edge, flash, pulse) { const u = t.mesh && t.mesh.ffU; if (!u) return; const v = u.uFF.value; v.x = fill; v.y = edge; v.z = flash; u.uFP.value = pulse === undefined ? 1 : pulse; };

  // ---------------------------------------------------------------- the pillars
  // Four, each on a slab of its own, off to one side of it (its middle stays clear: there one who fell is put, there a guardian comes
  // down). It falls and comes back with its slab. A fire burns in the bowl on its top and nobody can be up there. Shots, beams and sight
  // stop at it, a body of a guardian does not: what it touches breaks, and stands again after BACK seconds if nothing is in its place.
  // st: up, broken (t: s left), rise (k: 0..1). Who runs the fight (G.Duel.authority) breaks and raises them; the others are told
  FF.AT = [[1, 2], [4, 1], [5, 4], [2, 5]]; FF.R = 1.28; FF.H = 7; FF.BACK = 12; FF.UP = 1.4;
  const SEG = 48;
  const PROF = [[1.28, 0], [1.28, 0.34], [1.18, 0.46], [1.06, 0.58], [1.0, 0.75], [0.99, 1.3], [0.98, 1.9], [0.97, 2.5], [0.96, 3.1], [0.95, 3.7], [0.94, 4.3], [0.93, 4.9], [0.92, 5.5], [1.0, 5.62], [1.06, 5.75], [1.22, 6.0], [1.28, 6.08], [1.28, 6.36], [0.6, 6.38]];
  function shaftGeo(kind) {
    const key = 'p' + kind; if (geos.has(key)) return geos.get(key);
    const g = new THREE.LatheGeometry(PROF.map((p) => new THREE.Vector2(p[0], p[1])), SEG), p = g.attributes.position, uv = g.attributes.uv, n = PROF.length;
    for (let a = 0; a <= SEG; a++) for (let b = 0; b < n; b++) {
      const i = a * n + b, aa = a % SEG, r = PROF[b][0], y = PROF[b][1], on = y > 0.7 && y < 5.55;
      let k = 1; if (on && r > 0) k = 1 - (aa % 3 === 0 ? 0.055 : 0) - (nz(Math.floor(aa / 4), Math.floor(b / 2), kind + 7) > 0.86 ? 0.07 * nz(aa, b, kind) : 0);
      else if (r > 1.1) k = 1 - (nz(Math.floor(aa / 3), y > 3 ? 1 : 0, kind + 2) > 0.72 ? 0.09 * nz(aa, 1, kind) : 0);
      p.setXYZ(i, p.getX(i) * k, y, p.getZ(i) * k); uv.setXY(i, a / SEG * 2, y / 3);
    }
    if (g.computeVertexNormals) g.computeVertexNormals();
    geos.set(key, g); return g;
  }
  const lathe = (key, L) => { if (!geos.has(key)) geos.set(key, new THREE.LatheGeometry(L.map((p) => new THREE.Vector2(p[0], p[1])), 28)); return geos.get(key); };
  FF.post = function (w, t, n) {
    const C = w.arenaCenter, dx = Math.sign(C.x - t.cx) || 1, dz = Math.sign(C.z - t.cz) || 1, off = (t.x1 - t.x0) * 0.27;
    const x = t.cx + dx * off, z = t.cz + dz * off, r = FF.R, h = FF.H, T = w.tier, g = new THREE.Group();
    const sh = new THREE.Mesh(shaftGeo(n), w.mats.block), bowl = new THREE.Mesh(lathe('bowl', [[0.42, 6.36], [0.95, 6.5], [1.22, 6.78], [1.25, 7], [1.16, 7], [1.08, 6.84], [0, 6.72]]), w.mats.iron);
    const coal = new THREE.Mesh(lathe('coal', [[1.06, 6.84], [0.7, 6.95], [0.3, 6.9], [0, 6.97]]), new THREE.MeshBasicMaterial({ color: new THREE.Color(T.rgb[0] * 0.8, T.rgb[1] * 0.8, T.rgb[2] * 0.8) }));
    sh.castShadow = sh.receiveShadow = bowl.castShadow = true; g.add(sh); g.add(bowl); g.add(coal);
    g.position.set(x - t.cx, TOP, z - t.cz); t.mesh.add(g); // (on its slab: it goes wherever that goes)
    const p = { i: n, tile: t, x, z, r, h, g, st: 'up', t: 0, k: 1, live: true };
    p.cols = w.roundCollider(x, z, r, 0, h, { surf: 'stone' });
    for (const c of p.cols) { c.navIgnore = c.navBlock = true; c.post = p; }
    // (over its top an unseen column up into the sky: nowhere to stand, and nothing in the way of a shot or a hook)
    const c = w.addCollider(x - r, h, z - r, x + r, 90, z + r, { noGrapple: true }); c.ghost = c.noFire = c.navIgnore = true; p.cap = c; c.post = p;
    w.addLight(x, h + 0.25, z, { flame: 2.6, intensity: 18, range: 18, prio: 1.3, color: T.col }); p.light = w.lightSources[w.lightSources.length - 1]; p.lit = [p.light.flame, p.light.intensity];
    return p;
  };
  const stands = (p) => p.st !== 'broken' && (p.tile.state === 'up' || p.tile.state === 'warn');
  // the cells it stands on, for what walks: shut while it is there
  function cells(w, p, shut) {
    if (!w.nb || !w.nf || (w.L || 1) !== 1) return;
    const W = w.Wn, free = []; w.nbk = w.nbk || new Uint8Array(w.nb.length);
    for (const c of p.cols) for (let z = Math.floor(c.z0) + w.zo; z <= Math.floor(c.z1 - 0.001) + w.zo; z++) for (let x = Math.floor(c.x0) + w.xo; x <= Math.floor(c.x1 - 0.001) + w.xo; x++) {
      const i = z * W + x; if (!(w.nf[i] > -1 && w.nf[i] < 1)) continue;
      w.nb[i] = w.nbk[i] = shut ? 1 : 0; if (!shut) free.push(i);
    }
    if (free.length && w.reachOpen) w.reachOpen(free);
  }
  function sync(w, p) {
    const on = stands(p), y = Math.max(0.05, p.h * p.k), full = on && p.k >= 1;
    for (const c of p.cols) { c.y1 = y; c.alive = on; } p.cap.y0 = y; p.cap.alive = on;
    p.light.flame = full ? p.lit[0] : 0; p.light.intensity = full ? p.lit[1] : 0;
    p.g.visible = p.st !== 'broken'; p.g.position.y = TOP - p.h * (1 - p.k) - (p.k < 1 ? 0.4 * (1 - p.k) : 0);
    if (on !== p.live) { p.live = on; cells(w, p, on); }
    // (one in the air where it comes up, or beside it as it grows: eased out of it)
    const P = G.player; if (on && P && !P.dead && P.pos.y < y && P.pos.y > -1.5 && Math.abs(P.pos.x - p.x) < p.r + 0.3 && Math.abs(P.pos.z - p.z) < p.r + 0.3) {
      let dx = P.pos.x - p.x, dz = P.pos.z - p.z; const d = Math.hypot(dx, dz), R = p.r + P.hw + 0.05;
      if (w.query(P.pos.x - P.hw + 0.06, P.pos.y + 0.3, P.pos.z - P.hw + 0.06, P.pos.x + P.hw - 0.06, P.pos.y + 1, P.pos.z + P.hw - 0.06).some((c) => c.post === p)) {
        if (d < 0.01) { dx = p.tile.cx - p.x; dz = p.tile.cz - p.z; } const l = Math.hypot(dx, dz) || 1; P.pos.x = p.x + dx / l * R * 1.15; P.pos.z = p.z + dz / l * R * 1.15;
      }
    }
  }
  const auth = () => !G.Duel || G.Duel.authority !== false;
  // nobody and nothing where it is to come up
  function clear(p) {
    const C = G.combat, BS = G.bosses, near = (q, r) => !!q && Math.hypot(q.x - p.x, q.z - p.z) < p.r + r;
    if (near(G.player.pos, 0.9)) return false;
    for (const e of G.enemies.list || []) if (e.alive && near(e.pos, (e.radius || 0.5) + 0.3)) return false;
    for (const b of BS.all ? BS.all() : []) if (b && !b.dead && near(b.pos, (BS.radiusOf ? BS.radiusOf(b) : 1.5) + 0.8)) return false;
    for (const k of ['allies', 'mines', 'decoys', 'walls']) for (const a of (C && C[k]) || []) if (near(a && (a.pos || a.p), 1)) return false;
    for (const m of (G.Engineer && G.Engineer.list) || []) if (near(m && m.pos, 1)) return false;
    return true;
  }
  const at = (p, y) => V(p.x, y, p.z);
  // broken by a body: quiet, for one who comes in and finds it so
  FF.crush = function (w, p, quiet) {
    if (p.st === 'broken') return false;
    const seen = stands(p) && !quiet; p.st = 'broken'; p.t = FF.BACK; p.k = 1; sync(w, p);
    if (!seen) return true;
    for (const y of [0.8, 2.6, 4.6, 6.4]) { G.fx.debris(at(p, y), w.mats.block, 7, 0.55, 6); G.fx.dust(at(p, y), V(0, 1, 0), 0x8a867e, 7); }
    G.fx.smoke(at(p, 1.2), 7, 2.4, 0x6a6660, 1.1, 1.5); G.fx.sparks(at(p, 6.6), V(0, 1, 0), 16, w.tier ? w.tier.num : 0xffc080, 7);
    if (G.sfx.breakObj) G.sfx.breakObj(at(p, 1.5), 'stone'); if (G.sfx.stoneGrind) G.sfx.stoneGrind(at(p, 1), 0.5);
    const P = G.player, d = Math.hypot(P.pos.x - p.x, P.pos.z - p.z); if (d < 26 && P.addShake) P.addShake(0.35 * (1 - d / 26));
    return true;
  };
  FF.raise = function (w, p) {
    if (p.st !== 'broken') return;
    if (!(p.tile.state === 'up' || p.tile.state === 'warn')) { p.st = 'up'; p.k = 1; sync(w, p); return; }
    p.st = 'rise'; p.k = 0.01; sync(w, p);
    if (G.sfx.stoneGrind) G.sfx.stoneGrind(at(p, 0.5), FF.UP); G.fx.dust(at(p, 0.2), V(0, 1, 0), 0x8a867e, 10);
  };
  // a guardian's body at p (its feet at y), r m round: what it touches goes
  FF.touch = function (w, pos, r, y) {
    if (!w || !w.posts || !auth()) return;
    for (const p of w.posts) if (stands(p) && (y || 0) < p.h * p.k - 0.5 && Math.hypot(pos.x - p.x, pos.z - p.z) < r + p.r) FF.crush(w, p);
  };
  FF.tick = function (w, dt, fight) {
    if (!w || !w.posts) return;
    for (const p of w.posts) {
      const ts = p.tile.state, here = ts === 'up' || ts === 'warn';
      if (!here) { if (p.st !== 'up') { p.st = 'up'; p.k = 1; } } // (its slab gone: it comes back whole with it)
      else if (p.st === 'broken') { p.t -= dt; if (p.t <= 0 && auth() && fight && clear(p)) FF.raise(w, p); }
      else if (p.st === 'rise') {
        p.k = Math.min(1, p.k + dt / FF.UP); if (Math.random() < dt * 20) G.fx.dust(V(p.x + U.rand(-1.4, 1.4), 0.15, p.z + U.rand(-1.4, 1.4)), V(0, 1, 0), 0x8a867e, 2);
        if (p.k >= 1) { p.st = 'up'; if (G.sfx.impact) G.sfx.impact(at(p, 0.5), 'stone'); if (G.sfx.fire) G.sfx.fire(at(p, p.h)); G.fx.flash(at(p, p.h + 0.4), w.tier ? w.tier.num : 0xffc080, 22, 0.35, 9); }
      }
      sync(w, p);
    }
  };
  // whole again at once (a fight begun anew, a bout between players)
  FF.mend = function (w) { for (const p of (w && w.posts) || []) { p.st = 'up'; p.k = 1; p.t = 0; sync(w, p); } };
  // for the others' pages: what broke (0) or rose (1) since it was last asked; those broken now; and the same done here
  FF.scan = function (w) { const o = []; for (const p of (w && w.posts) || []) { const s = p.st === 'broken' ? 0 : 1; if (s !== (p._ns === undefined ? 1 : p._ns)) o.push([p.i, s]); p._ns = s; } return o.length ? o : undefined; };
  FF.down = (w) => ((w && w.posts) || []).filter((p) => p.st === 'broken').map((p) => p.i);
  FF.apply = function (w, L, quiet) { for (const [i, s] of L || []) { const p = w && w.posts && w.posts[i]; if (!p) continue; if (s) FF.raise(w, p); else FF.crush(w, p, quiet); } };
})();
