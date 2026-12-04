'use strict';
// The armour workshop (防具工房; its room kind is still 'forge', levelgen.js LG.room): what stands in it and the master who keeps it.
//  - its furniture, shaped here and registered with gfx.js's furniture (G.GFX.PROP: made and kept by propGeo, set down in the world's
//    mesh by props.js P.put): the anvil on its block with a dishing stake and a swage block beside it, the hearth (a stone forge, its
//    hood and pipe, the great bellows on its frame), the armourer's bench and its board of tools, a grindstone, the slack tub, a
//    shelf of helms, a rack of sheet iron and shields, a heap of coal, and the stands of armour (a dummy on a post, dressed: a plate
//    harness, mail, a padded jack, a brigandine, a harness half fitted)
//  - FR.build(w, W, D, cz): sets it all down round the anvil. The anvil's colliders, where it is used from and where the master
//    stands are as they were. Nothing here draws on the level's dice: what varies goes by where a thing stands (props.js hsh)
//  - FR.keeper(): the master - the common figure (avatar.js) as a smith: shirt sleeves rolled, a leather apron, gauntlets, a beard,
//    a hammer and tongs; he looks at whoever comes near and turns the hammer in his hand now and then
//  - FR.strike(kind, root): the workshop's screen (forge.js) when a piece is re-rolled ('roll'), a candidate taken ('apply') or a
//    piece mended ('fix'): hammer blows and the hiss of the quench (audio.js A.forge), sparks over the piece, the piece glowing
//    white-hot and cooling, the panel jolting with each blow
(function () {
  const FR = (G.ForgeRoom = {});
  const HX = Math.PI / 2, TAU = Math.PI * 2;
  const GX = () => G.GFX, GEO = () => G.GFX.Geo;
  // a number from 0 to 1 by where a thing is and which of its kind (the same sum as props.js hsh)
  const hs = (a, b, k) => { const v = Math.sin(a * 12.9898 + b * 78.233 + (k || 0) * 37.719) * 43758.5453; return v - Math.floor(v); };

  // ---------------- the shaping tools (as gfx.js's own, which are private to it) ----------------
  // the texture laid on by position, from the side each face looks to
  function boxUV(g, k) {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i) * k, y = p.getY(i) * k, z = p.getZ(i) * k;
      if (ax >= ay && ax >= az) uv.setXY(i, z, y); else if (ay >= az) uv.setXY(i, x, z); else uv.setXY(i, x, y);
    }
    return g;
  }
  const part = (m, list, k, tint) => ({ g: boxUV(GEO().merge(Array.isArray(list) ? list : [list]), k || 1), m, tint: tint || null });
  const cbx = (w, h, d, r, x, y, z, rot) => GEO().xf(GX().makeCbox(w, h, d, r), [x, y, z], rot);
  const rbx = (w, h, d, r, x, y, z, rot) => GEO().xf(GX().makeRbox(w, h, d, r, 1), [x, y, z], rot);
  // a turned profile, its faces turned outward whichever way its points run (by the sign of the area it closes with the axis)
  const LA = (pts, seg) => { let a = 0; const q = pts.concat([[0, pts[pts.length - 1][1]], [0, pts[0][1]]]); for (let i = 0; i < q.length; i++) { const p = q[i], n = q[(i + 1) % q.length]; a += p[0] * n[1] - n[0] * p[1]; } return GEO().lathe(a < 0 ? pts.slice().reverse() : pts, seg); };
  const hl = (pts, sx, sz, seg) => { const g = LA(pts, seg || 16); g.scale(sx === undefined ? 1 : sx, 1, sz === undefined ? 1 : sz); g.computeVertexNormals(); return g; };
  const ball = (r, at, s, ws, hs2) => { const g = new THREE.SphereGeometry(r, ws || 10, hs2 || 7); if (s) g.scale(s[0], s[1], s[2]); g.translate(at[0], at[1], at[2]); return g; };
  const rod = (a, b, r, seg, r2) => GEO().rod(a, b, r, seg || 6, r2);
  const torus = (R, t, at, rot, rs, ts, arc) => GEO().xf(new THREE.TorusGeometry(R, t, rs || 5, ts || 16, arc || TAU), at, rot);
  const xf = (g, p, r, s) => GEO().xf(g, p, r, s);
  // an outline (pairs) pushed out to a depth along z about z = 0, its edges chamfered
  const ext = (pts, depth, bevel, holes) => {
    const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    if (holes) for (const h of holes) sh.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
    bevel = Math.max(0, Math.min(bevel === undefined ? 0.0015 : bevel, depth / 2 - 1e-5));
    const g = new THREE.ExtrudeGeometry(sh, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 8, steps: 1 });
    g.translate(0, 0, -(depth - bevel * 2) / 2); return g;
  };
  const circ = (cx, cy, r, n) => { const p = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return p; };
  // a round bar through points (a strap, a chain's run, a handle), its radius rf (a number, or by how far along: 0..1)
  const tube = (pts, rf, seg, sm) => {
    const V3 = THREE.Vector3;
    const P = sm === false ? pts.map((p) => new V3(p[0], p[1], p[2])) : new THREE.CatmullRomCurve3(pts.map((p) => new V3(p[0], p[1], p[2]))).getPoints(sm || pts.length * 4);
    const n = P.length, sg = seg || 8, pos = [], idx = [], t = new V3(), b = new V3(), nn = new V3(); let pb = null;
    for (let i = 0; i < n; i++) {
      t.copy(P[Math.min(i + 1, n - 1)]).sub(P[Math.max(i - 1, 0)]).normalize();
      if (!pb) pb = Math.abs(t.x) < 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0);
      b.copy(pb).addScaledVector(t, -pb.dot(t)).normalize(); pb.copy(b); nn.crossVectors(t, b);
      const r = typeof rf === 'function' ? rf(i / (n - 1)) : rf;
      for (let k = 0; k < sg; k++) { const a = k / sg * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r; pos.push(P[i].x + b.x * c + nn.x * s, P[i].y + b.y * c + nn.y * s, P[i].z + b.z * c + nn.z * s); }
    }
    for (let i = 0; i + 1 < n; i++) for (let k = 0; k < sg; k++) { const a = i * sg + k, a2 = i * sg + (k + 1) % sg, c = a + sg, c2 = a2 + sg; idx.push(a, a2, c, a2, c2, c); }
    const c0 = pos.length / 3; pos.push(P[0].x, P[0].y, P[0].z, P[n - 1].x, P[n - 1].y, P[n - 1].z);
    for (let k = 0; k < sg; k++) { idx.push(c0, (k + 1) % sg, k); idx.push(c0 + 1, (n - 1) * sg + k, (n - 1) * sg + (k + 1) % sg); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  // a sheet from y0 up to y1: its half-width wf(v) and where it lies zf(x, v, u) (v: 0 at the foot, 1 at the top; u: -1..1 across);
  // drop(u): how much higher its foot is across it; th: a thickness (a back and a rim). It looks to +z
  const sheet = (y0, y1, wf, zf, ny, nx, th, drop) => {
    const pos = [], idx = [], row = nx + 1;
    const lay = (dz) => { for (let j = 0; j <= ny; j++) { const v = j / ny, w = Math.max(wf(v), 0.0004); for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, x = u * w; pos.push(x, y0 + (y1 - y0) * v + (drop ? drop(u) * (1 - v) * (1 - v) : 0), zf(x, v, u) + dz); } } };
    lay(0);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * row + i, b = a + 1, c = a + row, d = c + 1; idx.push(a, b, d, a, d, c); }
    if (th) {
      const o = pos.length / 3; lay(-th);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = o + j * row + i, b = a + 1, c = a + row, d = c + 1; idx.push(a, d, b, a, c, d); }
      const B = []; for (let i = 0; i <= nx; i++) B.push(i); for (let j = 1; j <= ny; j++) B.push(j * row + nx); for (let i = nx - 1; i >= 0; i--) B.push(ny * row + i); for (let j = ny - 1; j >= 1; j--) B.push(j * row);
      for (let k = 0; k < B.length; k++) { const a = B[k], b = B[(k + 1) % B.length]; idx.push(a, o + a, b, b, o + a, o + b); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  // a ring of a turned profile, open (no caps): [radius, height] pairs, its radius pushed in and out by rf(angle, height) (folds, staves)
  const lathe2 = (pts, seg, rf, sx, sz) => {
    const g = LA(pts, seg), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < 1e-4) continue; const a = Math.atan2(z, x), k = rf ? rf(a, y, r) : 1; p.setXYZ(i, x * k * (sx || 1), y, z * k * (sz || 1)); }
    g.computeVertexNormals(); return g;
  };

  // the materials, as the world's (textures.js) and the tints they are worn with
  const T = {
    steel: [2.15, 2.15, 2.25], worn: [1.6, 1.57, 1.56], black: [0.42, 0.4, 0.39], soot: [0.3, 0.29, 0.28], mail: [1.55, 1.53, 1.56],
    hide: [0.62, 0.46, 0.34], hideD: [0.42, 0.3, 0.22], oxblood: [0.58, 0.3, 0.22], linen: [0.56, 0.46, 0.31], oak: [1, 1, 1], oakL: [1.25, 1.12, 0.96],
    oakD: [0.72, 0.66, 0.6], brass: [0.72, 0.64, 0.5], sand: [1.18, 1.02, 0.78],
  };

  // ---------------- small things of the trade ----------------
  // a hammer up the y axis from the end of its haft (L long), the head across x at the top: 'cross' a cross-peen, 'ball' a ball-peen,
  // 'plan' a planishing hammer (two round faces, one domed), 'raise' a raising hammer (long, both ends rounded wedges)
  function hammer(kind, L) {
    L = L || 0.36;
    const wood = [tube([[0, 0, 0], [0.002, L * 0.45, 0.001], [0, L, 0]], (t) => 0.0135 - 0.003 * Math.sin(t * Math.PI) + (t > 0.95 ? 0.002 : 0), 7, 10)], iron = [];
    if (kind === 'raise') { iron.push(xf(hl([[0.0005, -0.085], [0.012, -0.083], [0.02, -0.06], [0.021, 0.06], [0.012, 0.083], [0.0005, 0.085]], 1.3, 1, 10), [0, L + 0.004, 0], [0, 0, HX])); }
    else if (kind === 'plan') { iron.push(xf(hl([[0.0005, -0.07], [0.019, -0.068], [0.021, -0.06], [0.017, -0.02], [0.017, 0.03], [0.022, 0.06], [0.02, 0.07], [0.0005, 0.074]], 1, 1, 12), [0, L + 0.004, 0], [0, 0, HX])); }
    else {
      iron.push(cbx(0.06, 0.034, 0.034, 0.004, -0.02, L + 0.004, 0), xf(hl([[0.0005, 0], [0.017, 0], [0.019, 0.01], [0.019, 0.03], [0.016, 0.04], [0.0005, 0.041]], 1, 1, 10), [-0.05, L + 0.004, 0], [0, 0, HX]));
      if (kind === 'ball') iron.push(ball(0.018, [0.035, L + 0.004, 0]), cbx(0.02, 0.022, 0.022, 0.003, 0.018, L + 0.004, 0));
      else iron.push(xf(ext([[0, -0.017], [0.045, -0.004], [0.047, 0.004], [0, 0.017]], 0.034, 0.002), [0.01, L + 0.004, 0]));
    }
    iron.push(cbx(0.006, 0.02, 0.03, 0.001, 0, L + 0.02, 0));   // (the wedge in the eye)
    return { wood, iron };
  }
  // tongs up the y axis from the ends of the reins (L long), the jaws at the top holding toward +x
  function tongs(L, open) {
    L = L || 0.48; open = open || 0.02;
    const iron = [];
    for (const s of [-1, 1]) iron.push(tube([[s * 0.012, 0, 0], [s * 0.018, L * 0.5, 0.003 * s], [s * (0.008 + open * 0.3), L * 0.8, 0], [s * open * 0.4, L * 0.86, 0], [s * (open + 0.01), L * 0.94, 0], [s * open * 0.7 + 0.025, L, 0]], (t) => 0.0065 - t * 0.002, 6, 18));
    iron.push(ball(0.011, [0, L * 0.84, 0], [1, 1, 0.7], 8, 6));
    return iron;
  }
  // shears for sheet: two short blades and two bow handles, lying flat (in the xz plane), the blades toward +x
  function shears() {
    const iron = [];
    for (const s of [-1, 1]) {
      iron.push(xf(ext([[0, 0], [0.12, 0.004 * s], [0.13, 0.012 * s], [0.0, 0.022 * s]], 0.004, 0.0008), [0.0, 0, 0], [HX, 0, 0]));
      iron.push(tube([[0, 0, 0.004 * s], [-0.06, 0.004, 0.02 * s], [-0.16, 0.002, 0.03 * s], [-0.2, 0, 0.022 * s]], 0.0055, 5, 10));
    }
    iron.push(ball(0.007, [0, 0.004, 0], [1, 0.6, 1], 8, 5));
    return iron;
  }
  // a file: a flat tang, a ferrule and a handle (the handle along -x), the blade along +x
  const file = () => ({ iron: [cbx(0.22, 0.005, 0.018, 0.001, 0.12, 0, 0), cbx(0.03, 0.004, 0.006, 0.001, 0.005, 0, 0)], wood: [xf(hl([[0.0005, 0], [0.011, 0.002], [0.014, 0.05], [0.012, 0.095], [0.0005, 0.1]], 1, 1, 8), [-0.005, 0, 0], [0, 0, HX])] });

  // ---------------- armour (sheet steel, mail, padding), for the stands, the bench and the shelf ----------------
  // the dummy a harness is fitted on: the waist at y 1.0 (the stand's), the shoulders at 1.45, the neck at 1.55
  // the breastplate: a keeled shell from the waist (1.02) to the neck, its armholes cut away, curving round the trunk; side = -1 for
  // the backplate (flatter, turned about); worn: a little wear (the tint is the caller's)
  function breast(side, y0, y1, k) {
    y0 = y0 === undefined ? 1.02 : y0; y1 = y1 === undefined ? 1.47 : y1; k = k || 1;
    const back = side < 0;
    const wf = (v) => (v < 0.6 ? 0.155 + 0.05 * Math.sin(v / 0.6 * HX) : 0.205 - (v - 0.6) / 0.4 * 0.075) * k;
    const base = (v) => (back ? 0.12 + 0.02 * Math.sin(v * Math.PI) : 0.135 + 0.045 * Math.sin(Math.min(1, v / 0.62) * HX) - (v > 0.62 ? (v - 0.62) * 0.11 : 0)) * k;
    const zf = (x, v) => { const R = wf(v) * 1.1, q = Math.max(0, 1 - (x / R) * (x / R)); return base(v) * Math.sqrt(q) + (back ? 0 : 0.011 * Math.max(0, 1 - Math.abs(x) / 0.05) * Math.min(1, v * 2)); };
    const g = sheet(y0, y1, wf, zf, 12, 14, 0.007, (u) => -0.012 * (1 - u * u));
    if (back) g.rotateY(Math.PI);
    return g;
  }
  // a band of plate (a lame of a fauld or a gorget): a short sheet about the trunk at y, h high, flaring out to the foot by fl
  function lame(y, h, w, z, fl, side) {
    const zf = (x, v) => { const R = w * 1.1, q = Math.max(0, 1 - (x / R) * (x / R)); return (z + (1 - v) * fl) * Math.sqrt(q); };
    const g = sheet(y - h / 2, y + h / 2, () => w, zf, 2, 12, 0.006);
    if (side < 0) g.rotateY(Math.PI);
    return g;
  }
  // a pauldron: a dome over the shoulder and three lames down from it, about the shoulder (s: -1 / 1); its rivets apart
  function pauldron(s, at) {
    const out = [], riv = [];
    const tilt = [0, 0, -s * 0.55];
    out.push(xf(hl([[0.0005, 0.085], [0.05, 0.08], [0.09, 0.055], [0.112, 0.02], [0.118, -0.005], [0.112, -0.008]], 1, 0.92, 18), at, tilt));
    for (let i = 0; i < 3; i++) {
      const y = -0.01 - i * 0.034, r = 0.118 + i * 0.006;
      out.push(xf(hl([[r - 0.006, y + 0.006], [r, y + 0.004], [r + 0.008, y - 0.03], [r + 0.002, y - 0.034]], 1, 0.92, 18), at, tilt));
      for (const a of [0.4, HX, Math.PI - 0.4]) riv.push(xf(ball(0.006, [Math.cos(a) * (r + 0.004), y - 0.012, Math.sin(a) * (r + 0.004) * 0.92], null, 6, 4), at, tilt));
    }
    return { plate: out, riv };
  }
  // the gorget: two collars of plate about the neck
  const gorget = (y) => [hl([[0.085, y + 0.07], [0.092, y + 0.06], [0.12, y + 0.03], [0.15, y + 0.005], [0.16, y - 0.004], [0.148, y - 0.006]], 1, 0.82, 22),
    hl([[0.078, y + 0.1], [0.082, y + 0.098], [0.09, y + 0.07], [0.088, y + 0.064]], 1, 0.85, 20)];
  // helms made here (the great helm and the kettle hat are gfx.js's foeGear): a sallet (a round skull drawn out behind into a tail, a
  // slit for the eyes), a bascinet (drawn up to a point behind, a curtain of mail), a barbute (closed to the neck, a T cut in its face).
  // Each about the head's middle at the origin (the rim near y 0), looking to +z
  function helm(kind) {
    const steel = [], dark = [], mail = [], brass = [];
    if (kind === 'sallet') {
      const g = LA([[0.0005, 0.2], [0.06, 0.196], [0.105, 0.17], [0.135, 0.12], [0.148, 0.06], [0.152, 0.0], [0.153, -0.04]], 26);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const bk = Math.max(0, -z / 0.153), lo = Math.max(0, (0.06 - y) / 0.1); z -= bk * bk * lo * 0.13; y -= bk * lo * 0.05; z *= 1.08; p.setXYZ(i, x, y, z); }
      g.computeVertexNormals(); steel.push(g);
      dark.push(cbx(0.19, 0.012, 0.03, 0.003, 0, 0.035, 0.155, [0.1, 0, 0]));
      steel.push(torus(0.15, 0.004, [0, 0.12, 0], [HX, 0, 0], 4, 26, Math.PI).rotateY(Math.PI / 2 - Math.PI / 2));
      for (const a of [-1.1, -0.6, 0.6, 1.1]) brass.push(ball(0.006, [Math.sin(a) * 0.15, 0.0, Math.cos(a) * 0.162], null, 6, 4));
    } else if (kind === 'bascinet') {
      const g = LA([[0.0005, 0.29], [0.025, 0.275], [0.07, 0.21], [0.115, 0.13], [0.142, 0.05], [0.15, -0.02], [0.152, -0.06]], 24);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const up = Math.max(0, (y - 0.1) / 0.19); p.setXYZ(i, x, y, z * 1.1 - up * up * 0.06); }
      g.computeVertexNormals(); steel.push(g);
      mail.push(hl([[0.15, -0.04], [0.165, -0.1], [0.2, -0.16], [0.245, -0.2], [0.23, -0.21], [0.19, -0.17], [0.15, -0.1], [0.14, -0.045]], 1, 1.06, 22));
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; brass.push(ball(0.007, [Math.cos(a) * 0.153, -0.045, Math.sin(a) * 0.153 * 1.1], null, 6, 4)); }
      dark.push(cbx(0.2, 0.04, 0.02, 0.008, 0, 0.0, 0.16));   // (the face left open, its shadow)
    } else {   // barbute
      steel.push(hl([[0.0005, 0.21], [0.06, 0.205], [0.11, 0.175], [0.14, 0.12], [0.152, 0.04], [0.15, -0.05], [0.14, -0.13], [0.128, -0.18], [0.122, -0.19]], 1, 1.1, 26));
      dark.push(cbx(0.034, 0.17, 0.02, 0.004, 0, -0.07, 0.165), cbx(0.17, 0.034, 0.02, 0.004, 0, 0.035, 0.16, [0.12, 0, 0]));
      steel.push(cbx(0.012, 0.18, 0.012, 0.004, 0, 0.12, 0.0, [0, 0, 0]).translate(0, 0.0, 0.0).rotateX(0).translate(0, 0, 0));
    }
    return { steel, dark, mail, brass };
  }
  // the parts of gfx.js's own gear (a great helm, a kettle hat, a kite shield) copied into world materials: steel bright, the trim old
  // brass, mail dull iron, hide, paint on wood
  const GEARM = { steel: ['iron', T.steel], iron: ['iron', T.worn], trim: ['brass', T.brass], dark: ['dark', null], mail: ['iron', T.mail], leather: ['woodDark', T.hide], wood: ['woodDark', null], paint: ['woodDark', [0.62, 0.26, 0.2]], blade: ['iron', T.steel] };
  function gearInto(out, name, p, r, s) {
    const parts = GX().foeGear ? GX().foeGear(name) : null; if (!parts) return;
    for (const q of parts) { const g = q.g.clone(); if (q.at) g.translate(q.at[0], q.at[1], q.at[2]); xf(g, p, r, s); const k = GEARM[q.m] || ['iron', T.worn]; const key = k[0] + '|' + (k[1] || ''); (out[key] = out[key] || { m: k[0], tint: k[1], list: [] }).list.push(g); }
  }
  const bucket = (out, m, tint, list) => { const key = m + '|' + (tint || ''); (out[key] = out[key] || { m, tint, list: [] }).list.push(...list); };
  const flush = (out, k) => Object.values(out).filter((o) => o.list.length).map((o) => part(o.m, o.list, k || 2, o.tint));

  // ---------------- the props ----------------
  const PROP = {};
  // the anvil: a London pattern of some 150 kg, cast in one - a foot arched on each side, the waist, the body with its hardened face,
  // the heel over the hardy hole and the pritchel hole, the step and the horn. Its foot at the origin, the horn to +x, 0.38 high
  PROP.fg_anvil = () => {
    const S = GX().S, sm = S.smin;
    const fn = (x, y, z) => {
      let d = S.box(x, y, z, -0.04, 0.045, 0, 0.215, 0.045, 0.155, 0.014);
      d = S.cut(d, S.cap(x, y, z, -0.04, -0.045, -0.4, -0.04, -0.045, 0.4, 0.1), 0.02);           // the arch under each long side
      d = S.cut(d, S.cap(x, y, z, -0.4, -0.05, 0, 0.4, -0.05, 0, 0.085), 0.02);                    // and under each end
      d = sm(d, S.box(x, y, z, -0.045, 0.165, 0, 0.115, 0.075, 0.07, 0.025), 0.06);                  // the waist
      d = sm(d, S.box(x, y, z, -0.06, 0.312, 0, 0.21, 0.068, 0.066, 0.008), 0.05);                   // the body under the face
      d = sm(d, S.box(x, y, z, -0.325, 0.343, 0, 0.085, 0.037, 0.052, 0.006), 0.025);                // the heel
      d = sm(d, S.cone(x, y, z, -0.27, 0.27, 0, -0.39, 0.32, 0, 0.03, 0.02), 0.04);                  // under the heel, drawn back
      d = sm(d, S.box(x, y, z, 0.185, 0.325, 0, 0.045, 0.033, 0.055, 0.005), 0.012);                 // the step
      d = sm(d, S.cone(x, y, z, 0.2, 0.318, 0, 0.5, 0.302, 0, 0.06, 0.007), 0.018);                  // the horn
      d = sm(d, S.cone(x, y, z, 0.12, 0.255, 0, 0.33, 0.29, 0, 0.05, 0.016), 0.05);                  // its throat
      d = S.cut(d, S.box(x, y, z, -0.335, 0.36, 0, 0.013, 0.06, 0.013, 0.001), 0.002);               // the hardy hole
      d = S.cut(d, S.cap(x, y, z, -0.27, 0.26, 0, -0.27, 0.42, 0, 0.0085), 0.002);                    // the pritchel hole
      return d + Math.sin(x * 61 + z * 17) * Math.sin(y * 53) * 0.0012;                              // (the casting's skin)
    };
    const body = S.mesh(fn, [-0.43, -0.004, -0.17], [0.52, 0.392, 0.17], 0.0085);
    // the face: a plate of hardened steel welded on, worn bright, its edges a little broken
    const face = ext([[-0.405, -0.0495], [0.142, -0.064], [0.142, 0.064], [-0.405, 0.0495]], 0.007, 0.0015, [[[-0.348, -0.013], [-0.322, -0.013], [-0.322, 0.013], [-0.348, 0.013]], circ(-0.27, 0, 0.009, 10)]);
    face.rotateX(-HX); face.translate(0, 0.381, 0);
    return [part('iron', body, 3, [0.62, 0.64, 0.7]), part('iron', face, 4, [2.1, 2.08, 2.06])];
  };
  // the anvil's block: a length of oak trunk 0.62 high, its bark furrowed, two iron bands, four staples over the anvil's feet
  PROP.fg_block = () => {
    const g = lathe2([[0.0005, 0], [0.38, 0], [0.375, 0.025], [0.35, 0.08], [0.335, 0.2], [0.33, 0.45], [0.326, 0.59], [0.318, 0.612], [0.31, 0.62]], 28,
      (a, y) => 1 + 0.028 * Math.sin(a * 7 + 1) + 0.016 * Math.sin(a * 13 + y * 5) - 0.03 * Math.pow(Math.abs(Math.sin(a * 11 + Math.sin(y * 7) * 0.6)), 6) + (y < 0.06 ? 0.05 * Math.pow(Math.abs(Math.sin(a * 2.5 + 0.7)), 3) * (1 - y / 0.06) : 0));
    const top = new THREE.CircleGeometry(0.31, 28); top.rotateX(-HX); top.translate(0, 0.62, 0);
    const rings = []; for (const [r, k] of [[0.07, 1], [0.13, 2], [0.19, 3], [0.245, 4], [0.285, 5]]) rings.push(torus(r + hs(r, k, 1) * 0.01, 0.0025, [0.01 * k * 0.3, 0.6205, 0], [HX, 0, 0], 3, 30));
    const cr = []; cr.push(cbx(0.2, 0.004, 0.006, 0.001, 0.15, 0.621, 0.02, [0, 0.3, 0]), cbx(0.1, 0.004, 0.005, 0.001, -0.2, 0.621, -0.05, [0, -0.5, 0]));
    const iron = [];
    for (const y of [0.1, 0.5]) iron.push(LA([[0.337, y - 0.025], [0.343, y - 0.02], [0.343, y + 0.02], [0.337, y + 0.025]], 28));
    for (const [x, z] of [[-0.2, -0.13], [-0.2, 0.13], [0.12, -0.13], [0.12, 0.13]]) iron.push(tube([[x - 0.02, 0.6, z], [x - 0.02, 0.64, z], [x + 0.02, 0.64, z], [x + 0.02, 0.6, z]], 0.006, 5, false));
    return [part('woodDark', g, 3, T.oakD), part('woodDark', top, 3, [1.1, 0.95, 0.78]), part('woodDark', rings.concat(cr), 4, [0.55, 0.45, 0.36]), part('iron', iron, 3, T.black)];
  };
  // a dishing stake on its own small block: a mushroom of steel on a stem driven into the wood
  PROP.fg_stake = () => {
    const g = lathe2([[0.0005, 0], [0.23, 0], [0.225, 0.03], [0.21, 0.1], [0.205, 0.55], [0.2, 0.655], [0.19, 0.665]], 22, (a, y) => 1 + 0.03 * Math.sin(a * 6 + 2) - 0.03 * Math.pow(Math.abs(Math.sin(a * 9 + y * 4)), 6));
    const top = new THREE.CircleGeometry(0.19, 22); top.rotateX(-HX); top.translate(0, 0.665, 0);
    const st = [hl([[0.0005, 0.64], [0.03, 0.64], [0.026, 0.71], [0.04, 0.73], [0.085, 0.748], [0.1, 0.775], [0.095, 0.805], [0.06, 0.83], [0.0005, 0.838]], 1, 1, 20)];
    return [part('woodDark', g, 3, [0.8, 0.7, 0.62]), part('woodDark', top, 3, [1.05, 0.9, 0.74]), part('iron', st, 4, [1.25, 1.24, 1.22])];
  };
  // a swage block of cast iron on its stand: grooves of many sizes along its edges, holes through it; the stand four legs of bar
  PROP.fg_swage = () => {
    const out = [], s = 0.17, notch = [];
    const pts = [];
    const side = (ax, ay, bx, by, cuts) => { pts.push([ax, ay]); for (const [t, r] of cuts) { const mx = ax + (bx - ax) * t, my = ay + (by - ay) * t, dx = (bx - ax), dy = (by - ay), L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = uy, ny = -ux; for (let i = 0; i <= 6; i++) { const a = Math.PI * i / 6; pts.push([mx - ux * r * Math.cos(a) - nx * r * Math.sin(a) * 0.9, my - uy * r * Math.cos(a) - ny * r * Math.sin(a) * 0.9]); } } };
    side(-s, -s, s, -s, [[0.2, 0.012], [0.45, 0.02], [0.75, 0.03]]); side(s, -s, s, s, [[0.3, 0.016], [0.7, 0.024]]);
    side(s, s, -s, s, [[0.25, 0.035], [0.65, 0.01], [0.85, 0.014]]); side(-s, s, -s, -s, [[0.35, 0.028], [0.7, 0.018]]);
    const holes = [circ(-0.07, -0.06, 0.022, 12), circ(0.05, -0.07, 0.014, 10), circ(0.06, 0.05, 0.03, 14), circ(-0.06, 0.07, 0.01, 8), [[-0.01, -0.01], [0.02, -0.01], [0.02, 0.02], [-0.01, 0.02]]];
    const blk = ext(pts, 0.1, 0.004, holes); blk.rotateX(-HX); blk.translate(0, 0.66, 0);
    out.push(part('iron', blk, 3, [0.62, 0.6, 0.58]));
    const legs = [];
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) legs.push(tube([[sx * 0.15, 0.6, sz * 0.15], [sx * 0.19, 0.3, sz * 0.19], [sx * 0.24, 0.01, sz * 0.24]], 0.016, 6, 8), ball(0.022, [sx * 0.24, 0.012, sz * 0.24], [1.3, 0.5, 1.3], 8, 4));
    legs.push(cbx(0.36, 0.03, 0.36, 0.006, 0, 0.6, 0), LA([[0.215, 0.29], [0.222, 0.3], [0.222, 0.32], [0.215, 0.33]], 4).rotateY(Math.PI / 4));
    out.push(part('iron', legs, 3, T.black));
    return out;
  };
  // the work on the anvil: a breastplate half raised, lying on the face; the hammer laid across the heel; tongs holding a lame hot from
  // the fire over the horn (the lame glows)
  PROP.fg_anvilwork = () => {
    const o = {};
    const bp = breast(1, 0, 0.36, 0.8); bp.translate(0, 0, 0); bp.rotateX(-HX + 0.2); bp.rotateY(0.3); bp.translate(-0.12, 0.386, 0.03);
    bucket(o, 'iron', T.worn, [bp]);
    const h = hammer('cross', 0.36); const hg = (g) => xf(g, [-0.36, 0.392, -0.12], [HX, 0, -1.35]);
    bucket(o, 'woodDark', T.oakL, h.wood.map(hg)); bucket(o, 'iron', T.black, h.iron.map(hg));
    const tg = tongs(0.5, 0.012).map((g) => xf(g, [0.62, 0.28, 0.1], [0.12, 0.5, HX + 0.35]));
    bucket(o, 'iron', T.soot, tg);
    const hot = lame(0, 0.05, 0.08, 0.04, 0.006, 1); xf(hot, [0.3, 0.33, 0.05], [-HX + 0.25, 0.4, 0]);
    bucket(o, 'lava', null, [hot]);
    return flush(o, 3);
  };
  // the slack tub: half a barrel of staves and hoops, water in it to the brim's hand, a pair of tongs left standing in it
  PROP.fg_tub = () => {
    const st = lathe2([[0.0005, 0.0], [0.3, 0.0], [0.31, 0.01], [0.33, 0.2], [0.34, 0.4], [0.345, 0.56], [0.322, 0.56], [0.318, 0.42], [0.3, 0.06], [0.0005, 0.06]], 30,
      (a, y, r) => 1 + 0.008 * Math.abs(Math.sin(a * 9)) - 0.012 * Math.pow(Math.abs(Math.sin(a * 9)), 18) + (y > 0.55 && r > 0.33 ? 0.006 * Math.sin(a * 9 + 1) : 0));
    const iron = [];
    for (const y of [0.1, 0.44]) { const r = 0.33 + (y - 0.2) * 0.05 + 0.003; iron.push(LA([[r, y - 0.022], [r + 0.005, y - 0.017], [r + 0.005, y + 0.017], [r, y + 0.022]], 30)); }
    const water = new THREE.CircleGeometry(0.322, 26); water.rotateX(-HX); water.translate(0, 0.49, 0);
    const tg = tongs(0.55, 0.01).map((g) => xf(g, [0.12, 0.1, -0.05], [0.0, 0.8, -0.22]));
    return [part('woodDark', st, 2.5, [0.62, 0.55, 0.48]), part('iron', iron, 3, T.black), part('water', water, 1), part('iron', tg, 3, T.soot)];
  };

  // the hearth: a stone forge 2.4 wide and 1.5 deep (the front to +z), its top 0.82 high; a bed of coals sunk in it, burning in the
  // middle; a low back wall with a cast fireback; a hood of sheet iron on four angle-iron legs, a pipe from it up to 5 m, banded, its
  // rain cap; the bellows' pipe coming in through the west side
  function masonry(out, o) {
    // o: { ax: 'x' | 'z' (the run's direction), a0, a1, y0, y1, c (the face's plane), sgn (which way it looks), dep, key, soot(x, y, z) }
    let y = o.y0, row = 0;
    while (y < o.y1 - 0.03) {
      const h = Math.min(o.y1 - y, 0.15 + 0.08 * hs(row, o.key, 1));
      let a = o.a0 - (row % 2 ? 0.1 + 0.12 * hs(row, o.key, 2) : 0.02 * hs(row, o.key, 7)), k = 0;
      while (a < o.a1 - 0.02) {
        const len = 0.22 + 0.3 * hs(row, k, o.key + 3), b = Math.min(o.a1, a + len), aa = Math.max(o.a0, a), L = b - aa;
        if (L > 0.06) {
          const out1 = (hs(row, k, o.key + 5) - 0.5) * 0.018, mid = (aa + b) / 2, cy = y + h / 2, d = o.dep, cn = o.c - o.sgn * (d / 2) + o.sgn * out1, r = 0.018 + 0.016 * hs(k, row, o.key + 9);
          const rot = [(hs(k, row, o.key + 11) - 0.5) * 0.03, (hs(k, row, o.key + 13) - 0.5) * 0.04, (hs(k, row, o.key + 15) - 0.5) * 0.03];
          const g = o.ax === 'x' ? cbx(L - 0.016, h - 0.016, d, r, mid, cy, cn, rot) : cbx(d, h - 0.016, L - 0.016, r, cn, cy, mid, rot);
          const v = 0.7 + 0.32 * hs(k + row * 3, o.key, 17), px = o.ax === 'x' ? mid : o.c, pz = o.ax === 'x' ? o.c : mid, sk = o.soot ? Math.min(1, Math.max(0, o.soot(px, cy, pz))) : 0;
          out.push(part(o.mk || 'block', g, 1.6, [v * (1 - 0.78 * sk), v * 0.97 * (1 - 0.8 * sk), v * 0.92 * (1 - 0.82 * sk)]));
        }
        a = b; k++;
      }
      y += h; row++;
    }
  }
  PROP.fg_hearth = () => {
    const out = [];
    const HW = 1.2, HD = 0.75, TOP = 0.78;
    const sootBase = (x, y, z) => (y > 0.55 ? (y - 0.55) / 0.3 : 0) * 0.35 * Math.max(0, 1 - Math.abs(x) / 1.4);
    // the base: four faces of coursed rubble round a core of mortar
    masonry(out, { ax: 'x', a0: -HW, a1: HW, y0: 0, y1: TOP, c: HD, sgn: 1, dep: 0.24, key: 1, soot: sootBase });
    masonry(out, { ax: 'x', a0: -HW, a1: HW, y0: 0, y1: TOP, c: -HD, sgn: -1, dep: 0.24, key: 2 });
    masonry(out, { ax: 'z', a0: -HD + 0.2, a1: HD - 0.2, y0: 0, y1: TOP, c: -HW, sgn: -1, dep: 0.24, key: 3, soot: sootBase });
    masonry(out, { ax: 'z', a0: -HD + 0.2, a1: HD - 0.2, y0: 0, y1: TOP, c: HW, sgn: 1, dep: 0.24, key: 4, soot: sootBase });
    out.push(part('block', cbx(2 * HW - 0.03, TOP - 0.02, 2 * HD - 0.03, 0.01, 0, TOP / 2, 0), 1.6, [0.4, 0.38, 0.35]));
    // the coping: worn slabs round the bed, the front ones standing out a little; the back wall over the back of it
    const slab = (x0, x1, z0, z1, k) => { const t = 0.07 + 0.015 * hs(x0, z0, k), v = 0.66 + 0.25 * hs(z0, x0, k + 1), sk = 0.45 + 0.3 * hs(x1, z1, k); out.push(part('block', cbx(x1 - x0 - 0.012, t, z1 - z0 - 0.012, 0.02, (x0 + x1) / 2, TOP + t / 2 - 0.01, (z0 + z1) / 2, [(hs(k, x0, 3) - 0.5) * 0.02, 0, (hs(k, z0, 4) - 0.5) * 0.02]), 1.4, [v * (1 - 0.6 * sk), v * 0.96 * (1 - 0.62 * sk), v * 0.9 * (1 - 0.64 * sk)])); };
    slab(-HW - 0.03, -0.35, 0.42, HD + 0.04, 21); slab(-0.35, 0.42, 0.42, HD + 0.04, 22); slab(0.42, HW + 0.03, 0.42, HD + 0.04, 23);
    slab(-HW - 0.03, -0.9, -0.45, 0.42, 24); slab(0.9, HW + 0.03, -0.45, 0.0, 25); slab(0.9, HW + 0.03, 0.0, 0.42, 26);
    // the back wall: a breast of stone behind the fire, its face black with soot; a fireback of cast iron set in it
    const sootWall = (x, y) => Math.max(0, 1 - Math.abs(x) / 1.1) * Math.max(0.2, 1 - (y - TOP) / 1.0);
    masonry(out, { ax: 'x', a0: -HW, a1: HW, y0: TOP, y1: 1.5, c: -0.45, sgn: 1, dep: 0.3, key: 5, soot: (x, y) => 0.4 + 0.6 * sootWall(x, y) });
    masonry(out, { ax: 'x', a0: -HW, a1: HW, y0: TOP, y1: 1.5, c: -HD, sgn: -1, dep: 0.26, key: 6 });
    for (const sx of [-1, 1]) masonry(out, { ax: 'z', a0: -HD, a1: -0.45, y0: TOP, y1: 1.5, c: sx * HW, sgn: sx, dep: 0.2, key: 7 + sx, soot: () => 0.25 });
    out.push(part('block', cbx(2 * HW + 0.06, 0.07, 0.38, 0.02, 0, 1.535, -0.6, [0, 0, 0.004]), 1.4, [0.42, 0.4, 0.37]));
    const fb = ext([[-0.46, 0], [0.46, 0], [0.46, 0.42], [0.3, 0.52], [0.12, 0.56], [0, 0.6], [-0.12, 0.56], [-0.3, 0.52], [-0.46, 0.42]], 0.03, 0.006);
    fb.translate(0, TOP, -0.435);
    const fbr = [tube([[-0.38, TOP + 0.06, -0.416], [0.38, TOP + 0.06, -0.416], [0.38, TOP + 0.4, -0.416], [0, TOP + 0.5, -0.416], [-0.38, TOP + 0.4, -0.416], [-0.38, TOP + 0.06, -0.416]], 0.008, 4, false),
      cbx(0.024, 0.32, 0.012, 0.004, 0, TOP + 0.26, -0.414), cbx(0.2, 0.024, 0.012, 0.004, 0, TOP + 0.3, -0.414)];
    out.push(part('iron', [fb].concat(fbr), 3, [0.28, 0.27, 0.26]));
    // the bed: clinker under, the coals heaped toward the middle where the blast comes in; some of them burning
    out.push(part('dark', cbx(1.86, 0.1, 0.9, 0.02, 0, TOP - 0.06, -0.0), 2));
    const coal = [], coalW = [], hot = [];
    for (let i = 0; i < 150; i++) {
      const a = hs(i, 1, 31) * TAU, rr = Math.sqrt(hs(i, 2, 32)), x = Math.cos(a) * rr * 0.88, z = Math.sin(a) * rr * 0.42 - 0.02, hgt = 0.12 * Math.max(0, 1 - (x * x) / 0.7 - (z * z) / 0.2) + 0.01;
      const r = 0.022 + 0.03 * hs(i, 3, 33), g = new THREE.DodecahedronGeometry(r, 0); g.rotateX(i); g.rotateY(i * 1.7); g.scale(1, 0.75, 1); g.translate(x, TOP - 0.01 + hgt * (0.4 + 0.6 * hs(i, 4, 34)), z);
      const burn = Math.abs(x) < 0.32 && Math.abs(z) < 0.2 ? hs(i, 5, 35) : hs(i, 5, 35) * 0.15;
      (burn > 0.55 ? hot : hs(i, 6, 36) > 0.5 ? coal : coalW).push(g);
    }
    for (let i = 0; i < 6; i++) hot.push(ball(0.08 + 0.04 * hs(i, 7, 37), [(hs(i, 8, 38) - 0.5) * 0.4, TOP + 0.04, (hs(i, 9, 39) - 0.5) * 0.2], [1, 0.32, 0.8], 8, 5));
    out.push(part('iron', coal, 4, [0.26, 0.25, 0.25]), part('dark', coalW, 4), part('lava', hot, 3));
    // the hood: a four-sided cowl drawn up to the round of the pipe; its seams riveted, a rolled rim; the legs of angle iron
    const B0 = 1.82, B1 = 2.6, bw = 1.0, bd = 0.66, bz = -0.05, pr = 0.19, N = 40, rows = 7;
    const loft = (k, off) => {
      const pos = [], idx = [];
      for (let j = 0; j <= rows; j++) {
        const v = j / rows, y = B0 + (B1 - B0) * (1 - Math.pow(1 - v, 1.4));
        for (let i = 0; i <= N; i++) {
          const a = i / N * TAU, c = Math.cos(a), s = Math.sin(a), q = Math.max(Math.abs(c), Math.abs(s)), sx = c / q * bw, sz = s / q * bd;
          const bulge = Math.sin(v * Math.PI) * 0.03;
          const x = (sx * (1 - v) + c * pr * v) * (1 + bulge) * k, z = bz + (sz * (1 - v) + s * pr * v) * (1 + bulge) * k;
          pos.push(x, y + off, z);
        }
      }
      for (let j = 0; j < rows; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c2 = a + N + 1, d2 = c2 + 1; if (k > 0.999) idx.push(a, d2, b, a, c2, d2); else idx.push(a, b, d2, a, d2, c2); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const hoodOut = loft(1, 0), hoodIn = loft(0.985, -0.004);
    const rim = [];
    { const pts = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, c = Math.cos(a), s = Math.sin(a), q = Math.max(Math.abs(c), Math.abs(s)); pts.push([c / q * (bw + 0.006), B0 - 0.004, bz + s / q * (bd + 0.006)]); } rim.push(tube(pts, 0.012, 5, false)); }
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (let j = 1; j < 6; j++) { const v = j / 6, y = B0 + (B1 - B0) * (1 - Math.pow(1 - v, 1.4)), q = 0.7071; rim.push(ball(0.008, [(sx * bw * (1 - v) + sx * q * pr * v) * 1.012, y, bz + (sz * bd * (1 - v) + sz * q * pr * v) * 1.012], null, 6, 4)); }
    const legs = [];
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = sx * (bw - 0.03), z = bz + sz * (bd - 0.03), h = B0 - TOP;
      legs.push(cbx(0.045, h + 0.04, 0.005, 0.001, x - sx * 0.02, TOP + h / 2, z), cbx(0.005, h + 0.04, 0.045, 0.001, x, TOP + h / 2, z - sz * 0.02));
      legs.push(cbx(0.09, 0.006, 0.09, 0.002, x - sx * 0.02, TOP + 0.02, z - sz * 0.02));
    }
    // the pipe: banded at its joints, a rain cap on three straps
    const pipe = [LA([[pr, B1 - 0.05], [pr, 5.0]], 22)], bands = [];
    for (const y of [3.2, 4.0, 4.8]) bands.push(LA([[pr - 0.002, y - 0.03], [pr + 0.012, y - 0.024], [pr + 0.012, y + 0.024], [pr - 0.002, y + 0.03]], 22));
    bands.push(hl([[0.0005, 5.32], [0.06, 5.31], [0.33, 5.16], [0.345, 5.14], [0.33, 5.135], [0.0005, 5.25]], 1, 1, 22));
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.3; bands.push(cbx(0.03, 0.26, 0.004, 0.001, Math.cos(a) * (pr + 0.01), 5.08, Math.sin(a) * (pr + 0.01), [0, -a + HX, 0])); }
    out.push(part('iron', [hoodOut].concat(rim), 2.2, [0.5, 0.47, 0.45]), part('iron', hoodIn, 2.2, [0.14, 0.13, 0.13]), part('iron', legs, 2.5, T.black),
      part('iron', pipe, 1.5, [0.44, 0.41, 0.39]), part('iron', bands, 2.5, [0.36, 0.34, 0.33]));
    // the blast pipe from the bellows, in through the west side at the fire's height
    out.push(part('iron', [rod([-HW - 0.3, 0.62, 0.12], [-HW + 0.06, 0.62, 0.12], 0.045, 12), LA([[0.05, -0.02], [0.062, -0.012], [0.062, 0.012], [0.05, 0.02]], 12).rotateZ(HX).translate(-HW - 0.02, 0.62, 0.12)], 3, T.black));
    // a poker, a slice and a rake leant on the front; a shovel stuck in the coal heap is the heap's
    const tools = [tube([[0.75, 0.05, HD + 0.08], [0.82, 0.86, HD + 0.03], [0.88, 0.95, HD - 0.04]], 0.009, 5, 8), tube([[0.7, 0.92, HD - 0.02], [0.72, 1.0, HD - 0.1], [0.69, 1.02, HD - 0.18]], 0.012, 5, 6),
      tube([[0.6, 0.04, HD + 0.09], [0.66, 0.9, HD + 0.03]], 0.008, 5, 6), xf(ext([[-0.05, 0], [0.05, 0], [0.045, 0.1], [-0.045, 0.1]], 0.004, 0.001), [0.595, 0.02, HD + 0.1], [0.05, 0, 0]),
      tube([[0.95, 0.03, HD + 0.07], [0.99, 0.84, HD + 0.02]], 0.008, 5, 6), tube([[0.92, 0.04, HD + 0.08], [1.0, 0.04, HD + 0.08]], 0.01, 5, 4)];
    out.push(part('iron', tools, 3, T.soot));
    return out;
  };
  // the great bellows: two pear-shaped boards with pleated hide between them on a frame of two trestles, the nozzle to +x (its tip
  // at the origin's x, 0.62 high); a rocking pole on a post over it, a chain from the pole's end to the top board, a handle hung from
  // its other end, a stone on the top board for weight
  PROP.fg_bellows = () => {
    const out = [], L = 1.45, Wd = 0.42;
    // the boards' outline: a teardrop, narrow at the nozzle (x = -0.18), wide at the far end (x = -L)
    const tear = []; for (let i = 0; i < 28; i++) { const t = i / 28 * TAU, c = Math.cos(t), s = Math.sin(t), r = 0.5 * (1 - c), x = -0.18 - (L - 0.18) * r, w = Wd * Math.pow(Math.sin(t * 0.5), 1.15) * (0.55 + 0.45 * r); tear.push([x, s >= 0 ? w : -w]); }
    const boardAt = (y, tilt) => { const g = ext(tear, 0.045, 0.008); g.rotateX(-HX); g.rotateZ(tilt); g.translate(0, y, 0); return g; };
    const lowB = boardAt(0.6, 0);
    // the top board raised at its wide end (hinged at the nozzle)
    const top = ext(tear, 0.045, 0.008); top.rotateX(-HX); top.rotateZ(0.16); top.translate(-0.18 * (1 - Math.cos(0.16)), 0.66, 0);
    out.push(part('woodDark', [lowB, top], 2, [0.78, 0.7, 0.62]));
    // the hide between: pleats round the outline, wider where the board is raised
    const pos = [], idx = [], NP = tear.length, NV = 6;
    for (let j = 0; j <= NV; j++) { const v = j / NV; for (let i = 0; i <= NP; i++) { const p = tear[i % NP], x = p[0], z = p[1], hgt = 0.06 + Math.max(0, -x - 0.18) * Math.tan(0.16), pl = 1 + 0.05 * Math.sin(v * Math.PI) * (j % 2 ? 1 : -0.3) * Math.min(1, -x * 2); pos.push(x * (1 + (pl - 1) * 0.3), 0.6 + 0.022 + hgt * v, z * pl); } }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NP; i++) { const a = j * (NP + 1) + i, b = a + 1, c = a + NP + 1, d = c + 1; idx.push(a, d, b, a, c, d, a, b, d, a, d, c); }
    { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); out.push(part('woodDark', g, 3, T.hideD)); }
    // nailing round the boards' edges, the nozzle of iron, the clappers' hinge
    const iron = [LA([[0.065, -0.24], [0.06, -0.12], [0.035, -0.02], [0.03, 0.0]], 12).rotateZ(-HX).translate(0, 0.64, 0), cbx(0.08, 0.05, 0.16, 0.005, -0.2, 0.645, 0)];
    for (let i = 0; i < NP; i += 2) { const p = tear[i]; iron.push(ball(0.007, [p[0], 0.623, p[1]], null, 5, 3)); }
    // the frame: two trestles, a stretcher
    const frame = [];
    for (const x of [-0.4, -1.15]) for (const s of [-1, 1]) { frame.push(cbx(0.07, 0.62, 0.07, 0.01, x, 0.29, s * 0.24, [s * 0.18, 0, 0])); }
    frame.push(cbx(0.06, 0.07, 0.62, 0.01, -0.4, 0.55, 0), cbx(0.06, 0.07, 0.62, 0.01, -1.15, 0.55, 0), cbx(0.85, 0.06, 0.06, 0.01, -0.78, 0.2, 0));
    // the rocking pole on its post (behind, -z), the chain to the board, the handle hung for the smith's hand
    const post = [cbx(0.11, 2.15, 0.11, 0.015, -0.7, 1.075, -0.5), cbx(0.5, 0.1, 0.1, 0.012, -0.7, 0.05, -0.5), cbx(0.1, 0.1, 0.4, 0.012, -0.7, 0.05, -0.5)];
    const pole = [tube([[-1.5, 2.02, -0.5], [-0.7, 2.1, -0.5], [0.2, 1.96, -0.5]], (t) => 0.035 - 0.012 * t, 7, 8)];
    const ch = [];
    for (let i = 0; i < 14; i++) { const y = 1.98 - i * 0.075; ch.push(torus(0.028, 0.0055, [-1.42 + i * 0.0, y, -0.5 + i * (0.5 / 14)], [i % 2 ? 0 : HX, i % 2 ? HX : 0, 0], 4, 10)); }
    ch.push(tube([[0.2, 1.96, -0.5], [0.2, 1.7, -0.45], [0.2, 1.52, -0.42]], 0.008, 5, 6), cbx(0.012, 0.012, 0.24, 0.004, 0.2, 1.5, -0.42));
    iron.push(cbx(0.14, 0.03, 0.03, 0.006, -0.7, 2.1, -0.5), rod([-0.7, 2.1, -0.57], [-0.7, 2.1, -0.43], 0.012, 8));
    out.push(part('iron', iron, 3, T.black), part('woodDark', frame.concat(post), 2, T.oakD), part('woodDark', pole, 2, T.oakL), part('iron', ch, 4, T.soot));
    // the weighting stone on the top board
    out.push(part('rock', xf(new THREE.DodecahedronGeometry(0.12, 1), [-0.95, 0.78, 0.02], [0.3, 0.7, 0.2], [1.2, 0.6, 0.9]), 2, [0.75, 0.72, 0.68]));
    return out;
  };
  // a heap of coal against the hearth's side, a shovel stuck in it
  PROP.fg_coal = () => {
    const c = [], d = [];
    for (let i = 0; i < 110; i++) { const a = hs(i, 1, 51) * TAU, rr = Math.sqrt(hs(i, 2, 52)), x = Math.cos(a) * rr * 0.55, z = Math.sin(a) * rr * 0.4, h = 0.32 * Math.max(0, 1 - rr * rr) * (0.55 + 0.45 * hs(i, 3, 53)); const r = 0.025 + 0.035 * hs(i, 4, 54), g = new THREE.DodecahedronGeometry(r, 0); g.rotateX(i * 1.3); g.rotateZ(i); g.scale(1, 0.8, 1); g.translate(x, h + r * 0.4, z); (hs(i, 5, 55) > 0.45 ? c : d).push(g); }
    const mound = hl([[0.0005, 0.26], [0.2, 0.22], [0.4, 0.1], [0.55, 0.0], [0.0005, 0.0]], 1, 0.74, 14);
    const sh = [tube([[0.1, 0.18, 0.05], [0.25, 0.8, 0.18]], 0.016, 6, 4), xf(ext([[-0.12, 0], [0.12, 0], [0.11, 0.24], [-0.11, 0.24]], 0.006, 0.0015), [0.03, 0.02, 0.0], [-0.5, 0.4, -0.2])];
    return [part('dark', [mound].concat(d), 3), part('iron', c, 4, [0.24, 0.23, 0.23]), part('woodDark', sh.slice(0, 1), 3, T.oakL), part('iron', sh.slice(1), 3, T.soot)];
  };
  // the armourer's bench, 2.6 by 0.85, its top at 0.9: four thick boards on heavy legs, a leg vise at its east end; on it a breastplate
  // being dressed, a helmet's skull on a sandbag, a dish of rivets, straps and buckles, hammers, shears, a file, a candle in its holder
  PROP.fg_bench = () => {
    const out = [], o = {}, L = 2.6, TOPY = 0.9;
    const bd = [];
    for (let i = 0; i < 4; i++) { const w = [0.24, 0.2, 0.22, 0.19][i], z = -0.425 + [0.12, 0.345, 0.56, 0.77][i] - 0.0, dy = (hs(i, 1, 61) - 0.5) * 0.006; bd.push(cbx(L - (i % 2) * 0.04, 0.075, w - 0.008, 0.01, (i % 2) * 0.015, TOPY - 0.0375 + dy, z, [0, (hs(i, 2, 62) - 0.5) * 0.004, (hs(i, 3, 63) - 0.5) * 0.004])); }
    const lg = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) lg.push(cbx(0.12, TOPY - 0.075, 0.12, 0.014, sx * (L / 2 - 0.16), (TOPY - 0.075) / 2, sz * 0.3));
    for (const sx of [-1, 1]) lg.push(cbx(0.06, 0.1, 0.62, 0.01, sx * (L / 2 - 0.16), 0.18, 0), cbx(0.05, 0.09, 0.62, 0.01, sx * (L / 2 - 0.16), TOPY - 0.12, 0));
    lg.push(cbx(L - 0.4, 0.09, 0.05, 0.01, 0, 0.18, 0.0), cbx(L - 0.36, 0.03, 0.55, 0.006, 0, 0.24, 0.0));
    out.push(part('woodDark', bd, 1.6, [0.92, 0.82, 0.7]), part('woodDark', lg, 1.6, T.oakD));
    // the leg vise: the leg itself the back jaw, a long front jaw, the screw and its bar, a guide at the foot
    const vx = L / 2 - 0.16, vz = 0.36;
    const vise = [cbx(0.11, 0.86, 0.06, 0.012, vx, 0.47, vz + 0.04, [-0.04, 0, 0]), cbx(0.04, 0.03, 0.2, 0.005, vx, 0.12, vz - 0.04)];
    bucket(o, 'woodDark', T.oakD, vise);
    bucket(o, 'iron', T.black, [rod([vx, 0.74, vz - 0.1], [vx, 0.74, vz + 0.2], 0.018, 8), hl([[0.0005, 0], [0.05, 0], [0.05, 0.03], [0.0005, 0.03]], 1, 1, 10).rotateX(HX).translate(vx, 0.74, vz + 0.1), rod([vx - 0.2, 0.74, vz + 0.12], [vx + 0.2, 0.71, vz + 0.12], 0.011, 6)]);
    bucket(o, 'iron', T.black, [ball(0.02, [vx - 0.2, 0.74, vz + 0.12], null, 6, 4), ball(0.02, [vx + 0.2, 0.71, vz + 0.12], null, 6, 4)]);
    // a breastplate being dressed, on its back (its front up); a helmet's skull on a sandbag of hide
    const bp = breast(1, 0, 0.4, 0.95); bp.rotateX(-HX); bp.rotateY(0.25); bp.translate(-0.62, TOPY + 0.0, 0.18);
    bucket(o, 'iron', T.steel, [bp]);
    bucket(o, 'woodDark', T.hide, [ball(0.16, [0.12, TOPY + 0.06, 0.08], [1, 0.42, 0.85], 14, 8)]);
    const sk = helm('sallet'); for (const g of sk.steel) { g.rotateX(Math.PI - 0.25); g.translate(0.12, TOPY + 0.28, 0.08); } bucket(o, 'iron', T.worn, sk.steel);
    // the rivet dish, leather straps and buckles, the tools laid down
    bucket(o, 'woodDark', T.oakL, [hl([[0.0005, 0], [0.09, 0], [0.11, 0.035], [0.1, 0.04], [0.085, 0.012], [0.0005, 0.012]], 1, 1, 14).translate(0.62, TOPY, 0.22)]);
    const riv = []; for (let i = 0; i < 16; i++) { const a = hs(i, 1, 71) * TAU, r = Math.sqrt(hs(i, 2, 72)) * 0.07; riv.push(hl([[0.0005, 0], [0.007, 0], [0.008, 0.004], [0.004, 0.009], [0.0005, 0.01]], 1, 1, 6).rotateX(hs(i, 3, 73) * 2).translate(0.62 + Math.cos(a) * r, TOPY + 0.016 + hs(i, 4, 74) * 0.008, 0.22 + Math.sin(a) * r)); }
    bucket(o, 'brass', T.brass, riv);
    const straps = [];
    for (let i = 0; i < 3; i++) { const y = TOPY + 0.004 + i * 0.006; straps.push(tube([[0.85, y, -0.2 + i * 0.02], [1.0, y, -0.25 + i * 0.03], [1.12, y, -0.15], [1.02, y, -0.08], [0.9, y, -0.12]], 0.006, 4, 16)); }
    straps.push(cbx(0.32, 0.004, 0.026, 0.001, 0.92, TOPY + 0.002, 0.05, [0, 0.4, 0]));
    bucket(o, 'woodDark', T.hideD, straps.map((g) => g.scale(1, 0.4, 1).translate(0, TOPY * 0.6, 0)));
    bucket(o, 'brass', T.brass, [torus(0.016, 0.003, [1.06, TOPY + 0.006, 0.03], [HX, 0, 0], 4, 10), torus(0.016, 0.003, [0.8, TOPY + 0.006, 0.1], [HX, 0, 0], 4, 10)]);
    for (const [k, p, r] of [['plan', [-0.18, TOPY + 0.016, 0.3], [HX, 0, 1.3]], ['raise', [0.35, TOPY + 0.016, -0.12], [HX, 0, -1.9]], ['ball', [-1.05, TOPY + 0.016, -0.05], [HX, 0, 2.6]]]) { const h = hammer(k, k === 'raise' ? 0.4 : 0.32); bucket(o, 'woodDark', T.oakL, h.wood.map((g) => xf(g, p, r))); bucket(o, 'iron', T.black, h.iron.map((g) => xf(g, p, r))); }
    bucket(o, 'iron', T.worn, shears().map((g) => xf(g, [-0.15, TOPY + 0.006, -0.22], [0, 0.6, 0])));
    { const f = file(); bucket(o, 'iron', T.black, f.iron.map((g) => xf(g, [0.42, TOPY + 0.004, 0.33], [0, -0.3, 0]))); bucket(o, 'woodDark', T.oakL, f.wood.map((g) => xf(g, [0.42, TOPY + 0.004, 0.33], [0, -0.3, 0]))); }
    // a candle in an iron holder at the back corner (its flame is the room's: FR.build)
    bucket(o, 'iron', T.black, [hl([[0.0005, 0], [0.05, 0], [0.05, 0.008], [0.012, 0.012], [0.012, 0.03], [0.02, 0.035], [0.0005, 0.035]], 1, 1, 12).translate(1.12, TOPY, -0.3), tube([[1.17, TOPY + 0.004, -0.3], [1.2, TOPY + 0.02, -0.3], [1.19, TOPY + 0.04, -0.3]], 0.004, 4, 6)]);
    bucket(o, 'candle', null, [lathe2([[0.0005, 0], [0.016, 0], [0.017, 0.06], [0.016, 0.085], [0.011, 0.09], [0.0005, 0.088]], 10, (a, y) => 1 + (y > 0.05 ? 0.12 * Math.max(0, Math.cos(a - 1)) : 0)).translate(1.12, TOPY + 0.035, -0.3)]);
    // the board behind it: two posts and planks, pegs, the tools hung on them
    const bdz = -0.47, B = [];
    for (const sx of [-1, 1]) B.push(cbx(0.09, 2.25, 0.09, 0.012, sx * (L / 2 - 0.08), 1.125, bdz - 0.03));
    for (let i = 0; i < 6; i++) { const w = 0.39 + (hs(i, 1, 81) - 0.5) * 0.06; B.push(cbx(w, 1.02, 0.025, 0.004, -L / 2 + 0.3 + i * 0.4 + (hs(i, 2, 82) - 0.5) * 0.01, 1.62, bdz - 0.03, [0, 0, (hs(i, 3, 83) - 0.5) * 0.006])); }
    B.push(cbx(L - 0.1, 0.07, 0.04, 0.008, 0, 2.14, bdz - 0.02), cbx(L - 0.1, 0.06, 0.04, 0.008, 0, 1.1, bdz - 0.02));
    bucket(o, 'woodDark', [0.85, 0.76, 0.66], B);
    const pegs = [];
    const hang = (x, y, mk) => { pegs.push(rod([x, y, bdz - 0.015], [x, y + 0.01, bdz + 0.07], 0.008, 6)); mk(x, y); };
    hang(-1.0, 1.95, (x, y) => { const h = hammer('cross', 0.34); bucket(o, 'woodDark', T.oakL, h.wood.map((g) => xf(g, [x, y + 0.04, bdz + 0.04], [Math.PI, 0, 0.0]))); bucket(o, 'iron', T.black, h.iron.map((g) => xf(g, [x, y + 0.04, bdz + 0.04], [Math.PI, 0, 0]))); });
    hang(-0.72, 1.95, (x, y) => { const h = hammer('raise', 0.4); bucket(o, 'woodDark', T.oakL, h.wood.map((g) => xf(g, [x, y + 0.02, bdz + 0.04], [Math.PI, 0.3, 0.05]))); bucket(o, 'iron', T.black, h.iron.map((g) => xf(g, [x, y + 0.02, bdz + 0.04], [Math.PI, 0.3, 0.05]))); });
    hang(-0.45, 1.98, (x, y) => bucket(o, 'iron', T.soot, tongs(0.5, 0.01).map((g) => xf(g, [x, y - 0.46, bdz + 0.035], [0, 0.2, 0.04]))));
    hang(-0.25, 1.98, (x, y) => bucket(o, 'iron', T.soot, tongs(0.44, 0.03).map((g) => xf(g, [x, y - 0.4, bdz + 0.04], [0, -0.3, -0.05]))));
    hang(0.05, 1.9, (x, y) => bucket(o, 'iron', T.worn, shears().map((g) => xf(g, [x, y - 0.02, bdz + 0.04], [HX, 0, -HX + 0.1]))));
    hang(0.35, 1.95, (x, y) => { const h = hammer('plan', 0.3); bucket(o, 'woodDark', T.oakL, h.wood.map((g) => xf(g, [x, y + 0.03, bdz + 0.04], [Math.PI, 0, -0.06]))); bucket(o, 'iron', T.black, h.iron.map((g) => xf(g, [x, y + 0.03, bdz + 0.04], [Math.PI, 0, -0.06]))); });
    hang(0.62, 1.95, (x, y) => { const f = file(); bucket(o, 'iron', T.black, f.iron.map((g) => xf(g, [x, y - 0.05, bdz + 0.03], [0, 0, -HX]))); bucket(o, 'woodDark', T.oakL, f.wood.map((g) => xf(g, [x, y - 0.05, bdz + 0.03], [0, 0, -HX]))); });
    hang(0.95, 1.9, (x, y) => { bucket(o, 'woodDark', T.hideD, [sheet(y - 0.62, y, (v) => 0.1 + 0.04 * v, (xx, v, u) => bdz + 0.02 + Math.sin(u * 5 + v * 3) * 0.008, 6, 6, 0.005)]); bucket(o, 'woodDark', T.hide, [tube([[x - 0.08, y - 0.02, bdz + 0.025], [x, y + 0.04, bdz + 0.04], [x + 0.08, y - 0.02, bdz + 0.025]], 0.006, 4, 8)]); });
    // (the hide hung last: a leather apron, its sheet laid about x = 0: moved to its peg)
    const ap = o['woodDark|' + T.hideD]; if (ap) { const g = ap.list[ap.list.length - 1]; g.translate(0.95, 0, 0); }
    bucket(o, 'iron', T.black, pegs);
    return out.concat(flush(o, 3));
  };
  // a grindstone: a wheel of sandstone on an iron axle in a frame of timber, a crank, the trough of water under it. The axle along x
  PROP.fg_grind = () => {
    const out = [], R = 0.42, AY = 0.66;
    const wh = lathe2([[0.04, -0.06], [R - 0.01, -0.06], [R, -0.045], [R + 0.002, 0], [R, 0.045], [R - 0.01, 0.06], [0.04, 0.06]], 30, (a, y) => 1 - 0.012 * Math.max(0, Math.sin(a * 3 + 1)) - 0.006 * Math.sin(a * 11));
    wh.rotateZ(HX); wh.translate(0, AY, 0);
    out.push(part('block', wh, 2.5, T.sand));
    const fr = [];
    for (const sx of [-1, 1]) { fr.push(cbx(0.08, 0.8, 0.08, 0.01, sx * 0.17, 0.4, -0.22, [0.2, 0, 0]), cbx(0.08, 0.8, 0.08, 0.01, sx * 0.17, 0.4, 0.22, [-0.2, 0, 0]), cbx(0.1, 0.08, 0.8, 0.012, sx * 0.17, 0.04, 0)); }
    fr.push(cbx(0.42, 0.06, 0.06, 0.008, 0, 0.3, -0.3), cbx(0.42, 0.06, 0.06, 0.008, 0, 0.3, 0.3));
    out.push(part('woodDark', fr, 2, T.oakD));
    out.push(part('iron', [rod([-0.3, AY, 0], [0.3, AY, 0], 0.016, 8), rod([0.3, AY, 0], [0.32, AY - 0.18, 0.0], 0.014, 6), rod([0.32, AY - 0.18, 0], [0.42, AY - 0.18, 0], 0.014, 6)].concat([-1, 1].map((s) => LA([[0.05, -0.012], [0.05, 0.012]], 10).rotateZ(HX).translate(s * 0.075, AY, 0))), 3, T.black));
    out.push(part('woodDark', [rod([0.42, AY - 0.18, 0], [0.53, AY - 0.18, 0], 0.02, 8)], 3, T.oakL));
    const tr = lathe2([[0.0005, 0.12], [0.18, 0.12], [0.2, 0.14], [0.2, 0.3], [0.185, 0.3], [0.18, 0.15], [0.0005, 0.15]], 16, null, 0.7, 2.2);
    out.push(part('woodDark', tr, 3, [0.62, 0.55, 0.48]));
    const wt = new THREE.CircleGeometry(0.18, 16); wt.rotateX(-HX); wt.scale(0.7, 1, 2.2); wt.translate(0, 0.27, 0);
    out.push(part('water', wt, 1));
    return out;
  };
  // the shelf of helms: two uprights each end, three shelves, a back rail; on it a great helm, a kettle hat, a sallet, a bascinet, a
  // barbute, a skull being raised; coifs of mail on pegs at its end. Two long, the front to +z
  PROP.fg_helms = () => {
    const out = [], o = {}, L = 1.9, Dp = 0.42, ys = [0.42, 1.0, 1.56];
    const wd = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) wd.push(cbx(0.07, 1.95, 0.07, 0.01, sx * (L / 2 - 0.04), 0.975, sz * (Dp / 2 - 0.04)));
    for (const y of ys) { for (let i = 0; i < 3; i++) wd.push(cbx(L - 0.02, 0.04, Dp / 3 - 0.01, 0.006, 0, y, -Dp / 2 + (i + 0.5) * Dp / 3, [0, 0, (hs(y, i, 91) - 0.5) * 0.006])); wd.push(cbx(L - 0.1, 0.05, 0.03, 0.006, 0, y - 0.045, Dp / 2 - 0.02)); }
    wd.push(cbx(L - 0.1, 0.06, 0.03, 0.006, 0, 1.9, -Dp / 2 + 0.03), cbx(L - 0.1, 0.06, 0.03, 0.006, 0, 0.12, -Dp / 2 + 0.03));
    for (const sx of [-1, 1]) wd.push(cbx(0.04, 0.05, Dp - 0.08, 0.006, sx * (L / 2 - 0.04), 0.12, 0));
    out.push(part('woodDark', wd, 1.8, [0.78, 0.7, 0.62]));
    // the helms, each on its shelf a little turned
    gearInto(o, 'helm', [-0.55, ys[2] + 0.08, 0.02], [0, 0.35, 0], 0.95);
    gearInto(o, 'kettle', [0.1, ys[2] + 0.02, 0.0], [0, -0.4, 0], 0.95);
    const put1 = (kind, p, r, s) => { const h = helm(kind); for (const [k, m, t] of [['steel', 'iron', T.steel], ['dark', 'dark', null], ['mail', 'iron', T.mail], ['brass', 'brass', T.brass]]) bucket(o, m, t, h[k].map((g) => xf(g, p, r, s))); };
    put1('sallet', [0.62, ys[2] + 0.07, 0.03], [0, -0.5, 0], 0.95);
    put1('bascinet', [-0.5, ys[1] + 0.09, 0.0], [0, 0.6, 0], 0.95);
    put1('barbute', [0.1, ys[1] + 0.2, 0.02], [0, 0.15, 0], 0.95);
    { const h = helm('sallet'); bucket(o, 'iron', [0.82, 0.8, 0.8], h.steel.map((g) => xf(g, [0.6, ys[1] + 0.2, 0.0], [Math.PI, 0.4, 0.1], 0.9))); }
    // a coif of mail on the bottom shelf, crumpled; another on a peg at the end
    bucket(o, 'iron', T.mail, [lathe2([[0.0005, 0.16], [0.12, 0.14], [0.2, 0.07], [0.24, 0.0], [0.0005, 0.0]], 18, (a, y) => 1 + 0.07 * Math.sin(a * 5 + y * 20) + 0.05 * Math.sin(a * 3)).translate(-0.4, ys[0] + 0.02, 0)]);
    bucket(o, 'iron', T.mail, [lathe2([[0.0005, 0.1], [0.11, 0.08], [0.14, -0.05], [0.18, -0.25], [0.16, -0.27], [0.0005, -0.1]], 18, (a, y) => 1 + 0.06 * Math.sin(a * 6 + y * 14) * Math.max(0, -y * 4), 1, 0.7).translate(L / 2 + 0.06, 1.55, 0.0)]);
    bucket(o, 'iron', T.black, [rod([L / 2 - 0.01, 1.66, 0], [L / 2 + 0.08, 1.67, 0], 0.01, 6)]);
    // two gauntlets and a pair of vambraces on the bottom shelf
    for (const s of [-1, 1]) {
      bucket(o, 'iron', T.worn, [hl([[0.04, 0.0], [0.046, 0.03], [0.05, 0.12], [0.055, 0.2], [0.05, 0.21]], 1, 0.8, 14).rotateZ(HX + s * 0.1).translate(0.35 + s * 0.12, ys[0] + 0.06, s * 0.05)]);
      bucket(o, 'iron', T.worn, [ball(0.05, [0.62 + s * 0.08, ys[0] + 0.05, 0.02], [0.8, 0.55, 1.2], 10, 6), sheet(0, 0.08, () => 0.04, (x) => 0.04 - x * x * 3, 2, 6, 0.004).rotateX(-1.2).translate(0.62 + s * 0.08, ys[0] + 0.06, 0.08)]);
    }
    return out.concat(flush(o, 3));
  };
  // a rack of stock against the wall: a frame of timber leaning back, sheets of iron of several sizes stood against it, a bundle of bar
  // tied with wire, three kite shields and a round buckler. The front to +z
  PROP.fg_stock = () => {
    const out = [], o = {};
    const fr = [];
    for (const sx of [-1, 1]) fr.push(cbx(0.08, 1.7, 0.08, 0.01, sx * 0.85, 0.82, -0.25, [-0.12, 0, 0]), cbx(0.08, 0.08, 0.6, 0.01, sx * 0.85, 0.04, -0.05));
    fr.push(cbx(1.8, 0.08, 0.07, 0.01, 0, 1.55, -0.33), cbx(1.8, 0.08, 0.07, 0.01, 0, 0.8, -0.24), cbx(1.8, 0.1, 0.1, 0.01, 0, 0.05, 0.2));
    out.push(part('woodDark', fr, 1.8, T.oakD));
    for (let i = 0; i < 5; i++) { const w = 0.55 + 0.35 * hs(i, 1, 101), h = 0.7 + 0.5 * hs(i, 2, 102), x = -0.45 + i * 0.13 + (hs(i, 3, 103) - 0.5) * 0.1, lean = 0.2 - i * 0.025; bucket(o, 'iron', [0.62 + 0.2 * hs(i, 4, 104), 0.6 + 0.2 * hs(i, 4, 104), 0.58 + 0.2 * hs(i, 4, 104)], [cbx(w, h, 0.005, 0.002, x, h / 2 * Math.cos(lean) + 0.01, 0.12 - h / 2 * Math.sin(lean) - i * 0.02, [-lean, (hs(i, 5, 105) - 0.5) * 0.06, (hs(i, 6, 106) - 0.5) * 0.04])]); }
    const bars = [];
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = (i % 3) * 0.02; bars.push(rod([0.55 + Math.cos(a) * r, 0.0, 0.12 + Math.sin(a) * r], [0.5 + Math.cos(a) * r, 1.45 + (i % 4) * 0.03, -0.12 + Math.sin(a) * r], 0.011, 5)); }
    bucket(o, 'iron', T.black, bars);
    bucket(o, 'iron', [0.7, 0.6, 0.5], [torus(0.05, 0.004, [0.54, 0.4, 0.07], [HX - 0.17, 0, 0], 4, 12), torus(0.05, 0.004, [0.51, 1.1, -0.06], [HX - 0.17, 0, 0], 4, 12)]);
    gearInto(o, 'kite', [-0.75, 0.62, 0.22], [-0.22, 0.25, 0.03], 1);
    gearInto(o, 'kite', [-0.6, 0.62, 0.3], [-0.2, -0.1, -0.02], 1);
    gearInto(o, 'kite', [0.85, 0.62, 0.22], [-0.24, -0.35, 0.04], 0.95);
    const buck = hl([[0.0005, 0.07], [0.06, 0.068], [0.08, 0.05], [0.2, 0.025], [0.21, 0.0], [0.2, 0.0], [0.0005, 0.02]], 1, 1, 22); buck.rotateX(HX - 0.3); buck.translate(0.15, 0.24, 0.28);
    bucket(o, 'iron', T.worn, [buck]);
    return out.concat(flush(o, 3));
  };
  // a box of scrap: a crate (gfx.js) holding bent plate, links of mail, a broken helm
  PROP.fg_scrap = () => {
    const o = {};
    const crate = GX().propGeo('crate') || [];
    const out = crate.map((q) => ({ g: q.g, m: q.m, tint: q.tint }));
    for (let i = 0; i < 7; i++) { const w = 0.2 + 0.25 * hs(i, 1, 111), h = 0.15 + 0.2 * hs(i, 2, 112); const g = sheet(0, h, () => w / 2, (x, v) => Math.sin(x * 9 + i) * 0.03 + v * 0.02, 2, 6, 0.004); bucket(o, 'iron', [0.55 + 0.3 * hs(i, 3, 113), 0.52 + 0.3 * hs(i, 3, 113), 0.5 + 0.3 * hs(i, 3, 113)], [xf(g, [(hs(i, 4, 114) - 0.5) * 0.5, 0.82 + hs(i, 5, 115) * 0.12, (hs(i, 6, 116) - 0.5) * 0.5], [hs(i, 7, 117) * 2 - 1, hs(i, 8, 118) * 6, hs(i, 9, 119) - 0.5])]); }
    bucket(o, 'iron', T.mail, [lathe2([[0.0005, 0.1], [0.18, 0.06], [0.26, 0.0], [0.0005, 0.0]], 14, (a, y) => 1 + 0.12 * Math.sin(a * 4 + 1)).translate(0.1, 0.95, -0.1)]);
    const h = helm('barbute'); bucket(o, 'iron', [0.62, 0.58, 0.55], h.steel.map((g) => xf(g, [-0.15, 1.05, 0.1], [0.9, 0.6, 0.4])));
    return out.concat(flush(o, 3));
  };
  // a trestle table where finished pieces are oiled before they are handed over: two splayed trestles, three boards, on them a
  // breastplate on its back, a pauldron, a barbute, a pot of oil and a rag; a mail shirt hung over one end
  PROP.fg_trestle = () => {
    const o = {}, TY = 0.78;
    const fr = [];
    for (const x of [-0.62, 0.62]) {
      fr.push(cbx(0.09, 0.08, 0.66, 0.01, x, TY - 0.08, 0));
      for (const s of [-1, 1]) fr.push(cbx(0.055, 0.78, 0.055, 0.008, x + s * 0.03, TY / 2 - 0.05, s * 0.19, [s * 0.32, 0, s * 0.06]));
      fr.push(cbx(0.04, 0.04, 0.5, 0.006, x, 0.22, 0));
    }
    bucket(o, 'woodDark', T.oakD, fr);
    const bd = [];
    for (let i = 0; i < 3; i++) bd.push(cbx(1.72 - hs(i, 1, 131) * 0.08, 0.035, 0.2, 0.006, (hs(i, 2, 132) - 0.5) * 0.05, TY - 0.0175 + hs(i, 3, 133) * 0.004, -0.21 + i * 0.21, [0, (hs(i, 4, 134) - 0.5) * 0.02, 0]));
    bucket(o, 'woodDark', T.oakL, bd);
    const bp = breast(1, 0, 0.45, 0.95); bp.rotateX(-HX); bp.rotateY(0.25); bp.translate(-0.28, TY + 0.01, 0.06);
    const p = pauldron(1, [0, 0, 0]);
    bucket(o, 'iron', T.steel, [bp].concat(p.plate.map((g) => xf(g, [0.24, TY + 0.05, -0.12], [0.15, 0.6, 0.0]))));
    bucket(o, 'brass', T.brass, p.riv.map((g) => xf(g, [0.24, TY + 0.05, -0.12], [0.15, 0.6, 0.0])));
    const h = helm('barbute'); bucket(o, 'iron', T.worn, h.steel.map((g) => xf(g, [0.55, TY + 0.19, 0.08], [0, -0.5, 0])));
    bucket(o, 'dark', null, h.dark.map((g) => xf(g, [0.55, TY + 0.19, 0.08], [0, -0.5, 0])));
    bucket(o, 'ceramic', [0.8, 0.7, 0.6], [hl([[0.0005, 0], [0.05, 0], [0.058, 0.04], [0.05, 0.085], [0.035, 0.095], [0.04, 0.11], [0.0005, 0.11]], 1, 1, 12).translate(0.05, TY, 0.2)]);
    bucket(o, 'cloth2', [1.3, 1.2, 1.0], [sheet(0, 0.16, () => 0.07, (x, v) => Math.sin(x * 30) * 0.01 + v * v * 0.05, 4, 5, 0).rotateX(-HX + 0.25).translate(-0.02, TY + 0.012, 0.17)]);
    // the mail shirt over the end: lying on the board's end and hanging down over it, in folds
    const ml = sheet(-0.42, 0.0, (v) => 0.24 + v * 0.02, (x, v) => Math.sin(x * 22 + v * 3) * 0.018 * (1 - v) - (1 - v) * (1 - v) * 0.04, 6, 10, 0.01);
    bucket(o, 'iron', T.mail, [xf(ml, [-0.875, TY + 0.01, 0], [0, -HX, 0]), cbx(0.16, 0.03, 0.52, 0.012, -0.78, TY + 0.02, 0)]);
    return flush(o, 3);
  };

  // the stands: a cross foot of timber, a post, a dummy of a trunk in sacking on it, a head of turned wood; each dressed as its kind
  //   'plate'  a full harness for the body: breast and back, a fauld of three lames, pauldrons, a gorget; a great helm
  //   'sallet' a lighter harness: breast with a plackart, a skirt of mail under the fauld, a bevor; a sallet
  //   'mail'   a hauberk of mail to the thigh, short sleeves; a kettle hat with its coif
  //   'jack'   a padded jack of linen quilted in channels, a belt; a leather arming cap
  //   'brig'   a brigandine of red-brown hide, its rivets in rows, over a jack; a bascinet
  //   'half'   a harness being fitted: the backplate only, its straps hanging; a pauldron hung on the post
  function dummy(o, kind, head) {
    const foot = [];
    for (const a of [0.35, 0.35 + HX]) foot.push(cbx(0.78, 0.08, 0.1, 0.012, 0, 0.04, 0, [0, a, 0]));
    for (let i = 0; i < 4; i++) { const a = 0.35 + i * HX; foot.push(cbx(0.05, 0.22, 0.05, 0.008, Math.cos(a) * 0.14, 0.15, -Math.sin(a) * 0.14, [Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6].map((v, k) => k === 1 ? 0 : v))); }
    bucket(o, 'woodDark', T.oakD, foot);
    bucket(o, 'woodDark', T.oakD, [hl([[0.0005, 0.06], [0.036, 0.06], [0.032, 0.5], [0.03, 1.0], [0.0005, 1.0]], 1, 1, 10)]);
    // the trunk: sacking over straw, a waist, the chest and the shoulders, the neck stump
    const tr = lathe2([[0.0005, 0.94], [0.12, 0.94], [0.14, 0.97], [0.135, 1.05], [0.15, 1.18], [0.17, 1.3], [0.178, 1.39], [0.165, 1.46], [0.12, 1.52], [0.06, 1.55], [0.05, 1.56], [0.048, 1.62], [0.0005, 1.62]], 18,
      (a, y) => 1 + 0.012 * Math.sin(a * 7 + y * 30) + (y > 1.36 && y < 1.5 ? 0.1 * Math.pow(Math.abs(Math.cos(a)), 3) : 0), 1, 0.62);
    bucket(o, 'bone', [0.36, 0.3, 0.22], [tr]);
    if (head) bucket(o, 'woodDark', T.oakL, [ball(0.09, [0, 1.72, 0.01], [1, 1.18, 1.05], 14, 10)]);
  }
  // (wear: the armour alone, no dummy under it and nothing on its head - what the merchant's hall puts on its bare dummies)
  function dress(kind, wear) {
    const o = {};
    if (!wear) dummy(o, kind, kind !== 'half');
    const rivets = (list, y, w, z, side, n) => { for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * w * 0.88, R = w * 1.1, q = Math.max(0, 1 - (x / R) * (x / R)); list.push(ball(0.0055, [x, y, z * Math.sqrt(q) * side + 0.004 * side], null, 6, 4)); } };
    if (kind === 'plate' || kind === 'sallet' || kind === 'half') {
      const tint = kind === 'plate' ? T.steel : kind === 'sallet' ? [1.85, 1.82, 1.8] : T.worn, pl = [], rv = [], st = [];
      if (kind !== 'half') pl.push(breast(1));
      pl.push(breast(-1));
      if (kind === 'sallet') pl.push(sheet(1.02, 1.25, (v) => 0.15 * (1 - v * 0.9) + 0.012, (x, v) => { const R = 0.19, q = Math.max(0, 1 - (x / R) * (x / R)); return (0.152 + 0.02 * v) * Math.sqrt(q) + 0.008; }, 6, 10, 0.006));
      if (kind !== 'half') for (let i = 0; i < 3; i++) { const y = 1.0 - i * 0.045; pl.push(lame(y, 0.055, 0.165 + i * 0.012, 0.14 + i * 0.008, 0.012, 1)); rivets(rv, y, 0.165 + i * 0.012, 0.14 + i * 0.008 + 0.012, 1, 5); }
      if (kind === 'plate') { pl.push(...gorget(1.5)); for (const s of [-1, 1]) { const p = pauldron(s, [s * 0.2, 1.42, 0]); pl.push(...p.plate); rv.push(...p.riv); } }
      if (kind === 'sallet') { pl.push(hl([[0.07, 1.6], [0.1, 1.58], [0.12, 1.52], [0.13, 1.48], [0.12, 1.475]], 1, 0.85, 20)); for (const s of [-1, 1]) pl.push(xf(hl([[0.0005, 0.06], [0.06, 0.05], [0.095, 0.02], [0.1, -0.02], [0.096, -0.025]], 1, 0.9, 14), [s * 0.2, 1.44, 0], [0, 0, -s * 0.6])); }
      // the straps that hold breast to back at the sides and over the shoulders; on the half-fitted one they hang loose
      for (const s of [-1, 1]) {
        if (kind === 'half') { st.push(tube([[s * 0.16, 1.4, -0.08], [s * 0.18, 1.3, 0.02], [s * 0.17, 1.18, 0.05]], 0.005, 4, 10).scale(1, 1, 1), cbx(0.03, 0.12, 0.004, 0.001, s * 0.2, 1.12, -0.02, [0, s * 0.8, 0])); continue; }
        st.push(cbx(0.035, 0.004, 0.14, 0.001, s * 0.15, 1.53, 0, [0.0, 0, s * 0.2]), cbx(0.012, 0.09, 0.028, 0.002, s * 0.205, 1.2, 0.0));
      }
      bucket(o, 'iron', tint, pl); bucket(o, 'brass', T.brass, rv); bucket(o, 'woodDark', T.hideD, st);
      if (kind === 'sallet') bucket(o, 'iron', T.mail, [lathe2([[0.16, 0.92], [0.185, 0.82], [0.2, 0.74], [0.19, 0.735]], 22, (a, y) => 1 + 0.03 * Math.sin(a * 9 + y * 20), 1, 0.85)]);
      if (kind === 'half') { const p = pauldron(1, [0, 0, 0]); bucket(o, 'iron', T.worn, p.plate.map((g) => xf(g, [0.05, 0.82, 0.06], [0.3, 0.9, 0.5]))); bucket(o, 'brass', T.brass, p.riv.map((g) => xf(g, [0.05, 0.82, 0.06], [0.3, 0.9, 0.5]))); bucket(o, 'iron', T.black, [rod([0, 0.86, 0.03], [0, 0.9, 0.09], 0.008, 6)]); }
    }
    if (kind === 'mail') {
      const fold = (a, y) => 1 + 0.035 * Math.sin(a * 8 + y * 4) * Math.max(0, 1.2 - y) * 2 + 0.012 * Math.sin(a * 21 + y * 31) + (y > 1.36 && y < 1.52 ? 0.2 * Math.pow(Math.abs(Math.cos(a)), 3) : 0);
      bucket(o, 'iron', T.mail, [lathe2([[0.05, 1.6], [0.09, 1.56], [0.15, 1.52], [0.19, 1.45], [0.188, 1.32], [0.17, 1.18], [0.16, 1.06], [0.18, 0.92], [0.21, 0.76], [0.22, 0.7]], 26, fold, 1, 0.66)]);
      for (const s of [-1, 1]) bucket(o, 'iron', T.mail, [xf(lathe2([[0.07, 0.0], [0.075, -0.1], [0.08, -0.2], [0.085, -0.24]], 12, (a, y) => 1 + 0.06 * Math.sin(a * 5 + y * 12)), [s * 0.235, 1.43, 0], [0, 0, s * 0.25])]);
      if (!wear) gearInto(o, 'kettle', [0, 1.66, 0.0], [0, 0, 0], 1);
      bucket(o, 'woodDark', T.hideD, [lathe2([[0.18, 1.06], [0.182, 1.04], [0.182, 1.01], [0.18, 0.99]], 26, null, 1, 0.66)]);
    }
    if (kind === 'jack' || kind === 'brig') {
      const quilt = (a, y) => 1 + 0.03 * Math.pow(Math.abs(Math.sin(a * 13)), 0.6) - 0.015 + (y > 1.36 && y < 1.52 ? 0.2 * Math.pow(Math.abs(Math.cos(a)), 3) : 0) + 0.02 * Math.sin(y * 50) * (y < 1.0 ? 1 : 0);
      bucket(o, 'bone', T.linen, [lathe2([[0.06, 1.66], [0.075, 1.6], [0.12, 1.55], [0.185, 1.48], [0.19, 1.34], [0.175, 1.18], [0.165, 1.04], [0.175, 0.9], [0.19, 0.8], [0.188, 0.79]], 28, quilt, 1, 0.66)]);
      for (const s of [-1, 1]) bucket(o, 'bone', T.linen, [xf(lathe2([[0.075, 0.02], [0.08, -0.15], [0.07, -0.42], [0.06, -0.5], [0.0005, -0.51]], 14, (a, y) => 1 + 0.06 * Math.pow(Math.abs(Math.sin(a * 6)), 0.6) + 0.05 * Math.sin(y * 30)), [s * 0.235, 1.44, 0], [0, 0, s * 0.12])]);
      if (kind === 'jack') {
        bucket(o, 'woodDark', T.hide, [lathe2([[0.172, 1.07], [0.176, 1.05], [0.176, 1.02], [0.172, 1.0]], 26, null, 1, 0.66), cbx(0.04, 0.05, 0.01, 0.002, 0, 1.035, 0.118)]);
        if (!wear) bucket(o, 'woodDark', T.hideD, [hl([[0.0005, 1.84], [0.06, 1.83], [0.095, 1.78], [0.105, 1.71], [0.1, 1.705]], 1, 1.06, 16)]);
      } else {
        const R = (a, y) => { const base = y > 1.4 ? 0.2 - (y - 1.4) * 0.6 : y > 1.2 ? 0.2 : 0.2 - (1.2 - y) * 0.06; return base * (1 + 0.004 * Math.sin(a * 2)); };
        bucket(o, 'woodDark', T.oxblood, [lathe2([[0.15, 1.52], [0.2, 1.42], [0.205, 1.3], [0.195, 1.15], [0.19, 1.02], [0.2, 0.9], [0.198, 0.89]], 28, (a, y) => 1 - (Math.abs(Math.sin(a)) > 0.97 && y > 1.38 ? 0.5 : 0), 1, 0.68)]);
        const rv = [];
        for (let j = 0; j < 9; j++) { const y = 0.93 + j * 0.06; for (let i = 0; i < 18; i++) { const a = (i + (j % 2) * 0.5) / 18 * TAU; if (Math.abs(Math.sin(a)) > 0.93) continue; const r = R(a, y) + 0.004; rv.push(ball(0.006, [Math.cos(a) * r, y, Math.sin(a) * r * 0.68], null, 5, 3)); } }
        bucket(o, 'brass', T.brass, rv);
        const h = wear ? null : helm('bascinet'); if (h) for (const [k, m, t] of [['steel', 'iron', T.worn], ['dark', 'dark', null], ['mail', 'iron', T.mail], ['brass', 'brass', T.brass]]) bucket(o, m, t, h[k].map((g) => xf(g, [0, 1.71, 0.0])));
      }
    }
    if (kind === 'plate' && !wear) gearInto(o, 'helm', [0, 1.62, 0.0], [0, 0, 0], 1);
    if (kind === 'sallet') { const h = helm('sallet'); for (const [k, m, t] of [['steel', 'iron', [1.85, 1.82, 1.8]], ['dark', 'dark', null], ['brass', 'brass', T.brass]]) bucket(o, m, t, h[k].map((g) => xf(g, [0, 1.74, 0.0]))); }
    return flush(o, 3);
  }
  FR.STANDS = ['plate', 'sallet', 'mail', 'jack', 'brig', 'half'];
  for (const k of FR.STANDS) PROP['fg_stand_' + k] = () => dress(k);
  for (const k of ['plate', 'mail', 'jack', 'brig']) PROP['fg_wear_' + k] = () => dress(k, true);
  // (bare: the dummy alone, its head on; the merchant's hall dresses it with the piece for sale - levelgen.js LG.shop, game.js buildPedestal)
  PROP.fg_stand_bare = () => { const o = {}; dummy(o, 'bare', true); return flush(o, 3); };
  // the pieces for the legs, the hands and the feet as the merchant's bare dummies show them (game.js buildPedestal), in the dummy's own
  // space (its post at the origin, its front +z), by kind as the harnesses are ('plate' steel, 'mail', 'jack' quilted - hide for
  // leather - and 'brig' riveted hide):
  //   legs   a pair hung from a belt at the dummy's waist, down to the ankles either side of the post, as if worn
  //   hands  a pair of gauntlets on the ends of a wooden bar through the shoulders, hanging fingers down where the hands would be
  //   feet   a pair on a board laid across the stand's cross foot, toes to the front
  function limbs(slot, kind) {
    const o = {};
    const plate = kind === 'plate', mail = kind === 'mail', brig = kind === 'brig';
    const cloth = mail ? ['iron', T.mail] : brig ? ['woodDark', T.oxblood] : plate ? ['iron', T.steel] : ['bone', T.linen];
    const quilt = (a, y) => 1 + (mail ? 0.03 * Math.sin(a * 9 + y * 26) : plate ? 0 : 0.035 * Math.pow(Math.abs(Math.sin(a * 11)), 0.6) + 0.015 * Math.sin(y * 60));
    if (slot === 'legs') {
      // the belt the pair hangs from, and each leg from the hip down to the ankle: thigh, knee, calf
      bucket(o, 'woodDark', T.hideD, [lathe2([[0.15, 0.975], [0.154, 0.96], [0.154, 0.935], [0.15, 0.92]], 26, null, 1, 0.68), cbx(0.045, 0.035, 0.01, 0.002, 0, 0.948, 0.106)]);
      const L = [], rv = [], st = [];
      for (const s of [-1, 1]) {
        const at = [s * 0.085, 0, 0.0], rot = [0, 0, s * 0.03];
        const prof = [[0.08, 0.94], [0.082, 0.86], [0.074, 0.7], [0.06, 0.56], [0.058, 0.5], [0.06, 0.4], [0.054, 0.28], [0.044, 0.16], [0.045, 0.13]];
        L.push(xf(lathe2(prof, 16, quilt, 1, 0.9), at, rot));
        if (plate || brig) {
          // the knee cop and its wing, over the front of the knee
          const kc = ball(0.05, [0, 0.53, 0.04], [1, 0.9, 0.75], 12, 8), wing = xf(hl([[0.0005, 0.012], [0.04, 0.008], [0.05, -0.004], [0.047, -0.008]], 1, 1, 14), [s * 0.045, 0.53, 0.035], [0, 0, HX * s]);
          (plate ? L : rv).push(xf(kc, at, rot), xf(wing, at, rot));
          // the greave over the shin (on the brigandine's hide legs: the plates riveted on it)
          if (brig) { st.push(xf(lathe2([[0.064, 0.44], [0.062, 0.3], [0.05, 0.18], [0.051, 0.16]], 16, null, 1, 0.92), at, rot)); for (let j = 0; j < 4; j++) for (let i = -2; i <= 2; i++) { const a = HX + i * 0.42, y = 0.86 - j * 0.07, r = 0.082 - j * 0.003; rv.push(xf(ball(0.005, [Math.cos(a) * r, y, Math.sin(a) * r * 0.9], null, 5, 3), at, rot)); } }
          if (plate) for (let i = 0; i < 3; i++) L.push(xf(lathe2([[0.064 - i * 0.003, 0.49 - i * 0.03], [0.068 - i * 0.003, 0.47 - i * 0.03], [0.066 - i * 0.003, 0.462 - i * 0.03]], 16, null, 1, 0.9), at, rot));
        }
        if (mail) st.push(xf(lathe2([[0.064, 0.565], [0.066, 0.55], [0.066, 0.53], [0.064, 0.515]], 16, null, 1, 0.9), at, rot));   // (a garter under the knee)
      }
      bucket(o, cloth[0], cloth[1], L);
      if (rv.length) bucket(o, plate ? 'iron' : 'brass', plate ? T.steel : T.brass, rv);
      if (st.length) bucket(o, brig ? 'iron' : 'woodDark', brig ? T.worn : T.hideD, st);
    } else if (slot === 'hands') {
      // the bar through the shoulders, a peg at each end; each piece hangs from its peg, its cuff up
      bucket(o, 'woodDark', T.oakD, [rod([-0.33, 1.36, 0.0], [0.33, 1.36, 0.0], 0.016, 8), ball(0.022, [-0.335, 1.36, 0], null, 8, 6), ball(0.022, [0.335, 1.36, 0], null, 8, 6)]);
      const cuff = [], hand = [], rv = [];
      for (const s of [-1, 1]) {
        const at = [s * 0.3, 1.3, 0.0], rot = [0, s * 0.35, s * 0.06];
        // the cuff, flared, from the wrist up the forearm, its top on the peg
        cuff.push(xf(lathe2([[0.056, 0.06], [0.054, 0.0], [0.048, -0.08], [0.043, -0.15], [0.044, -0.155]], 16, plate ? null : quilt, 1, 0.85), at, rot));
        // the back of the hand and the palm, the fingers down from it a little curled, the thumb at the side
        const hp = [], dy = -0.06;
        hp.push(ball(0.047, [0, -0.17 + dy, 0.0], [0.95, 1, 0.55], 12, 8));
        for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.019; hp.push(tube([[x, -0.2 + dy, 0.004], [x, -0.24 + dy, 0.008], [x, -0.27 + dy, 0.016]], plate ? 0.0095 : 0.0085, 6, 8)); }
        hp.push(tube([[s * -0.04, -0.16 + dy, 0.012], [s * -0.052, -0.19 + dy, 0.026], [s * -0.048, -0.215 + dy, 0.034]], 0.01, 6, 8));
        hand.push(...hp.map((g) => xf(g, at, rot)));
        if (plate) for (let i = 0; i < 3; i++) hand.push(xf(sheet(-0.205 + dy + i * 0.016, -0.192 + dy + i * 0.016, () => 0.047, (x) => 0.026 - x * x * 4, 1, 8, 0.003), at, rot));
        if (brig) for (let i = -1; i <= 1; i++) rv.push(xf(ball(0.005, [i * 0.018, -0.165 + dy, 0.027], null, 5, 3), at, rot));
      }
      bucket(o, cloth[0], cloth[1], cuff);
      bucket(o, plate ? 'iron' : mail ? 'iron' : 'woodDark', plate ? T.steel : mail ? T.mail : brig ? T.hideD : T.hide, hand);
      if (rv.length) bucket(o, 'brass', T.brass, rv);
    } else if (slot === 'feet') {
      // the board on the cross foot, and the pair on it a little apart, toes to the front
      bucket(o, 'woodDark', T.oakL, [cbx(0.5, 0.024, 0.3, 0.004, 0, 0.092, 0.04)]);
      const shaft = [], foot = [], sole = [], rv = [];
      for (const s of [-1, 1]) {
        const x = s * 0.115, y0 = 0.104, rot = [0, s * 0.08, 0];
        shaft.push(xf(lathe2([[0.047, y0 + 0.05], [0.046, y0 + 0.12], [0.05, y0 + 0.24], [0.053, y0 + 0.26]], 16, plate ? null : quilt, 1, 0.92), [x, 0, -0.005], rot));
        // the foot: instep to toe, rounded at the toe; on plate, lames across it
        foot.push(xf(rbx(0.092, 0.075, 0.2, 0.03, 0, y0 + 0.038, 0.05), [x, 0, 0], rot), xf(ball(0.046, [0, y0 + 0.03, 0.15], [1, 0.72, 1.1], 10, 6), [x, 0, 0], rot));
        sole.push(xf(cbx(0.098, 0.014, 0.27, 0.004, 0, y0 + 0.007, 0.06), [x, 0, 0], rot));
        if (plate) for (let i = 0; i < 4; i++) foot.push(xf(sheet(-0.012, 0.012, () => 0.05, (u) => 0.04 - u * u * 6, 1, 8, 0.003).rotateX(-1.1).translate(0, y0 + 0.07 - i * 0.008, 0.03 + i * 0.03), [x, 0, 0], rot));
        if (brig) rv.push(xf(ball(0.04, [0, y0 + 0.032, 0.152], [1.05, 0.7, 1.05], 10, 6), [x, 0, 0], rot));   // (a steel toe cap)
      }
      bucket(o, cloth[0], cloth[1], shaft);
      bucket(o, plate ? 'iron' : 'woodDark', plate ? T.steel : T.hide, foot);
      bucket(o, 'woodDark', T.hideD, sole);
      if (rv.length) bucket(o, 'iron', T.worn, rv);
    }
    return flush(o, 3);
  }
  for (const sl of ['legs', 'hands', 'feet']) for (const k of ['plate', 'mail', 'jack', 'brig']) PROP['fg_wear_' + sl + '_' + k] = () => limbs(sl, k);
  FR.PROPS = Object.keys(PROP);
  // (handed to gfx.js's furniture: made once when first asked for, kept, welded; the carved anvil first among them at the boot)
  if (G.GFX && G.GFX.PROP) Object.assign(G.GFX.PROP, PROP);

  // ---------------- setting it down ----------------
  // W, D: the room's size; cz: the line of the anvil and the master. The anvil's two colliders and w.anvilPos, the master's spot
  // (w.npcSpots) are as they were; everything else stands clear of the walks from the way in to the gates
  FR.build = function (w, W, D, cz) {
    const Pr = G.Props, put = Pr.put, cx = W / 2;
    const col = (x0, y0, z0, x1, y1, z1, surf) => { const c = w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'wood' }); c.vis = true; return c; };
    // the anvil's place: the colliders the anvil always had (what is used is found where it was)
    col(cx - 0.9, 0, cz - 0.4, cx + 0.9, 0.8, cz + 0.4, 'metal').mk = 'iron';
    col(cx - 1.2, 0.8, cz - 0.5, cx + 1.2, 1.0, cz + 0.5, 'metal').mk = 'iron';
    w.anvilPos = new THREE.Vector3(cx, 1.0, cz);
    // the anvil on its block in the middle, the stake to its west, the swage block to its east; the work on it
    put(w, 'fg_block', cx, 0, cz, 0.4);
    put(w, 'fg_anvil', cx + 0.04, 0.62, cz, 0.06);
    put(w, 'fg_anvilwork', cx + 0.04, 0.62, cz, 0.06);
    put(w, 'fg_stake', cx - 0.88, 0, cz + 0.05, 1.1);
    put(w, 'fg_swage', cx + 0.92, 0, cz - 0.02, 0.2);
    w.addLight(cx + 0.38, 1.12, cz + 0.08, { flame: 0, intensity: 1.6, range: 2.4, color: '#ff6a20', emit: false, prio: 0.6, steady: true });
    // the slack tub by the anvil (east), a coal heap by the hearth
    put(w, 'fg_tub', cx + 2.0, 0, cz + 0.55, 0.7); col(cx + 2.0 - 0.36, 0, cz + 0.55 - 0.36, cx + 2.0 + 0.36, 0.58, cz + 0.55 + 0.36);
    // the hearth behind the master to the west: its bed glowing, a flame on it, its light; the bellows on its west side
    const hx = cx - 4.6, hz = cz - 5.2;
    put(w, 'fg_hearth', hx, 0, hz, 0);
    // (its colliders as it is drawn: the base of rubble up to the coping, the breast of stone behind the fire, the hood over it. The fire's
    // front is open between them, too low under the hood for anyone to climb into)
    col(hx - 1.21, 0, hz - 0.76, hx + 1.21, 0.86, hz + 0.8, 'stone');
    col(hx - 1.23, 0.86, hz - 0.79, hx + 1.23, 1.57, hz - 0.45, 'stone');
    col(hx - 1.0, 1.82, hz - 0.71, hx + 1.0, 2.6, hz + 0.61, 'metal');
    w.addLight(hx, 1.3, hz + 0.25, { flame: 0.55, intensity: 14, range: 12, color: '#ff7428', prio: 1.5, fp: new THREE.Vector3(hx, 0.86, hz - 0.02) });
    w.addLight(hx, 1.55, hz + 1.4, { flame: 0, intensity: 4, range: 6, color: '#ff5a18', emit: false, prio: 0.7 });
    put(w, 'fg_bellows', hx - 1.5, 0, hz + 0.12, 0);
    col(hx - 2.97, 0, hz - 0.42, hx - 1.5, 0.86, hz + 0.44); col(hx - 2.26, 0, hz - 0.56, hx - 2.14, 2.15, hz - 0.44);   // (the boards on their trestles; the post of the rocking pole)
    put(w, 'fg_coal', hx + 1.85, 0, hz + 0.6, 0.3); col(hx + 1.35, 0, hz + 0.25, hx + 2.35, 0.3, hz + 0.95, 'stone');
    // the bench and its board behind the master to the east, a brazier for the rivets before it, the grindstone beyond
    const bx = cx + 4.7, bz = cz - 5.0;
    put(w, 'fg_bench', bx, 0, bz, 0);
    // (its top and the board behind it: open under the top between the legs, as a bench is; nobody fits under it)
    col(bx - 1.3, 0.76, bz - 0.56, bx + 1.36, 0.92, bz + 0.44); col(bx - 1.3, 1.07, bz - 0.56, bx + 1.3, 2.25, bz - 0.43);
    w.addLight(bx + 1.12, TOPLIGHT, bz - 0.3, { flame: 0.3, intensity: 3.2, range: 6, prio: 0.8 });
    Pr.brazier(w, cx + 3.8, 0, cz - 2.2, 0.85);
    put(w, 'fg_grind', bx + 2.4, 0, bz + 1.3, -0.35); col(bx + 2.4 - 0.45, 0, bz + 1.3 - 0.45, bx + 2.4 + 0.45, 1.1, bz + 1.3 + 0.45);
    // the stands of armour, close along the walk from the way in to the anvil, turned to it; one more by the anvil, half fitted
    const stands = [[cx - 4.2, cz + 2.6, 'plate'], [cx - 4.5, cz + 5.1, 'mail'], [cx - 4.1, cz + 7.7, 'jack'], [cx + 4.3, cz + 2.4, 'sallet'], [cx + 4.0, cz + 4.9, 'brig'], [cx + 4.4, cz + 7.6, 'plate'], [cx - 2.0, cz - 0.9, 'half']];
    for (const [x, z, k] of stands) {
      const face = Math.atan2(cx - x, (cz + 3.5) - z) + (Pr.hsh(x, z, 3) - 0.5) * 0.35;
      put(w, 'fg_stand_' + k, x, 0, z, face);
      // (the dummy's trunk and what it wears, turned as it stands: under it only the post on its cross foot)
      const [ha, hb, top] = STAND_BOX[k], c = Math.abs(Math.cos(face)), s = Math.abs(Math.sin(face)), ax = ha * c + hb * s, az = ha * s + hb * c;
      col(x - ax, 0.7, z - az, x + ax, top, z + az);
    }
    // further out: the shelf of helms (west), the rack of plate and shields and a box of scrap (east)
    put(w, 'fg_helms', cx - 8.2, 0, cz + 4.6, HX); col(cx - 8.2 - 0.24, 0, cz + 4.6 - 1.0, cx - 8.2 + 0.24, 1.95, cz + 4.6 + 1.0);
    put(w, 'fg_stock', cx + 8.4, 0, cz + 4.4, -HX); col(cx + 8.4 - 0.4, 0, cz + 4.4 - 0.95, cx + 8.4 + 0.25, 1.7, cz + 4.4 + 0.95);
    put(w, 'fg_scrap', cx + 8.1, 0, cz + 7.1, -0.4); col(cx + 8.1 - 0.62, 0, cz + 7.1 - 0.62, cx + 8.1 + 0.62, 1.0, cz + 7.1 + 0.62);
    // the oiling table between the stands on the east side of the walk, long side to it
    { const tx = cx + 2.55, tz = cz + 6.3, ry = HX + 0.12; put(w, 'fg_trestle', tx, 0, tz, ry); const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), hx2 = 0.95 * c + 0.36 * s, hz2 = 0.95 * s + 0.36 * c; col(tx - hx2, 0, tz - hz2, tx + hx2, 0.82, tz + hz2); }
    // coal and scale on the floor about the hearth and the anvil, offcuts by the bench (drawn as instances: small and many)
    const PG = Pr.PG, M4 = Pr.M;
    for (let i = 0; i < 46; i++) {
      const near = i < 30, a = Pr.hsh(i, 1, 121) * TAU, r = (near ? 0.6 + 1.6 * Pr.hsh(i, 2, 122) : 0.4 + 1.3 * Pr.hsh(i, 2, 122)), x = (near ? hx : cx) + Math.cos(a) * r * (near ? 1.4 : 1.2), z = (near ? hz + 0.9 : cz + 0.7) + Math.sin(a) * r * 0.7;
      const s = 0.018 + 0.03 * Pr.hsh(i, 3, 123);
      Pr.inst(w, near ? 'dark' : 'iron', PG.dodeW || PG.dode, M4(x, s * 0.5, z, s, s * 0.6, s, i, i * 2, 0), near ? null : [0.3, 0.28, 0.27]);
    }
    // (the three barrels of the old forge stand by the hearth's west end: the level's dice are drawn for them as they always were)
  };
  const TOPLIGHT = 0.9 + 0.035 + 0.1;
  // each stand's trunk as dressed: half its width across the shoulders (arms, pauldrons), half its depth, the top of its head
  const STAND_BOX = { plate: [0.3, 0.2, 2.0], sallet: [0.24, 0.2, 1.92], mail: [0.34, 0.2, 1.97], jack: [0.34, 0.14, 1.84], brig: [0.34, 0.2, 1.97], half: [0.2, 0.15, 1.62] };

  // ---------------- the master ----------------
  FR.keeper = function () {
    const AV = G.avatar; if (!AV || !AV.buildFigure) return null;
    const F = AV.buildFigure(), J = F.J, M = J.M, PG = G.Props.PG, GE = AV.geo();
    // a shirt of undyed wool, dark breeches, hide gauntlets and boots; the hair and the beard going grey
    M.suit.color.setHex(0x4e4436); M.glove.color.setHex(0x3e2b1d); M.boot.color.setHex(0x2a2018); M.hair.color.setHex(0x3c3630); M.skin.color.setHex(0x8e5c46);
    const TX = (n) => (G.GFX && G.GFX.tex ? G.GFX.tex(n) : null);
    const mat = (col, tex, uvk, o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.82 }, o || {})); const t = tex && TX(tex); if (t) { m.map = t.map; m.normalMap = t.normalMap; m.roughnessMap = t.orm; m.aoMap = t.orm; m.userData.uvk = uvk; } return m; };
    const lea = mat(0x4f3422, 'leather', 4), leaD = mat(0x2c1d13, 'leather', 5), breech = mat(0x2a2622, 'weave', 8), roll = mat(0x5a4e3e, 'weave', 8), hair = mat(0x4a433b, null, 0, { roughness: 0.95 });
    const iron = mat(0x55524f, null, 0, { metalness: 0.75, roughness: 0.45 }), wood = mat(0x6a5038, null, 0, { roughness: 0.7 }), skin = M.skin;
    // what is put on, gathered by joint and material and merged: a mesh or two a joint
    const bags = new Map();
    const put = (joint, m, g) => { const k = joint.uuid + m.uuid; if (!bags.has(k)) bags.set(k, { joint, m, list: [] }); bags.get(k).list.push(g); };
    const S = (g, sx, sy, sz, x, y, z, rx, ry, rz) => xf(g.clone(), [x || 0, y || 0, z || 0], [rx || 0, ry || 0, rz || 0], [sx, sy, sz]);
    // the sleeves rolled to the elbow: bare forearms, the roll of the sleeve; gauntlet cuffs of hide
    for (const A of J.arms) {
      put(A.el, skin, S(PG.sph, 0.054, 0.135, 0.058, 0, -0.1, 0.004)); put(A.el, skin, S(PG.cyl8, 0.044, 0.22, 0.046, 0, -0.17, 0));
      put(A.el, roll, S(GE.tube, 0.066, 0.05, 0.068, 0, -0.01, 0)); put(A.el, roll, S(GE.ring, 0.066, 0.066, 0.12, 0, -0.035, 0, HX)); put(A.el, roll, S(GE.ring, 0.068, 0.068, 0.14, 0, 0.012, 0, HX));
      put(A.hand, leaD, S(GE.cuff, 0.058, 0.09, 0.06, 0, 0.05, 0)); put(A.hand, leaD, S(GE.ring, 0.058, 0.06, 0.16, 0, 0.005, 0, HX));
    }
    // breeches over the legs to the boots
    for (const Lg of J.legs) { put(Lg.hip, breech, S(PG.sph, 0.096, 0.255, 0.104, 0, -0.19, 0.005)); put(Lg.kn, breech, S(PG.cyl8, 0.056, 0.2, 0.06, 0, -0.1, -0.004)); put(Lg.kn, breech, S(PG.sph, 0.068, 0.14, 0.076, 0, -0.1, -0.012)); }
    // the apron of hide from the breast to below the knee, its neck strap and its ties, a pocket with a pair of punches in it
    {
      const prof = [[0.46, 0.098], [0.4, 0.122], [0.33, 0.14], [0.2, 0.146], [0.1, 0.14], [-0.02, 0.148], [-0.14, 0.15], [-0.3, 0.152], [-0.48, 0.15], [-0.62, 0.152]];
      const fz = (y) => { for (let i = 0; i + 1 < prof.length; i++) { const a = prof[i], b = prof[i + 1]; if (y <= a[0] && y >= b[0]) { const t = (a[0] - y) / (a[0] - b[0]); return a[1] + (b[1] - a[1]) * t; } } return 0.15; };
      const Y0 = -0.62, Y1 = 0.46, wf = (v) => { const y = Y0 + (Y1 - Y0) * v; return y > 0.12 ? 0.11 + (0.46 - y) * 0.18 : y > 0.0 ? 0.172 + (0.12 - y) * 0.45 : 0.226 + Math.min(0.03, -y * 0.05); };
      const zf = (x, v) => { const y = Y0 + (Y1 - Y0) * v; return fz(y) + 0.008 - x * x * (y < -0.1 ? 0.55 : 1.5) + Math.sin(x * 26 + 0.5) * 0.006 * Math.max(0, -y - 0.1); };
      put(J.chest, lea, sheet(Y0, Y1, wf, zf, 20, 12, 0.008, (u) => 0.012 * Math.sin(u * 4 + 1)));
      put(J.chest, leaD, tube([[0.1, 0.45, 0.11], [0.12, 0.54, 0.06], [0.07, 0.6, -0.04], [0, 0.6, -0.08], [-0.07, 0.6, -0.04], [-0.12, 0.54, 0.06], [-0.1, 0.45, 0.11]], 0.009, 5, 20));
      const belt = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI; belt.push([Math.cos(a) * 0.2, 0.06, 0.02 - Math.sin(a) * 0.16]); } put(J.chest, leaD, tube(belt, 0.009, 5, false));
      put(J.chest, leaD, tube([[0.0, 0.06, -0.14], [0.03, 0.02, -0.16], [0.05, -0.1, -0.15]], 0.008, 4, 6)); put(J.chest, leaD, tube([[0.0, 0.06, -0.14], [-0.04, 0.02, -0.16], [-0.06, -0.12, -0.15]], 0.008, 4, 6));
      put(J.chest, leaD, sheet(-0.2, -0.06, () => 0.08, (x) => fz(-0.13) + 0.016 - x * x * 1.2, 2, 4, 0.004));
      put(J.chest, iron, S(PG.cyl8, 0.007, 0.12, 0.007, 0.03, -0.05, 0.172, 0, 0, 0.1)); put(J.chest, iron, S(PG.cyl8, 0.006, 0.1, 0.006, 0.05, -0.06, 0.17, 0, 0, -0.08));
    }
    // a beard full and square, a moustache, brows; the hair cropped
    put(J.head, hair, S(PG.sph, 0.08, 0.072, 0.052, 0, 0.025, 0.082)); put(J.head, hair, S(PG.sph, 0.05, 0.05, 0.04, 0, -0.025, 0.092));
    for (const s of [-1, 1]) { put(J.head, hair, S(PG.sph, 0.03, 0.065, 0.045, s * 0.072, 0.07, 0.058)); put(J.head, hair, S(PG.sph, 0.03, 0.012, 0.016, s * 0.022, 0.074, 0.114, 0, 0, s * 0.35)); put(J.head, hair, S(PG.box, 0.036, 0.009, 0.012, s * 0.042, 0.158, 0.1, 0.2, 0, -s * 0.12)); }
    // the hammer hanging from his right hand by the end of its haft, tongs hanging from the left
    const hm = hammer('cross', 0.38); const RH = J.arms[0].hand;
    for (const g of hm.wood) put(RH, wood, xf(g, [0, 0.0, 0.01], [Math.PI, 0, 0]));
    for (const g of hm.iron) put(RH, iron, xf(g, [0, 0.0, 0.01], [Math.PI, 0, 0]));
    const LH = J.arms[1].hand;
    for (const g of tongs(0.5, 0.015)) put(LH, iron, xf(g, [0.0, -0.035, 0.0], [Math.PI, 0, 0]));
    for (const b of bags.values()) { const mesh = new THREE.Mesh(GEO().merge(b.list), b.m); mesh.castShadow = true; b.joint.add(mesh); }
    // the stance: the weight on one leg, both arms easy at his sides
    const root = new THREE.Group(); root.add(F.root);
    const pose = { rsh: [-0.08, 0, 0.1], rel: [-0.3, 0.1, 0], lsh: [0.05, 0, -0.1], lel: [-0.2, 0, 0] };
    const rot = (o, a) => o.rotation.set(a[0], a[1], a[2]);
    rot(J.arms[0].sh, pose.rsh); rot(J.arms[0].el, pose.rel); rot(J.arms[1].sh, pose.lsh); rot(J.arms[1].el, pose.lel);
    J.legs[0].hip.rotation.set(0.02, 0, 0.04); J.legs[1].hip.rotation.set(-0.05, 0, -0.03); J.legs[1].kn.rotation.set(0.1, 0, 0);
    J.body.rotation.z = 0.02;
    let look = 0, lookP = 0;
    const m = {
      group: root, J, cols: [],
      animate(a) {
        const t = a.t || 0, P = G.player;
        // breathing, the weight shifting slowly
        J.chest.rotation.x = 0.03 * Math.sin(t * 1.5); J.body.rotation.z = 0.02 + 0.012 * Math.sin(t * 0.31);
        // he looks at whoever is near (turned no further than his neck goes)
        if (P && P.pos) {
          root.updateMatrixWorld(); const dx = P.pos.x - root.position.x, dz = P.pos.z - root.position.z, d = Math.hypot(dx, dz);
          const want = d < 9 ? Math.max(-1.0, Math.min(1.0, Math.atan2(dx, dz) - root.rotation.y)) : 0.25 * Math.sin(t * 0.2);
          const wantP = d < 9 ? Math.max(-0.3, Math.min(0.25, -Math.atan2((P.pos.y + 1.6) - 1.65, Math.max(0.5, d)))) : 0.1;
          look += (want - look) * 0.06; lookP += (wantP - lookP) * 0.06;
          J.head.rotation.set(lookP, look * 0.75, 0); J.chest.rotation.y = look * 0.25;
        }
        // now and then he lifts the hammer, turns it in his hand and looks it over
        const ph = (t % 7.3) / 7.3, k = ph < 0.25 ? Math.sin(ph / 0.25 * Math.PI) : 0;
        J.arms[0].sh.rotation.set(pose.rsh[0] - 0.25 * k, pose.rsh[1], pose.rsh[2]);
        J.arms[0].el.rotation.set(pose.rel[0] - 1.2 * k, pose.rel[1] + 0.5 * k, pose.rel[2]);
        J.arms[0].hand.rotation.set(-1.6 * k, -0.5 * k, 0.2 * k);
      },
    };
    return m;
  };

  // ---------------- the moment on the workshop's screen ----------------
  // kind: 'roll' (a re-roll: three blows, sparks), 'apply' (a candidate taken: one heavy blow and the quench), 'fix' (a repair: blows
  // and the planishing taps). root: the screen's panel (forge.js) - the piece's head on it glows white and cools, sparks fly from it
  FR.strike = function (kind, root) {
    if (G.sfx && G.sfx.forge) G.sfx.forge(kind); else if (G.sfx) G.sfx.ui('level');
    if (!root || !root.isConnected) return;
    const hd = root.querySelector('.fg-hd'), ic = hd && hd.querySelector('.fg-hic');
    const blows = kind === 'roll' ? [0, 160, 430] : kind === 'apply' ? [0] : [0, 190, 320, 420, 500];
    // the panel jolts with each blow
    for (const [i, ms] of blows.entries()) setTimeout(() => { if (!root.isConnected) return; root.classList.remove('fgx-jolt'); void root.offsetWidth; root.style.setProperty('--fgx-j', (i === blows.length - 1 && kind !== 'fix' ? 3 : 1.6) + 'px'); root.classList.add('fgx-jolt'); }, ms);
    if (ic) { ic.classList.remove('fgx-hot', 'fgx-hot2'); void ic.offsetWidth; ic.classList.add(kind === 'apply' ? 'fgx-hot2' : 'fgx-hot'); }
    // sparks from the piece: a burst on each heavy blow
    const host = hd || root;
    const burst = (n, big) => {
      if (!host.isConnected) return;
      const r = (ic || host).getBoundingClientRect(), pr = root.getBoundingClientRect(), x0 = r.left + r.width / 2 - pr.left, y0 = r.top + r.height / 2 - pr.top;
      for (let i = 0; i < n; i++) {
        const s = document.createElement('i'); s.className = 'fgx-sp';
        const a = -Math.PI * (0.1 + 0.8 * Math.random()) + (Math.random() < 0.2 ? Math.PI * 0.9 : 0), v = (big ? 90 : 60) + Math.random() * (big ? 170 : 110);
        s.style.cssText = `left:${x0}px;top:${y0}px;--dx:${Math.cos(a) * v}px;--dy:${Math.sin(a) * v}px;--dr:${(Math.random() * 2 - 1) * 40}deg;--t:${0.35 + Math.random() * 0.5}s;--w:${1 + Math.random() * 2.2}px`;
        root.appendChild(s); setTimeout(() => s.remove(), 1000);
      }
    };
    blows.forEach((ms, i) => setTimeout(() => burst(kind === 'fix' && i > 1 ? 4 : i === blows.length - 1 ? 26 : 12, i === blows.length - 1), ms));
    // the slot just taken glows with it; the mended piece's bar runs up bright
    if (kind === 'apply') { const sl = root.querySelector('.fg-slot.on') || root.querySelector('.fg-slots .fg-slot'); if (sl) { sl.classList.remove('fgx-set'); void sl.offsetWidth; sl.classList.add('fgx-set'); } }
    if (kind === 'fix') { const bar = root.querySelector('.fg-durbig i'); if (bar) { bar.classList.remove('fgx-mend'); void bar.offsetWidth; bar.classList.add('fgx-mend'); } }
  };
  const css = document.createElement('style');
  css.textContent = `
.fg-panel { position: relative; }
.fg-note .fg-free { color: #9fe08a; font-weight: 700; }
.fg-panel.fgx-jolt { animation: fgxJolt .16s cubic-bezier(.3,.7,.4,1); }
@keyframes fgxJolt { 0% { transform: translate(0, 0); } 30% { transform: translate(calc(var(--fgx-j, 2px) * -0.6), var(--fgx-j, 2px)); } 65% { transform: translate(calc(var(--fgx-j, 2px) * 0.4), calc(var(--fgx-j, 2px) * -0.35)); } 100% { transform: none; } }
.fg-hic.fgx-hot, .fg-hic.fgx-hot2 { position: relative; }
.fg-hic.fgx-hot > *, .fg-hic.fgx-hot2 > * { animation: fgxHot 1.5s ease-out both; }
.fg-hic.fgx-hot2 > * { animation-duration: 2.1s; }
.fg-hic.fgx-hot::after, .fg-hic.fgx-hot2::after { content: ''; position: absolute; inset: -6px; border-radius: 50%; pointer-events: none; background: radial-gradient(circle, rgba(255,214,150,0.85), rgba(255,120,40,0.45) 38%, rgba(160,40,10,0) 70%); mix-blend-mode: screen; animation: fgxGlow 1.4s ease-out both; }
.fg-hic.fgx-hot2::after { animation-duration: 2s; }
@keyframes fgxHot { 0% { filter: sepia(1) saturate(6) hue-rotate(-12deg) brightness(2.6) drop-shadow(0 0 10px #ffb860); } 35% { filter: sepia(1) saturate(5) hue-rotate(-22deg) brightness(1.7) drop-shadow(0 0 8px #ff7a28); } 100% { filter: none; } }
@keyframes fgxGlow { 0% { opacity: 1; transform: scale(0.7); } 25% { opacity: 0.9; transform: scale(1.15); } 100% { opacity: 0; transform: scale(1.3); } }
.fgx-sp { position: absolute; z-index: 30; width: var(--w, 2px); height: calc(var(--w, 2px) * 4.5); border-radius: 1px; pointer-events: none; background: linear-gradient(180deg, #fff6d8, #ffb24a 45%, rgba(255,90,20,0)); box-shadow: 0 0 6px rgba(255,170,70,0.9); transform-origin: 50% 0;
  animation: fgxSpark var(--t, .6s) cubic-bezier(.2,.6,.5,1) forwards; }
@keyframes fgxSpark { 0% { opacity: 1; transform: translate(0, 0) rotate(var(--dr)); } 70% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--dx), calc(var(--dy) + 70px)) rotate(var(--dr)) scaleY(0.4); } }
.fg-slot.fgx-set { animation: fgxSet 1.6s ease-out; }
@keyframes fgxSet { 0% { box-shadow: 0 0 0 1px #fff0c8, 0 0 26px rgba(255,170,80,0.95), inset 0 0 18px rgba(255,150,60,0.6); border-color: #ffe2a0; } 45% { box-shadow: 0 0 0 1px #ffb060, 0 0 16px rgba(255,120,50,0.55), inset 0 0 10px rgba(255,120,50,0.3); } 100% { } }
.fg-durbig i.fgx-mend::after { animation: fgxMend 1.1s ease-out; }
@keyframes fgxMend { 0% { filter: brightness(2.4) saturate(0.4); box-shadow: 0 0 14px #ffd8a0; } 100% { filter: none; } }
`;
  document.head.appendChild(css);
})();
