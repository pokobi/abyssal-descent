'use strict';
// The training hall (修練場): a stele of carved forms, where coins buy a skill's next level; the hall's dressing (a sanded floor in a
// timber curb, a pell, a straw man, an archery butt, wooden swords, lamps), the moment of a level gained, and the hands going through a
// form once the stele is left. Built by levelgen.js LG.room (R3.build), set up by game.js enterArea (R3.setup); the purchase itself is
// areas.js AR.skillUp, its toast carrying the hall's own icon.
(function () {
  const R3 = (G.Rooms3 = {});
  R3.KINDS = ['dojo'];
  R3.TYPES = { dojo: { name: '修練場', icon: '🤺', hint: 'スキルを鍛える・初回無料', color: '#d8c49a', w: 2.0, min: 3 } };
  Object.assign(G.Areas.TYPES, R3.TYPES);
  for (const k of R3.KINDS) if (!G.Areas.ROOMS.includes(k)) G.Areas.ROOMS.push(k);

  // ---------------------------------------------------------------- small tools
  const hsh = (x, z, k) => { const s = Math.sin(x * 127.1 + z * 311.7 + (k || 0) * 74.7) * 43758.5453; return s - Math.floor(s); };
  // smooth value noise on a lattice of `cell` metres (0..1)
  const vn = (x, z, cell, k) => {
    const u = x / cell, v = z / cell, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    const a = hsh(i, j, k), b = hsh(i + 1, j, k), c = hsh(i, j + 1, k), d = hsh(i + 1, j + 1, k);
    const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
    return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
  };
  let _e, _q, _p, _s;
  // a placement: position, Euler turn (XYZ), scale
  const m4 = (x, y, z, rx, ry, rz, sx, sy, sz) => {
    if (!_e) { _e = new THREE.Euler(); _q = new THREE.Quaternion(); _p = new THREE.Vector3(); _s = new THREE.Vector3(); }
    _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e); _p.set(x, y, z);
    const a = sx === undefined ? 1 : sx; _s.set(a, sy === undefined ? a : sy, sz === undefined ? a : sz);
    return new THREE.Matrix4().compose(_p, _q, _s);
  };
  // a frame of its own (a prop turned as a whole): its parts are placed in it
  const frame = (x, y, z, ry) => { const B = m4(x, y, z, 0, ry); return (lx, ly, lz, rx, ryy, rz, sx, sy, sz) => B.clone().multiply(m4(lx, ly, lz, rx, ryy, rz, sx, sy, sz)); };
  const geo = (w, mk, g, M, tint, su, sv) => w.batch.geo(mk, g, M, { tint, su: su || 1, sv: sv || 1 });
  // the texture laid round a turned or bent shape this many times over (a lathe's uv run 0..1 once round and once along)
  const uvx = (g, su, sv) => { const u = g.attributes.uv; if (u) for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * su, u.getY(i) * sv); return g; };
  // a mesh of one of the hall's own materials (sand, straw, sacking, the stele's stone): set into the world as it is finalised
  const own = (w, g, mat, M, o) => {
    w.deferred.push((grp) => {
      const m = new THREE.Mesh(g, mat); if (M) m.applyMatrix4(M);
      m.castShadow = !(o && o.noCast); m.receiveShadow = true;
      if (o && o.ref) o.ref(m);
      grp.add(m);
    });
  };

  // ---------------------------------------------------------------- the stele's face: carved forms, gold in the cuts
  // Six figures in two columns (a high guard, a lunge, a throw, a low sweep, a palm struck out, a knee and a planted sword) under the
  // two characters 修練, all cut into the stone and the cuts laid with gold leaf, worn. Three pictures of one drawing: the colour, the
  // height (the cuts low, the frame raised) and the glow (the cuts alone, lit when a level is gained).
  const PW = 448, PH = 704; // (1.4 m x 2.2 m)
  const POSES = [
    { h: [0.5, 0.17], s: [[0.5, 0.24, 0.5, 0.55], [0.5, 0.29, 0.4, 0.2, 0.47, 0.11], [0.5, 0.29, 0.6, 0.2, 0.53, 0.11], [0.5, 0.11, 0.84, 0.03], [0.46, 0.15, 0.54, 0.07], [0.5, 0.55, 0.38, 0.73, 0.33, 0.93], [0.5, 0.55, 0.62, 0.72, 0.68, 0.93]] },
    { h: [0.36, 0.27], s: [[0.38, 0.33, 0.36, 0.58], [0.39, 0.36, 0.58, 0.38, 0.73, 0.38], [0.73, 0.38, 0.97, 0.37], [0.74, 0.32, 0.74, 0.44], [0.37, 0.36, 0.25, 0.32, 0.16, 0.24], [0.36, 0.58, 0.56, 0.7, 0.62, 0.93], [0.36, 0.58, 0.24, 0.76, 0.1, 0.93]] },
    { h: [0.5, 0.19], s: [[0.5, 0.26, 0.52, 0.56], [0.49, 0.29, 0.34, 0.22, 0.25, 0.13], [0.51, 0.29, 0.66, 0.34, 0.78, 0.29], [0.52, 0.56, 0.4, 0.74, 0.32, 0.93], [0.52, 0.56, 0.64, 0.73, 0.72, 0.93]], o: [0.21, 0.09, 0.05] },
    { h: [0.36, 0.4], s: [[0.39, 0.46, 0.5, 0.66], [0.4, 0.49, 0.56, 0.58, 0.66, 0.66], [0.41, 0.5, 0.52, 0.62, 0.64, 0.68], [0.65, 0.67, 0.95, 0.86], [0.5, 0.66, 0.34, 0.78, 0.26, 0.93], [0.5, 0.66, 0.66, 0.8, 0.72, 0.93]], arc: [0.5, 0.62, 0.42, 0.25, 1.15] },
    { h: [0.42, 0.2], s: [[0.43, 0.27, 0.45, 0.56], [0.44, 0.3, 0.6, 0.31, 0.76, 0.3], [0.76, 0.3, 0.81, 0.25], [0.76, 0.3, 0.82, 0.3], [0.76, 0.3, 0.81, 0.35], [0.43, 0.3, 0.34, 0.41, 0.4, 0.5], [0.45, 0.56, 0.34, 0.74, 0.26, 0.93], [0.45, 0.56, 0.58, 0.74, 0.62, 0.93]], rays: [[0.87, 0.22, 0.93, 0.17], [0.88, 0.3, 0.96, 0.3], [0.87, 0.38, 0.93, 0.43]] },
    { h: [0.42, 0.35], s: [[0.43, 0.42, 0.45, 0.65], [0.44, 0.45, 0.54, 0.53, 0.6, 0.49], [0.44, 0.46, 0.52, 0.55, 0.6, 0.51], [0.62, 0.44, 0.62, 0.93], [0.55, 0.5, 0.69, 0.5], [0.45, 0.65, 0.3, 0.68, 0.3, 0.93], [0.45, 0.65, 0.5, 0.93, 0.76, 0.92]] },
  ];
  function relief() {
    const mk = () => { const c = document.createElement('canvas'); c.width = PW; c.height = PH; return c; };
    const cCol = mk(), cH = mk(), cGl = mk();
    const col = cCol.getContext('2d'), hg = cH.getContext('2d'), gl = cGl.getContext('2d');
    // the stone: dark, a little warm, flecked; the raised frame catches more light than the sunk field
    col.fillStyle = '#211f1c'; col.fillRect(0, 0, PW, PH);
    for (let i = 0; i < 2600; i++) { const x = hsh(i, 1, 3) * PW, y = hsh(i, 2, 3) * PH, r = 0.6 + hsh(i, 3, 3) * 2.2, l = hsh(i, 4, 3); col.fillStyle = l > 0.5 ? `rgba(120,112,100,${0.05 + l * 0.08})` : `rgba(10,8,6,${0.06 + l * 0.12})`; col.fillRect(x, y, r, r); }
    hg.fillStyle = 'rgb(140,140,140)'; hg.fillRect(0, 0, PW, PH);
    gl.fillStyle = '#000'; gl.fillRect(0, 0, PW, PH);
    // the frame: a raised border, a cut line just inside it
    const B = 20;
    hg.fillStyle = 'rgb(205,205,205)'; hg.fillRect(0, 0, PW, B); hg.fillRect(0, PH - B, PW, B); hg.fillRect(0, 0, B, PH); hg.fillRect(PW - B, 0, B, PH);
    col.fillStyle = 'rgba(96,90,82,0.35)'; col.fillRect(0, 0, PW, B); col.fillRect(0, PH - B, PW, B); col.fillRect(0, 0, B, PH); col.fillRect(PW - B, 0, B, PH);
    // a cut: dark in the height (soft-edged, as a chisel leaves it), gold in the colour, lit in the glow
    const GOLD = '#6a4e22';
    const cut = (draw, lw) => {
      hg.save(); hg.strokeStyle = hg.fillStyle = 'rgb(70,70,70)'; hg.lineWidth = lw + 6; hg.lineCap = hg.lineJoin = 'round'; hg.filter = 'blur(2px)'; draw(hg, lw + 6); hg.restore();
      hg.save(); hg.strokeStyle = hg.fillStyle = 'rgb(28,28,28)'; hg.lineWidth = lw; hg.lineCap = hg.lineJoin = 'round'; draw(hg, lw); hg.restore();
      col.save(); col.strokeStyle = col.fillStyle = '#1e1a16'; col.lineWidth = lw + 2; col.lineCap = col.lineJoin = 'round'; draw(col, lw + 2); col.restore();
      col.save(); col.strokeStyle = col.fillStyle = GOLD; col.lineWidth = Math.max(1, lw - 2); col.lineCap = col.lineJoin = 'round'; draw(col, lw - 2); col.restore();
      gl.save(); gl.strokeStyle = gl.fillStyle = '#fff'; gl.lineWidth = Math.max(1, lw - 3); gl.lineCap = gl.lineJoin = 'round'; draw(gl, lw - 3); gl.restore();
    };
    const line = (pts) => (g) => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); };
    const rect = (x, y, w, h) => (g) => { g.strokeRect(x, y, w, h); };
    cut(rect(28, 28, PW - 56, PH - 56), 3);
    // the title: 修練, cut deep
    const title = (g, lw) => { g.font = '900 78px "Noto Serif JP","Yu Mincho","MS Mincho",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('修 練', PW / 2, 88); if (lw > 4) { g.lineWidth = 3; g.strokeText('修 練', PW / 2, 88); } };
    cut(title, 6);
    cut(line([60, 146, PW - 60, 146]), 3); cut(line([60, 154, PW - 60, 154]), 2);
    // the six forms
    const X0 = 40, Y0 = 168, CW = (PW - 80) / 2, CH = (PH - 40 - Y0) / 3;
    cut(line([PW / 2, Y0 + 6, PW / 2, PH - 46]), 2);
    for (let r = 1; r < 3; r++) cut(line([X0 + 8, Y0 + r * CH, PW - X0 - 8, Y0 + r * CH]), 2);
    POSES.forEach((ps, i) => {
      const cx = X0 + (i % 2) * CW, cy = Y0 + Math.floor(i / 2) * CH, mx = 0.12 * CW, my = 0.1 * CH, sw = CW - 2 * mx, sh = CH - 2 * my;
      const P = (x, y) => [cx + mx + x * sw, cy + my + y * sh];
      for (const s of ps.s) { const pts = []; for (let k = 0; k < s.length; k += 2) pts.push(...P(s[k], s[k + 1])); cut(line(pts), s === ps.s[0] ? 13 : s.length === 4 ? 5 : 9); } // (the trunk thickest, the limbs, then a blade or a guard thin)
      cut((g) => { const [x, y] = P(ps.h[0], ps.h[1]); g.beginPath(); g.arc(x, y, sw * 0.075, 0, Math.PI * 2); g.fill(); }, 8);
      if (ps.o) cut((g) => { const [x, y] = P(ps.o[0], ps.o[1]); g.beginPath(); g.arc(x, y, sw * ps.o[2], 0, Math.PI * 2); g.stroke(); }, 4);
      if (ps.arc) cut((g) => { const [x, y] = P(ps.arc[0], ps.arc[1]); g.setLineDash([10, 9]); g.beginPath(); g.arc(x, y, sw * ps.arc[2], ps.arc[3], ps.arc[4]); g.stroke(); }, 3);
      if (ps.rays) for (const q of ps.rays) cut(line([...P(q[0], q[1]), ...P(q[2], q[3])]), 3);
      cut(line([...P(0.04, 0.97), ...P(0.96, 0.97)]), 2);
    });
    // wear: the gold gone from the cuts in places, rain run down the face, chips off the frame
    for (let i = 0; i < 420; i++) { const x = hsh(i, 7, 5) * PW, y = hsh(i, 8, 5) * PH, r = 1 + hsh(i, 9, 5) * 3.5; col.fillStyle = `rgba(30,27,24,${0.3 + hsh(i, 10, 5) * 0.4})`; col.beginPath(); col.ellipse(x, y, r * (0.6 + hsh(i, 19, 5)), r, hsh(i, 20, 5) * 3, 0, Math.PI * 2); col.fill(); }
    for (let i = 0; i < 34; i++) { const x = hsh(i, 11, 6) * PW, y0 = hsh(i, 12, 6) * PH * 0.5, len = 80 + hsh(i, 13, 6) * 320, g = col.createLinearGradient(0, y0, 0, y0 + len); g.addColorStop(0, 'rgba(20,18,16,0)'); g.addColorStop(0.3, `rgba(20,18,16,${0.08 + hsh(i, 14, 6) * 0.1})`); g.addColorStop(1, 'rgba(20,18,16,0)'); col.fillStyle = g; col.fillRect(x, y0, 2 + hsh(i, 15, 6) * 5, len); }
    for (let i = 0; i < 18; i++) { const e = Math.floor(hsh(i, 16, 7) * 4), t = hsh(i, 17, 7), r = 3 + hsh(i, 18, 7) * 7, x = e < 2 ? t * PW : e === 2 ? r * 0.6 : PW - r * 0.6, y = e < 2 ? (e === 0 ? r * 0.6 : PH - r * 0.6) : t * PH; hg.fillStyle = 'rgb(120,120,120)'; hg.beginPath(); hg.arc(x, y, r, 0, Math.PI * 2); hg.fill(); col.fillStyle = 'rgba(28,25,22,0.6)'; col.beginPath(); col.arc(x, y, r, 0, Math.PI * 2); col.fill(); }
    const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    return { map: tex(cCol, true), bump: tex(cH, false), glow: tex(cGl, true) };
  }

  // ---------------------------------------------------------------- the hall's own materials (made once, kept: the next hall uses them)
  let MAT = null;
  // sand seen from a step away: a fine even grain, light and dark specks, nothing larger (the larger changes are the floor's own, in
  // the colours of its corners); it repeats every half metre and no repeat can be seen in it
  function grain() {
    const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d'); g.fillStyle = 'rgb(206,206,206)'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 9000; i++) { const x = hsh(i, 1, 23) * n, y = hsh(i, 2, 23) * n, r = 0.5 + hsh(i, 3, 23) * 1.4, l = hsh(i, 4, 23); g.fillStyle = l > 0.55 ? `rgba(255,250,240,${0.12 + l * 0.18})` : `rgba(70,62,52,${0.1 + l * 0.3})`; g.fillRect(x, y, r, r); }
    for (let i = 0; i < 160; i++) { const x = hsh(i, 5, 23) * n, y = hsh(i, 6, 23) * n, r = 1.2 + hsh(i, 7, 23) * 2; g.fillStyle = `rgba(60,52,44,${0.3 + hsh(i, 8, 23) * 0.3})`; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,248,235,0.35)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.45, 0, Math.PI * 2); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  }
  function mats() {
    if (MAT) return MAT;
    const X = G.GFX, tx = (n) => { try { return X && X.tex ? X.tex(n) : null; } catch (e) { return null; } };
    const soil = tx('dsoil'), weave = tx('weave'), smooth = G.Tex && G.Tex.tex && G.Tex.tex.smooth;
    const std = (o, t, ns) => {
      const m = new THREE.MeshStandardMaterial(Object.assign(t && t.map ? { map: t.map, normalMap: t.normalMap || null } : {}, t && t.orm ? { roughnessMap: t.orm, aoMap: t.orm } : {}, o));
      if (ns && m.normalMap) m.normalScale.set(ns, ns);
      m.envMapIntensity = 0.35; return m;
    };
    const R = relief();
    MAT = {
      sand: new THREE.MeshStandardMaterial({ color: 0x9c8462, roughness: 1, vertexColors: true, map: grain(), normalMap: soil && soil.normalMap || null }),
      straw: std({ color: 0xc9a85c, roughness: 1 }, weave, 1.2),
      sack: std({ color: 0x8c7452, roughness: 1 }, weave, 1),
      rope: std({ color: 0x6e5c40, roughness: 1 }, weave, 1.4),
      stone: std({ color: 0x2a2724, roughness: 0.93 }, smooth, 0.9),
      face: new THREE.MeshStandardMaterial({ map: R.map, bumpMap: R.bump, bumpScale: 2.2, emissive: 0xffb048, emissiveMap: R.glow, emissiveIntensity: 0, roughness: 0.86, metalness: 0 }),
      paint: [0x4e2419, 0x7a6230, 0x1e1a17, 0x857a62].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.97, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
      scratch: new THREE.MeshStandardMaterial({ color: 0x4a3c2a, roughness: 1, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    };
    MAT.face.envMapIntensity = 0.3; MAT.sand.envMapIntensity = 0.25;
    if (MAT.sand.normalMap) MAT.sand.normalScale.set(1.1, 1.1);
    return MAT;
  }

  // ---------------------------------------------------------------- the hall
  // The middle of the room (LG.room: 40 x 34, the way in at z 29.5 looking north to the gates at z 0): a floor of sand in a timber
  // curb, open at its south and north ends; north of it the stele on a dais of two steps between two iron lamp stands; in the sand a
  // pell and a straw man, a ring scratched for footwork between them; to the east an archery butt and a bench with a bucket, to the
  // west a stand of wooden swords, and the racks of arms on the side walls. Nothing of it hangs on the walls: it stands the same in the
  // stone hall and in every field's own shell round the room (field_rooms.js).
  const SX0 = 12.5, SX1 = 27.5, SZ0 = 12.6, SZ1 = 23.4, SY = 0.05; // (the sand: its top a hand's breadth under the curb's)
  const STELE = { x: 20, z: 9.85, y: 0.4, d: 0.46 };
  R3.build = function (w, kind, W, D, cz) {
    const M = mats(), Pr = G.Props, PG = Pr.PG, Geo = G.GFX.Geo;
    // a lamp: an iron shaft on three feet, a fire basket on top
    const lamp = (x, z, top, s) => {
      geo(w, 'iron', Geo.lathe([[0.075, 0], [0.06, 0.06], [0.04, 0.12], [0.035, top - 0.2], [0.05, top - 0.12], [0.03, top - 0.06], [0.06, top]], 10), m4(x, 0, z), [0.6, 0.58, 0.56]);
      for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.3; geo(w, 'iron', Geo.rod([Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36], [Math.cos(a) * 0.05, 0.3, Math.sin(a) * 0.05], 0.022, 6), m4(x, 0, z), [0.55, 0.53, 0.5]); }
      for (const y of [0.42, top - 0.55]) geo(w, 'iron', PG.torus, m4(x, y, z, Math.PI / 2, 0, 0, 0.05, 0.05, 0.3), [0.6, 0.58, 0.55]);
      Pr.brazier(w, x, top, z, s, false);
      w.roundCollider(x, z, 0.24, 0, top + 0.5, { surf: 'metal' }); // (its shaft and the basket on top: the feet spread under it are only ankle-high)
    };
    const posts = [[15.4, 17.4, 1.25], [24.6, 17.4, 1.2], [20, 18.9, 1.0]]; // (where feet have worn the sand: the pell, the straw man, the ring)
    // -- the sand: a sheet over the floor, swelling a little, trodden hollow and dark round the posts and the ring, damp along the curb
    {
      const sw = SX1 - SX0, sd = SZ1 - SZ0, nx = 60, nz = 44;
      const g = new THREE.PlaneGeometry(sw, sd, nx, nz); g.rotateX(-Math.PI / 2);
      const p = g.attributes.position, uv = g.attributes.uv, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) + (SX0 + SX1) / 2, z = p.getZ(i) + (SZ0 + SZ1) / 2;
        let h = SY + (vn(x, z, 1.6, 1) - 0.5) * 0.035 + (vn(x, z, 0.5, 2) - 0.5) * 0.012, k = 0.97 + (vn(x, z, 2.2, 3) - 0.5) * 0.16 + (vn(x, z, 0.9, 5) - 0.5) * 0.08 + (vn(x, z, 0.35, 4) - 0.5) * 0.05;
        for (const [px, pz, r] of posts) { const d = Math.hypot(x - px, z - pz) / r; if (d < 1.6) { const f = Math.exp(-Math.pow(d - (px === 20 ? 1.05 : 0.7), 2) * 5); h -= 0.02 * f; k -= 0.2 * f; } }
        const e = Math.min(x - SX0, SX1 - x, z - SZ0, SZ1 - z); if (e < 0.6) { h -= (0.6 - e) * 0.025; k -= (0.6 - e) * 0.16; }
        p.setXYZ(i, x, h, z); uv.setXY(i, x * 2, z * 2);
        c[i * 3] = k; c[i * 3 + 1] = k * 0.985; c[i * 3 + 2] = k * 0.95;
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
      own(w, g, M.sand, null, { noCast: true });
      // underfoot it is sand (a muffled step): the floor of the pit a step's height over the room's
      const sc = w.addCollider(SX0, -0.2, SZ0, SX1, SY, SZ1, { surf: 'grass' }); sc.noFire = true;
    }
    // -- the curb: squared timbers pegged at the corners with iron, open at the middle of the south and north sides
    {
      const t = 0.26, h = 0.24, gap = 1.7;
      const beam = (x0, z0, x1, z1) => w.solid('woodDark', x0, 0, z0, x1, h, z1, { uv: 1.2 });
      beam(SX0 - t, SZ0 - t, SX0, SZ1 + t); beam(SX1, SZ0 - t, SX1 + t, SZ1 + t);
      for (const [z0, z1] of [[SZ0 - t, SZ0], [SZ1, SZ1 + t]]) { beam(SX0, z0, 20 - gap, z1); beam(20 + gap, z0, SX1, z1); }
      const strap = (x, z, ax) => { w.visual('iron', x - (ax ? 0.2 : 0.14), h - 0.005, z - (ax ? 0.14 : 0.2), x + (ax ? 0.2 : 0.14), h + 0.012, z + (ax ? 0.14 : 0.2), { uv: 0.5 }); };
      for (const x of [SX0 - t / 2, SX1 + t / 2]) for (const z of [SZ0 - t / 2, SZ1 + t / 2]) strap(x, z, true);
      for (const x of [20 - gap, 20 + gap]) for (const z of [SZ0 - t / 2, SZ1 + t / 2]) { w.visual('iron', x - (x < 20 ? 0.22 : 0), 0, z - 0.15, x + (x < 20 ? 0 : 0.22), h + 0.01, z + 0.15, { uv: 0.5 }); }
      // pegs driven in along the outside, their heads mushroomed by the mallet
      for (let i = 0; i < 18; i++) {
        const side = i % 4, f = 0.1 + 0.8 * hsh(i, 1, 9), x = side < 2 ? SX0 + f * (SX1 - SX0) : side === 2 ? SX0 - t - 0.06 : SX1 + t + 0.06, z = side === 0 ? SZ0 - t - 0.06 : side === 1 ? SZ1 + t + 0.06 : SZ0 + f * (SZ1 - SZ0);
        if (side < 2 && Math.abs(x - 20) < gap + 0.3) continue;
        geo(w, 'woodDark', PG.cyl8, m4(x, 0.1, z, 0, hsh(i, 2, 9) * 3, 0, 0.05, 0.2, 0.05), [0.8, 0.75, 0.7]);
        geo(w, 'iron', PG.cyl8, m4(x, 0.205, z, 0, 0, 0, 0.065, 0.025, 0.065));
      }
    }
    // -- the stele on its dais, two lamps beside it, the iron bowl before it
    {
      const S = STELE, dk = [0.52, 0.5, 0.48];
      w.solid('block', S.x - 2.7, 0, S.z - 1.55, S.x + 2.7, 0.2, S.z + 1.65, { uv: 1.5, tint: dk });
      w.solid('block', S.x - 1.9, 0.2, S.z - 1.15, S.x + 1.9, S.y, S.z + 1.15, { uv: 1.5, tint: dk });
      // the slab: a little narrower at the top, ending in a low point; its stone dressed smooth
      const sh = new THREE.Shape(), b = 0.95, tp = 0.84, hh = 2.62, ap = 3.02;
      sh.moveTo(-b, 0); sh.lineTo(b, 0); sh.lineTo(tp, hh); sh.quadraticCurveTo(tp * 0.5, hh + (ap - hh) * 0.9, 0, ap); sh.quadraticCurveTo(-tp * 0.5, hh + (ap - hh) * 0.9, -tp, hh); sh.closePath();
      const sg = new THREE.ExtrudeGeometry(sh, { depth: S.d, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, curveSegments: 10 });
      sg.translate(0, 0, -S.d / 2);
      own(w, sg, M.stone, m4(S.x, S.y, S.z));
      w.addCollider(S.x - b - 0.03, S.y, S.z - S.d / 2 - 0.03, S.x + b + 0.03, S.y + ap, S.z + S.d / 2 + 0.03, { surf: 'stone' });
      // its face (the carving) a hair proud of the stone
      const fz = S.z + S.d / 2 + 0.028, fy = S.y + 0.26 + 1.1;
      const st = w.dojo = { at: new THREE.Vector3(S.x, 1.3, S.z + 1.4), bowl: new THREE.Vector3(S.x, 0.86, S.z + 1.05), face: new THREE.Vector3(S.x, fy, fz), glowT: -1e9, light: null };
      own(w, new THREE.PlaneGeometry(1.4, 2.2), M.face, m4(S.x, fy, fz), { noCast: true, ref: (m) => {
        m.onBeforeRender = () => { const k = R3.glowK(st); M.face.emissiveIntensity = 1.1 * k; if (st.light) st.light.intensity = 2.2 + 9 * k; };
      } });
      // bands of old gold over and under the carving; iron straps up both edges, riveted; an iron band round the foot
      const gy0 = fy - 1.1 - 0.05, gy1 = fy + 1.1 + 0.05;
      for (const y of [gy0, gy1]) geo(w, 'gold', G.GFX.makeCbox ? G.GFX.makeCbox(1.52, 0.055, 0.03, 0.008) : PG.box, m4(S.x, y, fz - 0.005), [0.72, 0.62, 0.45]);
      for (const sx of [-1, 1]) {
        const x0 = sx * (b - 0.07), x1 = sx * (tp - 0.06), ang = Math.atan2(x0 - x1, hh - 0.1);
        geo(w, 'iron', PG.box, m4(S.x + (x0 + x1) / 2, S.y + hh / 2, S.z + S.d / 2 + 0.012, 0, 0, ang, 0.09, hh - 0.05, 0.02), [0.62, 0.6, 0.58]);
        for (let k = 0; k < 7; k++) { const f = (k + 0.5) / 7, x = x0 + (x1 - x0) * f; Pr.inst(w, 'iron', PG.sph, m4(S.x + x, S.y + 0.03 + f * (hh - 0.06), S.z + S.d / 2 + 0.024, 0, 0, 0, 0.018, 0.018, 0.012)); }
      }
      geo(w, 'iron', PG.box, m4(S.x, S.y + 0.14, S.z, 0, 0, 0, 2 * b + 0.06, 0.12, S.d + 0.06), [0.55, 0.53, 0.5]);
      for (let k = 0; k < 6; k++) Pr.inst(w, 'iron', PG.sph, m4(S.x - b + 0.15 + k * (2 * b - 0.3) / 5, S.y + 0.14, S.z + S.d / 2 + 0.032, 0, 0, 0, 0.022, 0.022, 0.014));
      // the bowl for the coins: iron on a short post of the same stone, a few coins left in it
      const bh = 0.34;
      w.solid('block', S.x - 0.2, S.y, S.z + 0.82, S.x + 0.2, S.y + bh, S.z + 1.22, { uv: 0.8, tint: dk });
      const bowl = Geo.lathe([[0.02, 0], [0.12, 0.01], [0.22, 0.06], [0.27, 0.15], [0.29, 0.17], [0.27, 0.175], [0.245, 0.15], [0.2, 0.07], [0.11, 0.035], [0.02, 0.03]], 24);
      geo(w, 'iron', bowl, m4(S.x, S.y + bh, S.z + 1.02), [0.7, 0.66, 0.62]);
      for (let k = 0; k < 7; k++) { const a = hsh(k, 3, 11) * 6.28, r = 0.03 + hsh(k, 4, 11) * 0.12; geo(w, 'gold', PG.cyl, m4(S.x + Math.cos(a) * r, S.y + bh + 0.04 + k * 0.004 + r * 0.25, S.z + 1.02 + Math.sin(a) * r, (hsh(k, 5, 11) - 0.5) * 0.5, a, (hsh(k, 6, 11) - 0.5) * 0.5, 0.032, 0.006, 0.032), [0.9, 0.8, 0.6]); }
      for (const sx of [-1, 1]) lamp(S.x + sx * 2.35, S.z + 0.35, 1.55, 0.42);
      w.addLight(S.x, 2.6, S.z + 1.6, { flame: 0, intensity: 2.2, range: 7, color: '#ffc878', emit: false, prio: 2, steady: true });
      st.light = w.lightSources[w.lightSources.length - 1];
    }
    // -- the pell: a post of oak in a stone collar, hacked and notched by blows, bound with rope where it splits, an iron cap
    {
      const x = posts[0][0], z = posts[0][1], ht = 1.9;
      geo(w, 'rock', Geo.lathe([[0.36, 0], [0.36, 0.04], [0.32, 0.1], [0.22, 0.13], [0.19, 0.13]], 9), m4(x, 0, z, 0, 0.4), [0.6, 0.58, 0.55]);
      geo(w, 'woodDark', new THREE.CylinderGeometry(0.15, 0.17, ht, 11, 1), m4(x, ht / 2, z, 0, 0.3), [0.66, 0.68, 0.72], 1.5, 2);
      for (let k = 0; k < 9; k++) {
        const y = 0.75 + hsh(k, 1, 13) * 0.95, a = hsh(k, 2, 13) * 6.28, tl = (hsh(k, 3, 13) - 0.5) * 0.9;
        geo(w, 'wood', PG.box, m4(x + Math.cos(a) * 0.15, y, z + Math.sin(a) * 0.15, 0, -a, tl, 0.02, 0.16, 0.012), [1.1, 1.05, 0.98]); // (a fresh cut: pale wood)
      }
      for (const y of [0.55, 1.72]) own(w, new THREE.CylinderGeometry(0.168, 0.168, 0.09, 14, 1, true), M.rope, m4(x, y, z));
      geo(w, 'iron', PG.cyl, m4(x, ht + 0.015, z, 0, 0, 0, 0.165, 0.03, 0.165), [0.55, 0.52, 0.5]);
      w.roundCollider(x, z, 0.22, 0, ht + 0.03, { surf: 'wood' });
    }
    // -- the straw man: a post with a crossbar for shoulders, a stuffed sack for a body and one for a head, bound with rope; straw out at
    // the neck and the waist; a battered round shield hung on its left arm
    {
      const x = posts[1][0], z = posts[1][1], F = frame(x, 0, z, -0.35);
      geo(w, 'woodDark', new THREE.CylinderGeometry(0.08, 0.095, 1.95, 9, 1), F(0, 0.975, 0), [0.72, 0.72, 0.74]);
      geo(w, 'woodDark', Geo.rod([-0.55, 1.42, 0], [0.55, 1.47, 0], 0.045, 7), F(0, 0, 0), [0.72, 0.72, 0.74]);
      geo(w, 'wood', Geo.rod([-0.52, 1.42, 0], [-0.62, 1.02, 0.12], 0.035, 6), F(0, 0, 0), [0.9, 0.82, 0.72]);
      geo(w, 'wood', Geo.rod([0.52, 1.46, 0], [0.7, 1.12, 0.06], 0.035, 6), F(0, 0, 0), [0.9, 0.82, 0.72]);
      const body = Geo.lathe([[0.02, 0.86], [0.2, 0.88], [0.27, 0.98], [0.3, 1.14], [0.29, 1.3], [0.25, 1.44], [0.15, 1.54], [0.02, 1.56]], 16);
      own(w, uvx(body, 7, 3), M.sack, F(0, 0, 0, 0, 0, 0, 1, 1, 0.82));
      const head = Geo.lathe([[0.02, 1.6], [0.1, 1.62], [0.15, 1.7], [0.15, 1.8], [0.1, 1.88], [0.02, 1.9]], 12);
      own(w, uvx(head, 4, 1.5), M.sack, F(0, 0, 0));
      for (const [y, r] of [[1.0, 0.278], [1.33, 0.29], [1.58, 0.075]]) own(w, new THREE.TorusGeometry(r, 0.016, 5, 20), M.rope, F(0, y, 0, Math.PI / 2, 0, 0, 1, 0.82, 1));
      // straw: stiff stalks poking out of the sacking
      const stalks = [];
      for (let k = 0; k < 26; k++) {
        const y = k < 14 ? 1.56 : 0.9, a = hsh(k, 1, 15) * 6.28, r0 = k < 14 ? 0.06 : 0.22, l = 0.08 + hsh(k, 2, 15) * 0.14, up = k < 14 ? 0.4 + hsh(k, 3, 15) * 0.5 : -0.3 - hsh(k, 3, 15) * 0.5;
        stalks.push(Geo.rod([Math.cos(a) * r0, y, Math.sin(a) * r0 * 0.82], [Math.cos(a) * (r0 + l), y + up * l, Math.sin(a) * (r0 + l) * 0.82], 0.005, 3));
      }
      own(w, Geo.merge(stalks), M.straw, F(0, 0, 0), { noCast: true });
      // the shield: planks in an iron rim, an iron boss, cut and split
      const sF = (lx, ly, lz, rx, ry, rz, sx, sy, sz) => F(-0.6, 1.08, 0.2, 0.15, 0.25, 0.12).multiply(m4(lx, ly, lz, rx, ry, rz, sx, sy, sz));
      geo(w, 'wood', PG.cyl, sF(0, 0, 0, Math.PI / 2, 0, 0, 0.32, 0.035, 0.32), [0.82, 0.68, 0.52]);
      geo(w, 'iron', PG.torus, sF(0, 0, 0, 0, 0, 0, 0.32, 0.32, 0.25), [0.55, 0.5, 0.46]);
      geo(w, 'iron', PG.sph, sF(0, 0, 0.02, 0, 0, 0, 0.08, 0.08, 0.05), [0.6, 0.56, 0.5]);
      for (let k = 0; k < 4; k++) geo(w, 'woodDark', PG.box, sF((hsh(k, 1, 17) - 0.5) * 0.36, (hsh(k, 2, 17) - 0.5) * 0.36, 0.019, 0, 0, hsh(k, 3, 17) * 3, 0.13, 0.012, 0.004), [0.4, 0.34, 0.3]);
      w.roundCollider(x, z, 0.36, 0, 1.95, { surf: 'wood' });
    }
    // -- the archery butt, east, turned to the sand: a round boss of coiled straw on three legs, its painted rings faded, arrows in it
    {
      const x = 31.6, z = 13.4, F = frame(x, 0, z, -Math.PI / 2 + 0.35), tilt = -0.2;
      const B = (lx, ly, lz, rx, ry, rz, sx, sy, sz) => F(0, 1.18, 0, tilt, 0, 0).multiply(m4(lx, ly, lz, rx, ry, rz, sx, sy, sz));
      const prof = [[0.01, -0.13]]; for (let k = 0; k <= 12; k++) { const t = k / 12, a = -Math.PI / 2 + t * Math.PI; prof.push([0.6 + Math.cos(a) * 0.12 + (k % 2 ? 0.012 : 0), Math.sin(a) * 0.13]); } prof.push([0.01, 0.13]);
      own(w, uvx(Geo.lathe(prof, 30), 14, 2), M.straw, B(0, 0, 0, Math.PI / 2, 0, 0));
      for (let k = 0; k < 5; k++) { const g = new THREE.TorusGeometry(0.1 + k * 0.11, 0.012, 4, 36); own(w, g, M.rope, B(0, 0, 0.122 - k * 0.004, 0, 0, 0, 1, 1, 0.5), { noCast: true }); }
      const ring = (r0, r1, mi) => own(w, new THREE.RingGeometry(r0, r1, 40, 1), M.paint[mi], B(0, 0, 0.133), { noCast: true });
      ring(0, 0.1, 1); ring(0.1, 0.21, 0); ring(0.21, 0.32, 3); ring(0.32, 0.43, 2); ring(0.43, 0.52, 3);
      for (const [lx, lz] of [[-0.42, 0.28], [0.42, 0.28], [0, -0.55]]) geo(w, 'wood', Geo.rod([lx, 0, lz], [lx * 0.25, 1.32, lz > 0 ? 0.02 : -0.1], 0.035, 6), F(0, 0, 0), [0.85, 0.74, 0.6]);
      geo(w, 'wood', Geo.rod([-0.36, 0.55, 0.22], [0.36, 0.55, 0.22], 0.03, 6), F(0, 0, 0), [0.85, 0.74, 0.6]);
      // arrows: in the straw, and two that missed, in the sand behind it
      const arrow = (M0) => {
        geo(w, 'wood', Geo.rod([0, 0, 0], [0, 0, 0.62], 0.0065, 5), M0, [1.05, 0.95, 0.78]);
        for (let k = 0; k < 3; k++) geo(w, 'bone', PG.box, M0.clone().multiply(m4(0, 0, 0.56, 0, 0, k * 2.094, 0.003, 0.03, 0.09)), [0.85, 0.8, 0.72]);
      };
      for (let k = 0; k < 5; k++) { const a = hsh(k, 1, 19) * 6.28, r = 0.05 + hsh(k, 2, 19) * 0.38; arrow(B(Math.cos(a) * r, Math.sin(a) * r, -0.06, (hsh(k, 3, 19) - 0.5) * 0.3, (hsh(k, 4, 19) - 0.5) * 0.3, 0)); }
      for (let k = 0; k < 2; k++) arrow(F(-0.5 + k * 0.9, 0.02, -1.1 - k * 0.4, -0.7 - k * 0.2, 0.3 - k * 0.6, 0));
      // (the boss turned to the sand, as it is drawn: narrower under its middle, where it rounds off over the legs)
      w.addCollider(x - 0.24, 0, z - 0.42, x + 0.24, 0.9, z + 0.42, { surf: 'wood' });
      w.addCollider(x - 0.32, 0.9, z - 0.62, x + 0.32, 1.9, z + 0.62, { surf: 'wood' });
    }
    // -- the stand of wooden swords, west: two posts, a rail with notches; the swords lean in it, their grips bound in leather
    {
      const x = 8.6, z = 17.4, F = frame(x, 0, z, Math.PI / 2);
      w.solid('woodDark', x - 0.2, 0, z - 0.8, x + 0.2, 0.08, z + 0.8, { uv: 1 });
      for (const lx of [-0.72, 0.72]) geo(w, 'woodDark', PG.box, F(lx, 0.5, 0, 0, 0, 0, 0.08, 0.92, 0.08), [0.66, 0.68, 0.72]);
      geo(w, 'woodDark', PG.box, F(0, 0.92, 0, 0, 0, 0, 1.56, 0.07, 0.09), [0.66, 0.68, 0.72]);
      geo(w, 'woodDark', PG.box, F(0, 0.22, 0.05, 0, 0, 0, 1.5, 0.06, 0.14), [0.9, 0.8, 0.7]);
      for (let k = 0; k < 5; k++) {
        const lx = -0.54 + k * 0.27, lean = 0.16 + hsh(k, 1, 21) * 0.06, S = (a, b, c, rx, ry, rz, sx, sy, sz) => F(lx, 0.1, 0.12, -lean, (hsh(k, 2, 21) - 0.5) * 0.3, 0).multiply(m4(a, b, c, rx, ry, rz, sx, sy, sz));
        geo(w, 'wood', PG.box, S(0, 0.5, 0, 0, 0, 0, 0.05, 0.84, 0.022), [1.05, 1.0, 0.95]);
        geo(w, 'wood', PG.cone, S(0, 0.05, 0, Math.PI, 0, 0, 0.025, 0.06, 0.011), [1.05, 1.0, 0.95]);
        geo(w, 'woodDark', PG.box, S(0, 0.94, 0, 0, 0, 0, 0.17, 0.035, 0.04), [0.75, 0.72, 0.7]);
        geo(w, 'woodDark', PG.cyl8, S(0, 1.05, 0, 0, 0, 0, 0.02, 0.19, 0.02), [0.32, 0.27, 0.24]);
        geo(w, 'woodDark', PG.sph, S(0, 1.16, 0, 0, 0, 0, 0.035, 0.03, 0.035), [0.75, 0.72, 0.7]);
      }
      w.addCollider(x - 0.25, 0, z - 0.85, x + 0.45, 1.05, z + 0.85, { surf: 'wood', tag: 'grate', bars: true });
    }
    // -- a bench and a bucket by the east wall: rest between bouts
    {
      const x = 31.4, z = 21.4;
      w.solid('wood', x - 0.24, 0.42, z - 0.95, x + 0.24, 0.48, z + 0.95, { uv: 1, tint: [0.9, 0.82, 0.72] });
      for (const dz of [-0.7, 0.7]) { w.solid('woodDark', x - 0.2, 0, z + dz - 0.05, x + 0.2, 0.42, z + dz + 0.05, { uv: 1 }); }
      w.visual('cloth2', x - 0.2, 0.48, z + 0.25, x + 0.18, 0.5, z + 0.62, { uv: 0.6, tint: [1.3, 1.2, 1.05] });
      const bx = x - 0.05, bz = z + 1.45;
      geo(w, 'woodDark', Geo.lathe([[0.01, 0], [0.19, 0], [0.2, 0.02], [0.23, 0.36], [0.215, 0.36], [0.185, 0.03], [0.01, 0.03]], 16), m4(bx, 0, bz), [0.9, 0.8, 0.7]);
      for (const y of [0.08, 0.28]) geo(w, 'iron', PG.hoop, m4(bx, y, bz, 0, 0, 0, 0.19 + y * 0.12, 0.04, 0.19 + y * 0.12), [0.5, 0.48, 0.45]);
      geo(w, 'dark', PG.cyl, m4(bx, 0.3, bz, 0, 0, 0, 0.205, 0.005, 0.205));
      geo(w, 'iron', Geo.rod([-0.2, 0.36, 0], [0.2, 0.36, 0], 0.008, 5), m4(bx, 0.12, bz, 0.5, 0, 0), [0.5, 0.48, 0.45]);
      w.addCollider(bx - 0.24, 0, bz - 0.24, bx + 0.24, 0.38, bz + 0.24, { surf: 'wood' });
    }
    // -- two lamps more, on posts: by the swords and by the butt
    for (const [x, z] of [[8.9, 19.6], [30.2, 11.2]]) lamp(x, z, 1.35, 0.34);
    // -- the racks of arms on the side walls (as the forge has)
    Pr.weaponRack(w, 1, cz, 0, false); Pr.weaponRack(w, W - 1, cz, 0, false);
    // -- a warm light over the sand
    w.addLight(20, 5.5, 18, { flame: 0, intensity: 5, range: 14, color: '#ffd9a8', emit: false, prio: 1 });
    w.npcSpots.push(new THREE.Vector3(STELE.x, 0, STELE.z + 1.6));
    const bare = [[SX0 - 0.5, SZ0 - 0.5, SX1 + 0.5, SZ1 + 0.5], [STELE.x - 3, STELE.z - 1.8, STELE.x + 3, STELE.z + 1.9]];
    if (w._inst) for (const q of w._inst.values()) {
      if (!/^tuft/.test(q.mk)) continue;
      for (let i = q.m.length - 1; i >= 0; i--) { const e = q.m[i].elements, x = e[12], z = e[14]; if (bare.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3])) { q.m.splice(i, 1); q.c.splice(i, 1); } }
    }
  };

  // the glow of the carving: up at once when a level is gained, dying away over about two seconds
  R3.glowK = function (st) {
    const t = (performance.now() - st.glowT) / 1000;
    if (t < 0 || t > 3.2) return 0;
    return t < 0.12 ? t / 0.12 : Math.exp(-(t - 0.12) * 1.5);
  };

  // ---------------------------------------------------------------- the stele's menu
  let css = false;
  function addCss() {
    if (css) return; css = true;
    const s = document.createElement('style');
    s.textContent = `.r3-rows{display:flex;flex-wrap:wrap;gap:1px 14px;margin-top:3px;font-size:12px;line-height:1.55;color:#a89c86}
.r3-rows>span{white-space:nowrap}.r3-rows label{color:#857a66;margin-right:6px}.r3-rows b{color:#cfc3aa;font-weight:600}
.r3-rows i{font-style:normal;color:#6e6048;margin:0 5px}.r3-rows em{font-style:normal;color:#e8c06a;font-weight:700}
.r3-max{font-size:12px;color:#b8975a;letter-spacing:.08em}.r3-up{display:none}
.r3-ult{display:inline-block;margin:2px 0 1px;padding:0 7px;border:1px solid rgba(201,160,80,.55);border-radius:2px;background:rgba(58,42,18,.6);color:#e2c07a;font-size:11px;font-weight:700;letter-spacing:.14em;line-height:1.6}
.r3-ult:empty{display:none}.choice:has(.r3-ult){box-shadow:inset 3px 0 0 rgba(206,164,84,.8)}
.choice:has(.r3-up){animation:r3up 1.3s ease-out}
.choice:has(.r3-up) .ci{animation:r3ic 0.9s ease-out}
@keyframes r3up{0%{box-shadow:inset 0 0 0 1px #e8c06a,inset 0 0 26px rgba(232,192,106,.42),0 0 16px rgba(232,192,106,.35)}100%{box-shadow:inset 0 0 0 1px rgba(232,192,106,0),inset 0 0 26px rgba(232,192,106,0),0 0 16px rgba(232,192,106,0)}}
@keyframes r3ic{0%{transform:scale(1.35);filter:brightness(1.8)}100%{transform:none;filter:none}}
@media (max-width:900px) and (max-height:500px){.r3-rows{font-size:11px;gap:0 10px;line-height:1.45}}`;
    document.head.appendChild(s);
  }
  const fmt = (v) => G.U.fmt(Math.round(v));
  const num = (v, dec) => (dec ? (+v).toFixed(dec) : fmt(v));
  // what the next level changes, row by row: [label, now, next, unit, decimals, lower is better] (the status screen's numbers:
  // statusui.js skillCard - with the same bonuses in, so what is read here is what the skill does)
  function skillRows(sk) {
    const A = G.abilities, P = G.player, st = P.stats, d = sk.def, ult = !!d.ult, p0 = d.p || {};
    const nx = Object.assign({}, sk, { lv: (sk.lv || 0) + 1 });
    const pw = (s) => (ult ? A.ultPower(s) : A.power(s)) * (1 + (st.dmg || 0) + (st.skillDmg || 0) + (ult ? st.ultDmg || 0 : 0));
    const rows = [['クールタイム', A.cdOf(sk), A.cdOf(nx), '秒', 1, true]];
    for (const [k, lab] of [['dmg', 'ダメージ'], ['dps', '毎秒ダメージ']]) if (p0[k] > 0) rows.push([lab, p0[k] * pw(sk), p0[k] * pw(nx), '', 0]);
    for (const [k, lab] of [['heal', '回復量'], ['hps', '毎秒回復']]) if (p0[k] > 0) rows.push([lab, p0[k] * A.effK(sk), p0[k] * A.effK(nx), '', 1]);
    const p = A.scaleP(sk), q = A.scaleP(nx);
    for (const [k, lab] of [['r', '範囲'], ['len', '長さ'], ['range', '射程'], ['w', '幅']]) if (p0[k]) { rows.push([lab, p[k], q[k], 'm', 1]); break; }
    if (p0.dur) rows.push(['効果時間', p.dur, q.dur, '秒', 1]);
    const e0 = A.effInfo(sk) || [], e1 = A.effInfo(nx) || [];
    e0.forEach((e, i) => { const f = e1[i]; if (f) rows.push([e[0], e[2], f[2], e[3] === '倍' ? '倍' : e[3], e[4] === undefined ? 0 : e[4], !!e[5]]); });
    return rows;
  }
  function pileRows() {
    const P = G.player, st = P.stats, pk = 1 + (st.dmg || 0) + (st.skillDmg || 0);
    const a = P.pileInfo(); P.pileTome = (P.pileTome || 0) + 1;
    let b; try { b = P.pileInfo(); } finally { P.pileTome--; }
    return [['クールタイム', a.cd, b.cd, '秒', 1, true], ['威力', a.dmg * pk, b.dmg * pk, '', 0], ['範囲', a.radius, b.radius, 'm', 1]];
  }
  // only what changes (a row the level leaves as it is says nothing here)
  const rowsHTML = (rows) => `<div class="r3-rows">${rows.filter((r) => Math.abs(r[2] - r[1]) > Math.max(1e-6, Math.abs(r[1]) * 0.002) && num(r[1], r[4]) !== num(r[2], r[4]))
    .map((r) => `<span><label>${r[0]}</label><b>${num(r[1], r[4])}${r[3]}</b><i>→</i><em>${num(r[2], r[4])}${r[3]}</em></span>`).join('')}</div>`;
  R3.skillRows = skillRows; R3.pileRows = pileRows;

  // the choices: each skill and the ultimate (in the order of their keys), then the pile driver
  // the stele on a PC: the screen every level is given on (nuishop.js NS.raise); nod: the keeper's nod
  R3.raise = function (nod) {
    const P = G.player, AR = G.Areas, free = !!(G.Meta && G.Meta.free('dojo')), l = P.skills.map((s, i) => s && { s, i, lv: s.lv || 0, cost: AR.skillUpCost(s) }).filter(Boolean).concat({ pile: true, lv: P.pileLevel(), cost: AR.skillUpCost('pile') });
    G.NuShop.raise(l, (k) => { nod(); G.sfx.ui('select'); R3.opts()[k].run(); R3._flash = null; if (G.game.state === 'modal') R3.raise(nod); }, { title: '修練の碑', sub: free ? '初回は無料' : '', free, close: '閉じる' });
  };

  R3.opts = function () {
    const GM = G.game, P = G.player, A = G.abilities, AR = G.Areas, MAX = A.MAXLV, coins = GM.run.coins;
    // (the hall's first level is free, whichever is chosen: meta.js M.free('dojo'), kept in the run - a reload does not give it back)
    const free = !!(G.Meta && G.Meta.free('dojo')), price = (c) => (free ? '無料' : `${fmt(c)}🪙`);
    const up = (i) => { const fr = !!(G.Meta && G.Meta.free('dojo')); if (!AR.skillUp(i, '🤺', fr)) return false; if (fr) G.Meta.useFree('dojo'); return true; };
    const fl = R3._flash; R3._flash = null;
    const mark = (k) => (fl === k ? '<i class="r3-up"></i>' : '');
    const out = [];
    P.skills.forEach((s, i) => {
      if (!s) return;
      const lv = s.lv || 0, c = AR.skillUpCost(s), mx = c == null, ult = !!s.def.ult, key = G.input.skillKey(i);
      out.push({
        icon: s.def.icon,
        label: `[${key}] ${s.def.name} Lv${A.dispLv(lv)}${mx ? '（最大）' : ` → Lv${A.dispLv(lv + 1)}（${price(c)}）`}`,
        // (the ultimate's row: a gold edge and a small plate saying so - the plate left out where its key already reads ULT)
        sub: (ult ? `<span class="r3-ult">${/ULT/.test(key) ? '' : 'アルティメット'}</span>` : '') + (mx ? '<span class="r3-max">最大レベル</span>' : rowsHTML(skillRows(s))) + mark(i),
        disabled: mx || (!free && coins < c), once: 1,
        run: () => { if (up(i)) { s.maxCd = A.cdOf(s); R3.gained(i, s.def.icon, s.def.name, s.lv, s.lv >= MAX); } return { reopen: true }; },
      });
    });
    const pl = P.pileLevel(), pc = AR.skillUpCost('pile'), pmx = pc == null;
    out.push({
      icon: '🔨',
      label: `[${G.input.keyName('crouch')}] パイルドライバー Lv${A.dispLv(pl)}${pmx ? '（最大）' : ` → Lv${A.dispLv(pl + 1)}（${price(pc)}）`}`,
      sub: (pmx ? '<span class="r3-max">最大レベル</span>' : rowsHTML(pileRows())) + mark('pile'),
      disabled: pmx || (!free && coins < pc), once: 1,
      run: () => { if (up('pile')) R3.gained('pile', '🔨', 'パイルドライバー', P.pileLevel(), P.pileLevel() >= MAX); return { reopen: true }; },
    });
    return out;
  };
  // a level gained: the row flashes as the menu comes back, coins ring into the bowl, the carving lights; the hands go through a form
  // once the menu is left
  R3.gained = function (key, icon, name, lv, max) {
    const w = G.world, st = w && w.dojo;
    R3._flash = key;
    G.sfx.coins(2);
    if (st) { st.glowT = performance.now(); G.sfx.chime(st.face); }
    if (max) G.sfx.bell();
    R3._gainedN = (R3._gainedN || 0) + 1;
    armForm();
  };
  function stoneEv() {
    return {
      id: 'dojo', npc: '修練の碑', icon: '🤺', repeat: true, cat: '調べる', desc: '刻まれた型をなぞりスキルを鍛える', act: '調べる', rc: '#d8c49a',
      get text() { addCss(); return `古い型が刻まれた石碑。コインを納めて型をなぞるとスキルのレベル+1。${G.Meta && G.Meta.free('dojo') ? '<br>初回は無料。' : ''}<br>所持 🪙${fmt(G.game.run.coins)}`; },
      opts: () => R3.opts(), raise: (nod) => R3.raise(nod),
    };
  }
  R3.setup = function (kind) {
    const w = G.world, st = w && w.dojo, GM = G.game;
    if (!st) return;
    const T = R3.TYPES[kind];
    GM.objective = { icon: T.icon, text: () => `${G.KDo('interact', '修練の碑でスキルを鍛えろ')} ／ 準備ができたら門へ`, done: true };
    w.interactables.push({ type: 'npc', ev: stoneEv(), pos: st.at.clone(), model: null, used: false });
    R3._gainedN = 0;
  };

  // ---------------------------------------------------------------- the form (一人称の型)
  // The right fist brought to the breast with a small bow, held a breath, then driven out straight before the eyes and opened: the
  // weapon lowered for it. Played once, as the stele's menu is left, if a level was gained there.
  const REST_Q = [-0.4, 0.1, 0.5];
  function addMove() {
    const CA = G.CastAnim; if (!CA || R3._moved) return !!CA;
    R3._moved = true;
    CA.move('r3form', () => {
      const a = 0.17, hold = 0.36, out = a + hold + 0.12;
      return { dur: out + 0.5, hit: a, main: [
        { t: 0, p: [0.19, -0.3, -0.28], q: [0.5, 0, -0.9], f: 'relax' },
        { t: a, p: [0.06, -0.21, -0.33], q: CA.FIST_Q, f: 'fist', e: 'o' },
        { t: a + 0.04, p: [0.058, -0.208, -0.328], e: 'b' },
        { t: a + hold, p: [0.06, -0.205, -0.335], e: 'l', s: 0.0007 },
        { t: out, p: [0.1, -0.17, -0.56], q: [0.15, 0, -1.45], f: 'fist', e: 'o' },
        { t: out + 0.14, p: [0.12, -0.16, -0.55], q: [1.35, 0, -0.2], f: 'flat', e: 'b' },
        { t: out + 0.5, p: 'rest', q: REST_Q, f: 'rest', e: 'q' }],
        body: [{ t: 0 }, { t: a + 0.05, d: 0.01, p: -0.035, f: 0.005 }, { t: a + hold, d: 0.012, p: -0.038 }, { t: out, d: -0.004, p: 0.006, f: 0.03 }, { t: out + 0.5 }],
        jolt: [[out, 0.05]],
        snd: [[0, 'cl', 0.9], [a, 'cp', 0.35], [a + hold, 'sw', 0.22, 0.14]] };
    });
    CA.table({ dojo_form: { m: 'r3form', side: 'R' } });
    return true;
  }
  R3.addMove = addMove;
  function formNow() {
    const w = G.world, st = w && w.dojo; if (!st) return;
    st.glowT = performance.now();
    if (G.fx) { G.fx.sparks(st.bowl.clone(), new THREE.Vector3(0, 1, 0), 14, 0xffd070, 2.5); G.fx.dust(st.face.clone().setY(0.5), new THREE.Vector3(0, 1, 0), 0x8a7c66, 10); }
    if (G.sfx.stoneGrind) G.sfx.stoneGrind(st.face, 0.25);
    if (addMove()) G.CastAnim.play('dojo_form');
  }
  R3.formNow = formNow;
  // wait for the menu to be left (the game running again), then play it; given up on leaving the hall
  function armForm() {
    const GM = G.game, area = GM.area, t0 = performance.now();
    if (R3._formTimer) clearTimeout(R3._formTimer);
    const tick = () => {
      R3._formTimer = 0;
      if (!G.world || !G.world.dojo || GM.area !== area || performance.now() - t0 > 30000) return;
      if (GM.state === 'playing') { formNow(); return; }
      R3._formTimer = setTimeout(tick, 120);
    };
    R3._formTimer = setTimeout(tick, 120);
  }
})();
