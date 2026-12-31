'use strict';
// 秘伝の書. A guardian's fall drops a scroll where it fell (one for each 秘伝 owed: two at easy's first guardian), on floor that is
// walked to (not in a pit, lava, deep water or a wall). Picked up, it is raised in both hands, its wax seal broken and its cord let
// fall, opened between the hands, and the 秘伝 choice (classes.js CL.offerPerks) is written over its open sheet; once a perk is taken
// it is rolled up again and the hands go down. The guardian's boon (game.js giveReward) no longer waits on it: two screens never
// follow one another now.
// The gates do not let you on while one of your scrolls lies unpicked (game.js checkTriggers; co-op: coop/sync.js): you are held at
// the gate, told so, and the scroll's marker is shown. A 秘伝 owed with no scroll for it (a run resumed before the scroll was read, a
// player who joined later) brings the scroll back once the area is quiet (classes.js CL.tick -> TM.owed): where it lay, if this is
// the area it fell in, else before your feet. Nothing is lost by leaving before it was read.
// In co-op each player's own scrolls fall for them (each chooses on their own screen, as before); the others' are shown faded with
// their name and cannot be picked (coop/sync.js: TM.slot, TM.onDrop / TM.onTake, TM.ghost / TM.unghost).
// The scroll in the hands is a motion of the arms (castanim.js, registered here: tome_open, tome_hold, tome_close) holding a prop:
// two rollers, the sheet between them laid each frame from where the two hands are, the seal and the cord.
(function () {
  const TM = (G.Tome = {});
  const V3 = THREE.Vector3, QT = THREE.Quaternion;
  const V = (x, y, z) => new V3(x, y, z);
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hash = (x, z, k) => { const n = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453; return n - Math.floor(n); };
  const CLS = () => G.Classes;

  // ------------------------------------------------ sizes (m)
  // the sheet's height, the whole sheet's length (most of it wound on the two rolls), the most of it seen between them; the rolls'
  // radius closed (the whole sheet wound) and open; where along the roll (from the sheet's foot) the hand holds it
  const H = 0.17, LTOT = 0.52, WMAX = 0.37, R0 = 0.0166, R1 = 0.0096, GRIP_Y = 0.3, COLLAR = 0.0178;
  const SEP0 = 2 * COLLAR + 0.0006, SEP1 = WMAX + 2 * R1;   // (the rolls' axes apart, closed / open)
  const NX = 36, NY = 8;
  // (when the open scroll's choice is written on it: the seal is broken at BREAK s, the sheet is open by SHOW s)
  const BREAK = 0.38, SHOW = 0.84, HOLD_DUR = 120;

  // ------------------------------------------------ pictures
  let TX = null;
  const pn = () => G.Tex.pn;
  // the sheet: old parchment (mottled, fibres, tide lines of an old wetting, brown spots, edges darkened and worn), an inked double
  // frame round the part that is seen open, a rule under the head and a faint line down the middle between the two 秘伝
  function paperTex() {
    const N = pn(), W = 800, Hh = 262, c = document.createElement('canvas'); c.width = W; c.height = Hh;
    const g = c.getContext('2d'), im = g.createImageData(W, Hh), d = im.data;
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / Hh, X = u * LTOT / H * 3, Y = v * 3;
      let k = 0.9 + 0.2 * N.fb(X * 1.6, Y * 1.6, 7, 4);
      k *= 0.965 + 0.07 * N.fb(X * 11, Y * 11, 9, 3);
      k *= 0.985 + 0.03 * N.vn(X * 70, Y * 4, 11);
      const s = N.fb(X * 1.1 + 3, Y * 1.1, 21, 3); k *= 1 - 0.07 * ss(0.56, 0.6, s) + 0.05 * ss(0.6, 0.63, s) * (1 - ss(0.63, 0.66, s));
      const cx = Math.floor(X * 9), cy = Math.floor(Y * 9), sp = N.h2(cx, cy, 31);
      if (sp > 0.94) { const dx = X * 9 - cx - 0.5, dy = Y * 9 - cy - 0.5, r = Math.hypot(dx, dy); k *= 1 - 0.22 * ss(0.32, 0.06, r) * (0.5 + sp - 0.94); }
      const e = Math.min(v, 1 - v) * H + (N.fb(X * 6, Y * 2, 41, 3) - 0.5) * 0.005;
      k *= 1 - 0.32 * ss(0.012, 0.0, e) - 0.1 * ss(0.03, 0.0, e);
      const warm = 1 - k;   // (darker is browner)
      const i = (y * W + x) * 4;
      d[i] = clamp((0.79 - warm * 0.1) * k, 0, 1) * 255; d[i + 1] = clamp((0.69 - warm * 0.2) * k, 0, 1) * 255; d[i + 2] = clamp((0.52 - warm * 0.26) * k, 0, 1) * 255; d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    // the ink: faded sepia, a drawn line with the waver of a hand in it
    const ux = (u) => u * W, vy = (v) => v * Hh;
    const line = (pts, w, a) => {
      g.strokeStyle = `rgba(62,36,18,${a})`; g.lineWidth = w; g.lineCap = 'round'; g.beginPath();
      pts.forEach(([x0, y0, x1, y1]) => { const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 18)); for (let j = 0; j <= n; j++) { const t = j / n, x = x0 + (x1 - x0) * t + (N.vn(j * 0.7, x0 + y0, 51) - 0.5) * 1.2, y = y0 + (y1 - y0) * t + (N.vn(j * 0.7, x1 + y1, 52) - 0.5) * 1.2; if (j) g.lineTo(x, y); else g.moveTo(x, y); } });
      g.stroke();
    };
    const fu0 = 0.5 - WMAX / LTOT / 2 + 0.03, fu1 = 1 - fu0, fv0 = 0.075, fv1 = 0.925;
    for (const [o, w, a] of [[0, 2.2, 0.5], [7, 1.1, 0.38]]) {
      const x0 = ux(fu0) + o, x1 = ux(fu1) - o, y0 = vy(fv0) + o, y1 = vy(fv1) - o;
      line([[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]], w, a);
    }
    // the rule under the head, with a small lozenge at its middle, and the line down the middle
    const hy = vy(0.275); line([[ux(fu0) + 26, hy, ux(0.5) - 12, hy], [ux(0.5) + 12, hy, ux(fu1) - 26, hy]], 1.4, 0.42);
    g.fillStyle = 'rgba(62,36,18,0.45)'; g.beginPath(); g.moveTo(ux(0.5), hy - 6); g.lineTo(ux(0.5) + 8, hy); g.lineTo(ux(0.5), hy + 6); g.lineTo(ux(0.5) - 8, hy); g.closePath(); g.fill();
    line([[ux(0.5), vy(0.34), ux(0.5), vy(0.87)]], 1, 0.26);
    // (the corners: a small knot of ink in each)
    for (const [x, y] of [[fu0, fv0], [fu1, fv0], [fu1, fv1], [fu0, fv1]]) { g.beginPath(); g.arc(ux(x), vy(y), 4.5, 0, Math.PI * 2); g.fillStyle = 'rgba(62,36,18,0.4)'; g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  // the outside of a roll: the back of the sheet, a little darker and more handled, its edges worn brown
  function rollTex() {
    const N = pn(), S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      let k = 0.82 + 0.2 * N.fb(u * 6, v * 3, 61, 4); k *= 0.97 + 0.05 * N.vn(u * 90, v * 6, 62);
      k *= 1 - 0.4 * ss(0.05, 0, Math.min(v, 1 - v) + (N.vn(u * 20, v, 63) - 0.5) * 0.02);
      const i = (y * S + x) * 4; d[i] = 0.7 * k * 255; d[i + 1] = 0.58 * k * 255; d[i + 2] = 0.42 * k * 255; d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
  }
  // the seal's face: domed, a ring pressed into it and a cross of four points (its bump), a rim of squeezed wax
  function sealBump() {
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); gr.addColorStop(0, '#d0d0d0'); gr.addColorStop(0.75, '#a0a0a0'); gr.addColorStop(1, '#606060');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#4a4a4a'; g.lineWidth = 4; g.beginPath(); g.arc(S / 2, S / 2, S * 0.33, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#5a5a5a'; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? S * 0.07 : S * 0.24; g.lineTo(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r); }
    g.closePath(); g.fill();
    const t = new THREE.CanvasTexture(c); return t;
  }
  // the cord: twisted strands
  function cordBump() {
    const S = 64, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    for (let i = -S; i < S * 2; i += 8) { const gr = g.createLinearGradient(i, 0, i + 8, 0); gr.addColorStop(0, '#404040'); gr.addColorStop(0.5, '#d0d0d0'); gr.addColorStop(1, '#404040'); g.fillStyle = gr; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 8, 0); g.lineTo(i + 8 + S * 0.6, S); g.lineTo(i + S * 0.6, S); g.closePath(); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  // a vertical shaft of dusty light: brightest at its foot, gone at its head, faint streaks down it
  function shaftTex() {
    const N = pn(), S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S, up = 1 - v;   // (v: 0 at the top of the picture = the top of the shaft)
      // (narrow where it comes in from above, wider at the foot, soft at its sides; streaks of dust down it)
      const w = 0.16 + 0.2 * v, h = Math.exp(-Math.pow((u - 0.5) / w, 2) * 2.2) * ss(0, 0.08, Math.min(u, 1 - u));
      const a = Math.pow(v, 2.2) * h * (0.6 + 0.4 * N.fb(u * 7, v * 0.6, 71, 3)) * ss(0, 0.1, up);
      const i = (y * S + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = clamp(a, 0, 1) * 255;
    }
    g.putImageData(im, 0, 0);
    return new THREE.CanvasTexture(c);
  }
  function textures() {
    if (TX) return TX;
    TX = { paper: paperTex(), roll: rollTex(), seal: sealBump(), cord: cordBump(), shaft: shaftTex() };
    return TX;
  }

  // ------------------------------------------------ materials
  // (the class's colour only in the seal's wax and the cord, held down: a deep, dull wax, a faded cord)
  const _hsl = { h: 0, s: 0, l: 0 };
  function classTones(cls) {
    const c = CLS() && CLS().of(cls), base = new THREE.Color(c ? c.col : '#9a7a50');
    base.getHSL(_hsl, THREE.SRGBColorSpace);
    const wax = new THREE.Color().setHSL(_hsl.h, _hsl.s * 0.5, 0.2, THREE.SRGBColorSpace), cord = new THREE.Color().setHSL(_hsl.h, _hsl.s * 0.28, 0.27, THREE.SRGBColorSpace);
    return { wax, cord };
  }
  let MT = null;
  function mats() {
    if (MT) return MT;
    const T = textures(), mk = (o) => { const m = new THREE.MeshStandardMaterial(o); m.envMapIntensity = 2.2; return m; };
    const Wm = G.weapons && G.weapons.mats;
    MT = {
      // (the sheet in the hands: a little light of its own, so it can be read where the hands are dim)
      paper: mk({ map: T.paper, roughness: 0.93, metalness: 0, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: T.paper, emissiveIntensity: 0.2 }),
      roll: mk({ map: T.roll, roughness: 0.9, metalness: 0 }),
      wood: (Wm && Wm.wood) || mk({ color: 0x4a3020, roughness: 0.6 }),
      gold: mk({ color: 0x8e7448, metalness: 0.85, roughness: 0.46 }),
      wax: mk({ color: 0x5a2018, roughness: 0.36, metalness: 0, bumpMap: T.seal, bumpScale: 1.2 }),
      cord: mk({ color: 0x5a4a36, roughness: 0.88, metalness: 0, bumpMap: T.cord, bumpScale: 1.5 }),
    };
    return MT;
  }

  // ------------------------------------------------ the parts
  // one roller in its own space: y along its axis, 0 at the sheet's foot; the wound sheet (its radius set by scaling x and z), the
  // turned wooden rod through it (a knob and a handle below, a finial above), dull gold discs at both ends of the roll
  const GEO = {};
  function geos() {
    if (GEO.body) return GEO;
    const L = (pts, n) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n || 18);
    GEO.body = new THREE.CylinderGeometry(1, 1, H, 28, 1, true); GEO.body.translate(0, H / 2, 0);
    GEO.handle = L([[0, -0.074], [0.0042, -0.0737], [0.0063, -0.071], [0.0067, -0.0672], [0.0054, -0.0638], [0.0047, -0.0605], [0.0049, -0.05], [0.0056, -0.037], [0.0059, -0.026], [0.0052, -0.017], [0.0047, -0.009], [0.0046, 0.0], [0.0046, H], [0.0047, H + 0.008], [0, H + 0.009]]);
    GEO.collar = L([[0.0046, -0.0074], [0.0158, -0.0066], [COLLAR, -0.0047], [COLLAR, -0.0024], [0.0166, -0.0008], [0.0046, 0]], 24);
    GEO.top = GEO.collar.clone(); GEO.top.scale(1, -1, 1); GEO.top.translate(0, H, 0);
    // (the inside out after the mirror: the faces turned back)
    { const ix = GEO.top.index; if (ix) { const a = ix.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 2]; a[i + 2] = t; } } GEO.top.computeVertexNormals(); }
    GEO.finial = L([[0.0046, H + 0.0072], [0.0066, H + 0.0098], [0.0094, H + 0.0152], [0.0099, H + 0.0196], [0.0081, H + 0.0242], [0.0047, H + 0.0272], [0.0057, H + 0.0306], [0.0061, H + 0.0338], [0.0041, H + 0.0372], [0, H + 0.0392]]);
    GEO.ferrule = L([[0.0057, -0.0675], [0.0069, -0.0668], [0.0069, -0.0612], [0.0055, -0.0605]], 18);
    // the seal: a blob of wax pressed flat, its edge squeezed out unevenly, its face domed with the stamp's ring in it
    const sg = new THREE.CylinderGeometry(0.0102, 0.0112, 0.0038, 30, 2);
    { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < 1e-5) { if (y > 0) p.setY(i, y + 0.0006); continue; } const a = Math.atan2(z, x), k = 1 + 0.09 * Math.sin(a * 3 + 1.3) + 0.06 * Math.sin(a * 7 + 0.4) + 0.05 * (hash(Math.round(a * 4), 0, 5) - 0.5); p.setX(i, x * k); p.setZ(i, z * k); if (y < 0) p.setY(i, y - 0.0005 * (k - 1) * 10); } sg.computeVertexNormals(); }
    sg.rotateX(Math.PI / 2);   // (its face to +z: out of the bundle)
    GEO.seal = sg;
    // its two halves as it cracks (each a half of the same blob)
    GEO.half = [0, 1].map((s) => { const h = new THREE.CylinderGeometry(0.0104, 0.0112, 0.0038, 14, 1, false, s * Math.PI, Math.PI); h.rotateX(Math.PI / 2); return h; });
    return GEO;
  }
  function roller(M) {
    const g = new THREE.Group(), G0 = geos();
    const body = new THREE.Mesh(G0.body, M.roll), rod = new THREE.Mesh(G0.handle, M.wood);
    g.add(body, rod, new THREE.Mesh(G0.collar, M.gold), new THREE.Mesh(G0.top, M.gold), new THREE.Mesh(G0.finial, M.gold), new THREE.Mesh(G0.ferrule, M.gold));
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
    return { g, body };
  }
  // the cord bound twice round the closed bundle (in the bundle's space: x across the two rolls, y up their axes, z out of the front),
  // knotted at the front under the seal, its two ends hanging
  function cordGeo() {
    if (GEO.cord) return GEO.cord;
    const s = SEP0 / 2, r = R0 + 0.0013, list = [];
    for (const [y0, y1] of [[0.49 * H, 0.505 * H], [0.565 * H, 0.55 * H]]) {
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const a = i / 40 * Math.PI * 2, y = y0 + (y1 - y0) * (0.5 - 0.5 * Math.cos(a));
        // round the right roll's outer half, across the back, round the left's, across the front
        let x, z;
        if (a < Math.PI) { const b = -Math.PI / 2 + a; x = s + Math.cos(b) * r; z = Math.sin(b) * r; }
        else { const b = Math.PI / 2 + (a - Math.PI); x = -s + Math.cos(b) * r; z = Math.sin(b) * r; }
        pts.push(new V3(x, y, z * 1.02));
      }
      list.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 80, 0.0013, 6, true));
    }
    // the knot and the two ends hanging from it
    const k = new THREE.SphereGeometry(0.0034, 10, 8); k.scale(1.3, 1, 0.8); k.translate(0, 0.53 * H, r + 0.0012); list.push(k);
    for (const sd of [-1, 1]) {
      const pts = [V(0, 0.53 * H, r + 0.0018), V(sd * 0.004, 0.5 * H, r + 0.0034), V(sd * 0.007, 0.43 * H, r + 0.003), V(sd * 0.0085, 0.36 * H, r + 0.0042)];
      list.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.0012, 6, false));
    }
    GEO.cord = list;
    return list;
  }
  function seal(M) { const m = new THREE.Mesh(geos().seal, M.wax); m.position.set(0, 0.535 * H, R0 + 0.0042); return m; }

  // ------------------------------------------------ the closed bundle (a scroll on the floor, and its start in the hands)
  // In its own space: the rolls side by side along x, up y, the seal out to +z; the sheet's foot at y = 0.
  function bundle(M, mw) {
    const g = new THREE.Group(), a = roller(M), b = roller(M);
    a.g.position.x = SEP0 / 2; b.g.position.x = -SEP0 / 2; a.body.scale.set(R0, 1, R0); b.body.scale.set(R0, 1, R0);
    b.body.rotation.y = 2.1;
    const cord = new THREE.Group(); for (const geo of cordGeo()) cord.add(new THREE.Mesh(geo, mw ? mw.cord : M.cord));
    const sl = seal(mw ? { wax: mw.wax } : M);
    g.add(a.g, b.g, cord, sl);
    // (the sheet's edge where it comes off the one roll onto the other: a sliver between them)
    const gap = new THREE.Mesh(new THREE.PlaneGeometry(0.004, H), M.roll); gap.position.set(0, H / 2, R0 * 0.82); g.add(gap);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; } });
    return { g, cord, seal: sl };
  }

  // ------------------------------------------------ the scrolls lying in the world
  TM.list = [];      // (yours: { pos, g, ... })
  TM.ghosts = [];    // (co-op: the others')
  let world = null;
  const clearWorld = () => {
    for (const t of TM.list.concat(TM.ghosts)) disposeTome(t);
    TM.list.length = 0; TM.ghosts.length = 0; TM.reading = null; markers(true);
  };
  function disposeTome(t) {
    if (t.g && t.g.parent) t.g.parent.remove(t.g);
    if (t.fx && t.fx.parent) t.fx.parent.remove(t.fx);
    lamp(t, false);
  }
  // (a lamp that is out takes no place among the world's lights: its intensity is what the light pool looks at)
  const lamp = (t, on) => { if (t.light) { t.light.on = on; t.light.intensity = on ? 2.6 : 0; } };
  // the scroll lying on its side, its seal up; around it a shaft of dusty light falling on it, a little light on the floor round it,
  // and a small lamp of the world's light pool (a warm one, steady). ghost: another player's (co-op): no shaft, their name over it
  function makeTome(pos, cls, o) {
    o = o || {};
    const M = mats(), tones = classTones(cls);
    const mw = { wax: M.wax.clone(), cord: M.cord.clone() }; mw.wax.color.copy(tones.wax); mw.cord.color.copy(tones.cord);
    const B = bundle(M, mw), k = 1.35;
    const g = new THREE.Group(), inner = new THREE.Group();
    // (on its side: the rolls' axes along the floor, the seal up; it rests on its gold discs)
    B.g.rotation.x = -Math.PI / 2; B.g.position.set(0, COLLAR * k, H / 2 * k); B.g.scale.setScalar(k);
    inner.add(B.g); g.add(inner);
    g.position.copy(pos); g.rotation.y = hash(pos.x, pos.z, 3) * Math.PI * 2;
    const t = { pos: pos.clone(), g, inner, cls, ghost: !!o.ghost, owner: o.owner, name: o.name, fall: 0, fallH: o.fallH || 0, landed: !o.fallH, mw, born: G.game ? G.game.time : 0 };
    const fx = new THREE.Group(); fx.position.copy(pos);
    if (!t.ghost) {
      const T = textures();
      // (a sheet turned to the eye each frame: a shaft of light has no hard sides from anywhere)
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 4.6), new THREE.MeshBasicMaterial({ map: T.shaft, color: 0xcdb68c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      shaft.position.y = 2.3; shaft.renderOrder = 4; fx.add(shaft);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(0.9, 28), new THREE.MeshBasicMaterial({ map: G.Tex.spr.soft, color: 0xc9ae78, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      pool.rotation.x = -Math.PI / 2; pool.position.y = 0.02; fx.add(pool);
      t.shaft = shaft; t.pool = pool;
      if (world && world.lightSources) { t.light = { pos: pos.clone().add(V(0, 0.55, 0)), color: '#d8bd8a', intensity: 0, range: 4.5, flame: 0, emit: false, ph: 0, prio: 1.3, steady: true, on: false }; world.lightSources.push(t.light); }
    } else {
      // (whose it is, in their colour, over it)
      const c = document.createElement('canvas'); c.width = 256; c.height = 64; const gx = c.getContext('2d');
      gx.font = '700 30px "Noto Sans JP", sans-serif'; gx.textAlign = 'center'; gx.textBaseline = 'middle'; gx.lineWidth = 6; gx.strokeStyle = 'rgba(0,0,0,.85)'; gx.strokeText('📜 ' + (o.name || ''), 128, 34); gx.fillStyle = o.col || '#e8d6b0'; gx.fillText('📜 ' + (o.name || ''), 128, 34);
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, opacity: 0.85 })); sp.scale.set(1.6, 0.4, 1); sp.position.y = 0.75; fx.add(sp);
    }
    t.fx = fx;
    if (t.fallH) { inner.position.y = t.fallH; inner.rotation.set(0.6, 0, 0.9); }
    if (world) { world.group.add(g); world.group.add(fx); }
    return t;
  }

  // ------------------------------------------------ where a scroll may lie
  // floor you walk to (on the paths the foes walk too: nav), level, in the clear up to above the head with room to stand by it; not in
  // a pit, lava, poison, a vent, deep water or a gate; not on a chest, another scroll or a shop's stand
  function inGate(x, z) {
    const w = G.world; if (!w || !w.triggers) return false;
    for (const t of w.triggers) { if (t.kind !== 'exit') continue; const r = t._r || t; if (x > r.x0 - 0.6 && x < r.x1 + 0.6 && z > r.z0 - 0.6 && z < r.z1 + 0.6) return true; }
    return false;
  }
  function spotOk(w, x, z, y, taken) {
    if (!w.nf || x < 1.5 || z < 1.5 || x > w.W - 1.5 || z > w.D - 1.5) return null;
    const i = w.navIdx(x, z, y + 1.5); if (i < 0 || w.nb[i] || !(w.nf[i] > -50) || (w.reachMask && !w.reachMask[i])) return null;
    const f = w.nf[i];
    if (f < (w.killY || -9) + 1) return null;
    for (const q of w.deepWater || []) if (x > q.x0 - 0.8 && x < q.x1 + 0.8 && z > q.z0 - 0.8 && z < q.z1 + 0.8) return null;
    // (what burns or bites: not in it - a walkway well above it is as good as any floor)
    for (const q of w.fields || []) if ((q.kind === 'lava' || q.kind === 'poison' || q.kind === 'vent' || q.kind === 'water') && f < (q.y || 0) + (q.vdist || 1.2) && x > q.x0 - 0.8 && x < q.x1 + 0.8 && z > q.z0 - 0.8 && z < q.z1 + 0.8) return null;
    if (inGate(x, z)) return null;
    let gy = -Infinity, mid = null;
    for (const [a, b] of [[0, 0], [-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) { const g = w.groundAt(V(x + a, f + 0.4, z + b), 0.05, 0.8); if (!(g > f - 0.12) || !(g < f + 0.12)) return null; if (mid === null) mid = g; gy = Math.max(gy, g); }
    // (it lies as high as the highest of these: on a slope it hung in the air over its own middle)
    if (gy - mid > 0.12) return null;
    if (w.voidBelow && w.voidBelow(x, gy + 0.2, z)) return null;
    const free = (x0, y0, z0, x1, y1, z1) => { if (!w.boxFree(x0, y0, z0, x1, y1, z1)) return false; for (const b of w.visBoxes || []) if (b[3] > x0 && b[0] < x1 && b[4] > y0 && b[1] < y1 && b[5] > z0 && b[2] < z1) return false; return true; };
    if (!free(x - 0.4, gy + 0.06, z - 0.4, x + 0.4, gy + 1.9, z + 0.4)) return null;
    // (somewhere beside it to stand and reach down to it)
    let stand = false; for (const [a, b] of [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) if (free(x + a - 0.35, gy + 0.1, z + b - 0.35, x + a + 0.35, gy + 1.8, z + b + 0.35)) { stand = true; break; }
    if (!stand) return null;
    for (const it of w.interactables || []) if (it.pos && Math.hypot(it.pos.x - x, it.pos.z - z) < 1.5 && Math.abs(it.pos.y - gy) < 2.5) return null;
    for (const q of taken) if (Math.hypot(q.x - x, q.z - z) < 1.2) return null;
    const S = G.game && G.game.shop; if (S && S.offers) for (const o of S.offers) if (o.pos && Math.hypot(o.pos.x - x, o.pos.z - z) < 1.4) return null;
    return gy;
  }
  // n places as near at as there are, spread round it (slot: this player's place among the players, co-op), nearest first
  function spots(at, n, slot) {
    const w = G.world, out = [], taken = TM.list.concat(TM.ghosts).map((t) => t.pos);
    const sl = slot || { i: 0, n: 1 }, a0 = sl.i * 2.4 + 0.7, r0 = sl.n > 1 ? 0.6 + sl.i * 1.3 : 0;
    const tryFrom = (c, rmax) => {
      for (let r = r0; r <= rmax && out.length < n; r += 0.5) {
        const m = Math.max(1, Math.round(r * 5));
        for (let j = 0; j < m && out.length < n; j++) {
          const a = a0 + j / m * Math.PI * 2, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
          const y = spotOk(w, x, z, c.y, taken.concat(out)); if (y !== null) out.push(V(x, y, z));
        }
      }
    };
    if (w && w.nf) { tryFrom(at, 16); if (out.length < n) { const P = G.player; tryFrom(P.pos, 12); } }
    // (nowhere near: the nearest place there is on ground one gets to. Down in the melt of a foundry as it came, it lay on the bottom of it)
    if (w && w.nf && w.reachMask && out.length < n) {
      const L = []; for (let i = 0; i < w.nf.length; i++) if (w.reachMask[i] && !w.nb[i]) { const x = (i % w.N) % w.Wn - w.xo + 0.5, z = (((i % w.N) / w.Wn) | 0) - w.zo + 0.5; L.push([(x - at.x) ** 2 + (z - at.z) ** 2 + (w.nf[i] - at.y) ** 2, x, z, w.nf[i]]); }
      L.sort((a, b) => a[0] - b[0]);
      for (let k = 0; k < L.length && out.length < n; k++) { const [, x, z, f] = L[k], y = spotOk(w, x, z, f, taken.concat(out)); if (y !== null) out.push(V(x, y, z)); }
    }
    // (nowhere at all: at your feet)
    // (on the floor under that spot when there is one near your feet's height, else at your feet: never in the air when you jump)
    while (out.length < n) {
      const P = G.player, f = P.forward(); f.y = 0; f.normalize();
      const q = P.pos.clone().addScaledVector(f, 1 + out.length * 0.8), g = w ? w.groundAt(V(q.x, P.pos.y + 0.4, q.z), 0.05, 3) : -Infinity, g0 = w ? w.groundAt(V(P.pos.x, P.pos.y + 0.4, P.pos.z), 0.05, 3) : -Infinity;
      if (g > -50) q.y = g; else if (g0 > -50) { q.set(P.pos.x, g0, P.pos.z); } else q.y = P.pos.y;
      out.push(q);
    }
    return out;
  }

  // ------------------------------------------------ dropping
  // co-op asks: this player's place among the players, and is told of each drop and each one read
  TM.slot = () => ({ i: 0, n: 1 });
  TM.onDrop = null; TM.onTake = null;
  const own = () => TM.list.filter((t) => !t.gone);
  TM.pending = () => own().length;
  // how many scrolls are owed and not lying here (the one being read counts as lying here)
  const missing = () => (CLS() ? CLS().perkDue() : 0) - own().length;
  // drop the scrolls owed after a guardian's fall (game.js clearArea). at: where it fell (its body; else the last place it was seen)
  TM.drop = function (at) {
    const GM = G.game; if (!GM || !GM.run || GM.tutorial) return;
    if (G.Run.isLast(GM.area)) return;   // (the run ends there: no 秘伝)
    at = (at && at.clone()) || (lastBoss && lastBoss.clone()) || (G.world && G.world.arenaCenter && G.world.arenaCenter.clone()) || G.player.pos.clone();
    const area = GM.area, w0 = G.world;
    // (a moment after the guardian's last burst: it falls out of the smoke. And by then the co-op chests round the centre stand)
    setTimeout(() => {
      if (G.world !== w0 || GM.area !== area || !GM.run) return;
      const n = missing(); if (n <= 0) return;
      place(n, at, { fallH: 2.4 });
    }, 650);
  };
  function place(n, at, o) {
    const GM = G.game, cls = G.player.cls;
    const pts = o.pts || spots(at, n, TM.slot());
    const made = [];
    pts.slice(0, n).forEach((p, k) => {
      const t = makeTome(p, cls, { fallH: o.fallH ? o.fallH + k * 0.5 : 0 });
      t.delay = k * 0.22; t.inner.visible = !t.fallH || !t.delay;
      TM.list.push(t); made.push(t);
      if (!t.fallH) { landed(t, true); }
    });
    // (kept with the run: a run resumed in this area puts them back where they lay)
    GM.run.tomeAt = { a: GM.area, p: TM.list.map((t) => [+t.pos.x.toFixed(2), +t.pos.y.toFixed(2), +t.pos.z.toFixed(2)]) };
    TM.announced = false;
    if (TM.onDrop) { try { TM.onDrop(TM.list.map((t) => t.pos)); } catch (e) { console.warn(e); } }
    return made;
  }
  function landed(t, quiet) {
    t.landed = true; t.inner.position.y = 0; t.inner.rotation.set(0, 0, 0); t.inner.visible = true;
    lamp(t, true);
    if (!quiet) {
      if (G.sfx.tome) G.sfx.tome('drop', t.pos);
      const F = G.fx; if (F && F.norm) for (let i = 0; i < 9; i++) { const a = Math.random() * 6.283, s = 0.4 + Math.random() * 0.5; F.norm.spawn(t.pos.x + Math.cos(a) * 0.15, t.pos.y + 0.05, t.pos.z + Math.sin(a) * 0.15, Math.cos(a) * s, 0.15 + Math.random() * 0.2, Math.sin(a) * s, 0.8 + Math.random() * 0.5, 0.12, 0.45, 0.42, 0.38, 0.33, 0.35, -0.2, 2.5); }
    }
  }
  TM.missing = () => missing();
  // one scroll laid at a given place (meta.js: the 一の巻 bought, laid in the lift chamber at the start): exact, there; else the nearest
  // free floor round it. fallH 0: lying there already (laid again on a world made again). start: its marker shown before the area is cleared
  TM.lay = function (at, o) {
    o = o || {};
    const GM = G.game; if (!GM || !GM.run || GM.tutorial || !G.world || G.world !== world || !G.player || missing() <= 0) return null;
    const made = place(1, at, o.exact ? { pts: [at.clone()], fallH: o.fallH || 0 } : { fallH: o.fallH || 0 });
    for (const t of made) t.start = true;
    return made[0] || null;
  };
  // a 秘伝 owed and no scroll for it: brought back once the area is quiet (classes.js CL.tick asks every 2 s)
  TM.owed = function () {
    const GM = G.game, P = G.player; if (!GM || !GM.run || !G.world || GM.tutorial || P.dead) return false;
    if (GM.stage === 'boss' && G.Run.isLast(GM.area)) return false;
    const n = missing(); if (n <= 0) return false;
    const at = GM.run.tomeAt && GM.run.tomeAt.a === GM.area ? GM.run.tomeAt.p : null;
    // (where they lay, when this is the area they fell in and those places are still free; else before your feet)
    const back = at ? at.map((q) => V(q[0], q[1], q[2])).filter((q) => !TM.list.some((t) => t.pos.distanceTo(q) < 0.3)).slice(0, n) : [];
    if (back.length) place(back.length, null, { pts: back });
    const rest = n - back.length;
    if (rest > 0) {
      const f = P.forward(); f.y = 0; f.normalize();
      place(rest, P.pos.clone().addScaledVector(f, 2.2), { fallH: 1.6 });
      G.ui.toast('📜 まだ選んでいない秘伝がある — 秘伝の書が現れた', 'good');
    }
    return true;
  };

  // ------------------------------------------------ the others' scrolls (co-op)
  TM.ghost = function (owner, name, col, cls, pts) {
    if (!G.world) return;
    TM.unghost(owner);
    for (const p of pts || []) { const t = makeTome(V(p[0], p[1], p[2]), cls, { ghost: true, owner, name, col }); t.gname = name; t.gcls = cls; TM.ghosts.push(t); landed(t, true); t.inner.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.55; } }); }
  };
  TM.unghost = function (owner, k) {
    const mine = TM.ghosts.filter((t) => t.owner === owner);
    const go = k === undefined ? mine : mine.filter((t) => t.pos.distanceTo(V(k[0], k[1], k[2])) < 0.3).slice(0, 1);
    for (const t of go) { disposeTome(t); TM.ghosts.splice(TM.ghosts.indexOf(t), 1); }
  };

  // ------------------------------------------------ picking it up (game.js updateInteraction)
  TM.consider = function (consider) {
    if (TM.reading) return;
    for (const t of TM.list) if (t.landed && !t.gone) consider(t.pos.clone().setY(t.pos.y + 0.12), 0.7, { type: 'tome', t }, 3.2);
    for (const t of TM.ghosts) consider(t.pos.clone().setY(t.pos.y + 0.12), 0.55, { type: 'tome', t }, 3.2);
  };
  TM.prompt = function (best, I) {
    const t = best.t, C = CLS(), c = C.of(G.player.cls);
    if (t.ghost) { G.ui.showInteract({ key: 'tomeg' + t.owner, icon: '📜', name: `${t.name || '仲間'} の秘伝の書`, rc: '#b8a07a', cat: '拾えるのは本人だけ', desc: '', action: null }); return; }
    const tier = C.perksOf(G.player).length;
    G.ui.showInteract({ key: 'tome' + tier, icon: '📜', name: '秘伝の書', rc: c.col, cat: `秘伝 ${C.TIER[Math.min(1, tier)]} — ${c.icon} ${c.name}`, desc: '2つの秘伝から1つを選択', action: '拾う' });
    if (I.hit('interact')) TM.pick(t);
  };
  // read: the scroll in the hands ({ t, at: seconds since picked, shown: the choice is up, picked: a perk was taken })
  TM.reading = null;
  TM.pick = function (t) {
    const P = G.player, GM = G.game, C = CLS();
    if (TM.reading || !t || t.ghost || t.gone || P.dead || GM.state !== 'playing' || P.handsBlocked()) return false;
    if (C.perkDue() <= 0) { drop(t); return false; }
    P.beginHands('tome');
    if (G.CastAnim && G.CastAnim.stop) G.CastAnim.stop();
    t.g.visible = false; t.fx.visible = false; lamp(t, false);
    G.ui.showInteract(null);
    GM.state = 'buff';
    TM.reading = { t, at: 0, shown: false, picked: false, anim: false };
    if (G.sfx.tome) G.sfx.tome('pick');
    HPcls = P.cls; resetHolds();
    let ok = false; try { ok = !!(G.CastAnim && G.CastAnim.play('tome_open')); } catch (e) { console.error(e); ok = false; }
    TM.reading.anim = ok;
    markers(true);
    return true;
  };
  // (a scroll that is not wanted after all: gone from the floor)
  function drop(t) { t.gone = true; disposeTome(t); const i = TM.list.indexOf(t); if (i >= 0) TM.list.splice(i, 1); }
  function showChoice() {
    const R = TM.reading; if (!R || R.shown) return;
    R.shown = true; TM.shownAt = R.at;
    CLS().offerPerks(null, { one: true, tome: true, done: (pk) => chosen(pk) });
    place2();
  }
  // a perk taken: the scroll is used up; rolled up and put away
  function chosen() {
    const R = TM.reading; if (!R) return;
    R.picked = true;
    const t = R.t;
    drop(t);
    const GM = G.game;
    if (GM.run && GM.run.tomeAt && GM.run.tomeAt.a === GM.area) GM.run.tomeAt.p = GM.run.tomeAt.p.filter((q) => Math.hypot(q[0] - t.pos.x, q[2] - t.pos.z) > 0.3);
    if (TM.onTake) { try { TM.onTake([+t.pos.x.toFixed(2), +t.pos.y.toFixed(2), +t.pos.z.toFixed(2)]); } catch (e) { console.warn(e); } }
    TM.reading = null;
    closeArms();
  }
  function closeArms() {
    const CA = G.CastAnim, cur = CA && CA.current();
    if (cur && /^tome_/.test(cur.id)) { try { CA.play('tome_close'); } catch (e) { CA.stop(); } }
  }
  // the screen taken down without a choice (or the player fell): the scroll is laid back where it lay, the hands go down
  function abort() {
    const R = TM.reading; if (!R) return;
    TM.reading = null;
    const t = R.t; if (!t.gone) { t.g.visible = true; t.fx.visible = true; lamp(t, true); }
    closeArms();
    if (CLS()) CLS()._offering = false;
  }

  // ------------------------------------------------ the gates
  const _out = new V3(); let outOk = false;
  // yours still lies here: you may not go on
  TM.mustPick = function () { return own().length > 0 || (missing() > 0 && G.game && G.game.areaCleared && !(G.game.stage === 'boss' && G.Run.isLast(G.game.area))); };
  // held at the gate (solo: game.js checkTriggers asks with the trigger stepped into; co-op: sync.js): true when you are kept back
  TM.gate = function () {
    if (!TM.mustPick()) return false;
    if (!own().length) TM.owed();
    TM.hold();
    return true;
  };
  // set back to where you last stood before the gate (GM.boonGate too)
  TM.back = function () {
    const P = G.player;
    if (outOk) { P.pos.x = _out.x; P.pos.z = _out.z; if (Math.abs(P.pos.y - _out.y) < 1.2) P.pos.y = Math.max(P.pos.y, _out.y); }
    P.vel.x *= -0.2; P.vel.z *= -0.2;
  };
  TM.hold = function () {
    TM.back();
    // (a safety valve: held back a third time (times 1.5 s or more apart: one push back after another is one) with your scroll still far
    // off - it may lie where it cannot be reached after all (a floor that moved, water that rose, a device, co-op out of step) - it is
    // brought to your feet before the gate, so a run is never stuck at its gates)
    const now = G.game ? G.game.time : 0;
    if (now - holdT >= HOLD_GAP) TM.holds++;
    holdT = now;
    if (TM.holds >= 3) TM.summon();
    TM.nag();
  };
  const HOLD_GAP = 1.5, SUMMON_D = 6;
  let holdT = -1e9;
  TM.holds = 0;
  const resetHolds = () => { TM.holds = 0; holdT = -1e9; };
  // your scroll(s) more than 6 m off: taken up and laid again at your feet, as TM.owed lays one before you (the run's record and the others
  // in co-op told: the old place taken away, the new one given)
  TM.summon = function () {
    const P = G.player, far = own().filter((t) => t.landed && Math.hypot(t.pos.x - P.pos.x, t.pos.z - P.pos.z) > SUMMON_D);
    if (!far.length || TM.reading) return false;
    for (const t of far) {
      const q = [+t.pos.x.toFixed(2), +t.pos.y.toFixed(2), +t.pos.z.toFixed(2)];
      drop(t);
      if (TM.onTake) { try { TM.onTake(q); } catch (e) { console.warn(e); } }
    }
    const at = outOk ? _out.clone() : P.pos.clone();
    place(far.length, at, { fallH: 1.6 }); TM.announced = true;
    resetHolds();
    G.ui.toast('📜 秘伝の書が足元に現れた', 'good');
    return true;
  };
  let nagT = -9, nagEl = null, nagUntil = 0;
  TM.nag = function () {
    const now = performance.now();
    nagUntil = now + 4000;
    if (now - nagT < 2600) return;
    nagT = now;
    const t = nearest(), P = G.player, d = t ? Math.round(Math.hypot(t.pos.x - P.pos.x, t.pos.z - P.pos.z)) : 0;
    if (!nagEl) { nagEl = document.createElement('div'); nagEl.id = 'tome-nag'; document.body.appendChild(nagEl); }
    nagEl.innerHTML = `<b>📜 秘伝の書を拾っていない</b><small>秘伝を選ぶまで門は通れない${t ? `（${d}m 先・📜 の印）` : ''}</small>`;
    nagEl.classList.remove('on'); void nagEl.offsetWidth; nagEl.classList.add('on');
    clearTimeout(nagEl._t); nagEl._t = setTimeout(() => nagEl.classList.remove('on'), 2800);
    if (G.sfx.tome) G.sfx.tome('nag'); else G.sfx.ui('error');
  };
  function nearest() { const P = G.player; let b = null, bd = 1e9; for (const t of own()) { const d = t.pos.distanceTo(P.pos); if (d < bd) { bd = d; b = t; } } return b; }
  function inExit(p) {
    const w = G.world; if (!w || !w.triggers) return false;
    for (const t of w.triggers) { if (t.kind !== 'exit' || !t.exit || !t.exit.open) continue; const r = t._r || t; if (p.x > r.x0 - 0.25 && p.x < r.x1 + 0.25 && p.z > r.z0 - 0.25 && p.z < r.z1 + 0.25) return true; }
    return false;
  }

  // ------------------------------------------------ every frame (classes.js CL.tick)
  let lastBoss = null;
  TM.tick = function (dt) {
    const GM = G.game, P = G.player;
    if (G.world !== world) { clearWorld(); world = G.world; outOk = false; resetHolds(); }
    if (!world) return;
    const B = G.bosses && G.bosses.active; if (B && B.pos) lastBoss = (lastBoss || new V3()).copy(B.pos);
    if (!inExit(P.pos)) { _out.copy(P.pos); outOk = true; }
    const time = GM.time;
    for (const t of TM.list.concat(TM.ghosts)) {
      if (!t.landed) {
        if (t.delay > 0) { t.delay -= dt; if (t.delay > 0) continue; t.inner.visible = true; }
        t.fall += dt;
        const y = t.fallH - 4.9 * t.fall * t.fall;
        if (y <= 0) landed(t, false);
        else { t.inner.position.y = y; const k = 1 - clamp(t.fall / 0.75, 0, 1); t.inner.rotation.set(0.6 * k + Math.sin(t.fall * 9) * 0.2 * k, 0, 0.9 * k); }
        continue;
      }
      if (t.ghost || !t.shaft) continue;
      // (the shaft and the light on the floor come up after it lands, and breathe slowly)
      const age = time - (t.landT === undefined ? (t.landT = time) : t.landT), up = ss(0, 1.4, age), br = 0.86 + 0.14 * Math.sin(time * 1.3 + t.pos.x);
      t.shaft.material.opacity = 0.2 * up * br; t.pool.material.opacity = 0.22 * up * br;
      if (G.camera) t.shaft.rotation.y = Math.atan2(G.camera.position.x - t.pos.x, G.camera.position.z - t.pos.z);
      // (dust drifting up in it, near enough to be seen)
      const dd = t.pos.distanceToSquared(P.pos);
      if (dd < 900 && G.fx && G.fx.add && Math.random() < dt * 7 * up) { const a = Math.random() * 6.283, r = Math.random() * 0.38; G.fx.add.spawn(t.pos.x + Math.cos(a) * r, t.pos.y + 0.1 + Math.random() * 1.6, t.pos.z + Math.sin(a) * r, (Math.random() - 0.5) * 0.04, 0.08 + Math.random() * 0.1, (Math.random() - 0.5) * 0.04, 2.6, 0.025, 0.018, 0.95, 0.85, 0.65, 0.5, -0.02, 0.2); }
    }
    const R = TM.reading;
    if (R) {
      R.at += dt;
      if (P.dead) abort();
      else if (!R.shown && R.at >= (R.anim ? SHOW : 0.12)) showChoice();
      else if (R.shown && !R.picked && !document.querySelector('#screens :is(.pk-card, .nu-pk)')) abort();
      else if (R.shown) {
        // (the hands kept up while the choice is open, should their motion run out or be cut)
        const CA = G.CastAnim, cur = CA && CA.current();
        if (R.anim && CA && (!cur || !/^tome_(open|hold)$/.test(cur.id))) { try { CA.play('tome_hold'); } catch (e) { /* the choice without the hands */ } }
        place2();
      }
    }
    markers(false);
  };

  // ------------------------------------------------ the markers (where your scrolls lie: once the boon is chosen, through walls)
  let markEl = null;
  function markers(off) {
    const GM = G.game, P = G.player;
    const show = !off && !TM.reading && GM.state === 'playing' && ((GM.areaCleared && (!GM.rewardPending || GM.boonAside(GM.rewardPending))) || own().some((t) => t.start)) && own().some((t) => t.landed);
    if (!show) { if (markEl) markEl.style.display = 'none'; return; }
    if (!markEl) { markEl = document.createElement('div'); markEl.id = 'tome-marks'; (G.ui.el.hud || document.body).appendChild(markEl); }
    markEl.style.display = '';
    if (!TM.announced) { TM.announced = true; G.ui.toast('📜 秘伝の書が落ちている — 拾うと秘伝を1つ選べる', 'good'); }
    const W = window.innerWidth, Hh = window.innerHeight, v = new V3(), cam = G.camera, list = own(), nag = performance.now() < nagUntil;
    list.forEach((t, i) => {
      let el = markEl.children[i];
      if (!el) { el = document.createElement('div'); el.className = 'tm'; markEl.appendChild(el); }
      v.set(t.pos.x, t.pos.y + 0.9, t.pos.z).project(cam);
      let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * Hh;
      const behind = v.z > 1; if (behind) { x = W - x; y = Hh - 40; }
      let offs = behind || x < 30 || x > W - 30 || y < 60 || y > Hh - 60;
      if (G.ui.markClamp) { const c = G.ui.markClamp(x, y, 26, 20, el); x = c[0]; y = c[1]; offs = offs || c[2]; } // (a mark at the screen's edge stays clear of the HUD's columns and band: ui.js UI.markClamp)
      else { x = clamp(x, 30, W - 30); y = clamp(y, 60, Hh - 60); }
      const d = Math.round(Math.hypot(P.pos.x - t.pos.x, P.pos.z - t.pos.z));
      el.style.display = d < 2 ? 'none' : ''; el.style.transform = `translate(${x}px, ${y}px)`;
      el.classList.toggle('off', !!offs); el.classList.toggle('nag', !!nag);
      const h = `<span>📜</span><b>${d}m</b>`; if (el._h !== h) { el.innerHTML = h; el._h = h; }
    });
    while (markEl.children.length > list.length) markEl.lastChild.remove();
  }

  // ------------------------------------------------ the choice laid over the open sheet
  // The inked frame's corners on the sheet (the part of the picture inside it), seen through the arms' camera: the screen's box the
  // choice is written in (classes.js lays it out inside .pk-sheet). Without the arms (or on a phone, where the sheet is too small to
  // write on) the choice sits in the middle on a sheet of its own (css).
  const FU0 = 0.5 - WMAX / LTOT / 2 + 0.03, FV0 = 0.075;
  function place2() {
    const el = document.querySelector('#screens .pk-wrap.tome .pk-sheet'); if (!el) return;
    const flat = !HP || !HP.live || document.documentElement.classList.contains('m') || !TM.reading || !TM.reading.anim;
    el.parentElement.classList.toggle('flat', flat);
    if (flat) { el.style.left = el.style.top = el.style.width = el.style.height = ''; el.style.removeProperty('--sh'); return; }
    const cam = G.weapons.vmCam, W = window.innerWidth, Hh = window.innerHeight, v = new V3();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [a, b] of [[FU0, FV0], [1 - FU0, FV0], [FU0, 1 - FV0], [1 - FU0, 1 - FV0], [0.5, FV0], [0.5, 1 - FV0]]) {
      if (!sheetAt(a, b, v)) return;
      v.project(cam); const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * Hh;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    // (inside the frame a little, and never wider than the frame's half seen at an angle)
    const px = (x1 - x0) * 0.035, py = (y1 - y0) * 0.04;
    el.style.left = (x0 + px).toFixed(1) + 'px'; el.style.top = (y0 + py).toFixed(1) + 'px';
    el.style.width = (x1 - x0 - 2 * px).toFixed(1) + 'px'; el.style.height = (y1 - y0 - 2 * py).toFixed(1) + 'px';
    el.style.setProperty('--sh', (y1 - y0 - 2 * py).toFixed(1) + 'px');
  }
  // the point of the sheet at the picture's (u, v), where the sheet is now (false where that part is still wound in a roll)
  function sheetAt(u, v, out) {
    if (!HP || !HP.live) return false;
    const k = (u - HP.uL) / Math.max(1e-4, HP.uR - HP.uL); if (k < -0.02 || k > 1.02) return false;
    const gx = clamp(k, 0, 1) * NX, gy = clamp(v, 0, 1) * NY, i = Math.min(NX - 1, Math.floor(gx)), j = Math.min(NY - 1, Math.floor(gy)), fx = gx - i, fy = gy - j;
    const p = HP.pos, at = (a, b) => (b * (NX + 1) + a) * 3, A = at(i, j), B = at(i + 1, j), C = at(i, j + 1), D = at(i + 1, j + 1);
    for (let c = 0; c < 3; c++) { const top = p[A + c] + (p[B + c] - p[A + c]) * fx, bot = p[C + c] + (p[D + c] - p[C + c]) * fx; out.setComponent(c, top + (bot - top) * fy); }
    return true;
  }

  // ------------------------------------------------ the scroll in the hands (the prop of the motions below)
  // Made once. Its own matrix undoes the right hand's (castanim puts it in the hand), so what is inside it is laid in the arms' own
  // space, from where the two hands are each frame.
  let HP = null, HPcls = null;
  function handProp() {
    if (HP) return HP.g;
    const M = mats(), g = new THREE.Group(); g.matrixAutoUpdate = false;
    const rr = roller(M), rl = roller(M);
    const N = (NX + 1) * (NY + 1), pos = new Float32Array(N * 3), uv = new Float32Array(N * 2), idx = [];
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const pg = new THREE.BufferGeometry(); const pa = new THREE.BufferAttribute(pos, 3); pa.setUsage(THREE.DynamicDrawUsage); const ua = new THREE.BufferAttribute(uv, 2); ua.setUsage(THREE.DynamicDrawUsage);
    pg.setAttribute('position', pa); pg.setAttribute('uv', ua); pg.setIndex(idx); pg.computeVertexNormals(); pg.boundingSphere = new THREE.Sphere(new V3(), 3);
    const paper = new THREE.Mesh(pg, M.paper); paper.frustumCulled = false;
    const wax = M.wax.clone(), cordM = M.cord.clone();
    const bund = new THREE.Group(); bund.matrixAutoUpdate = false;
    const cord = new THREE.Group(); for (const geo of cordGeo()) cord.add(new THREE.Mesh(geo, cordM));
    const sl = seal({ wax }); bund.add(cord, sl);
    const halves = geos().half.map((h) => new THREE.Mesh(h, wax)); for (const h of halves) { h.visible = false; g.add(h); }
    g.add(rr.g, rl.g, paper, bund);
    g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
    HP = { g, rr, rl, paper, pos, uv, bund, cord, seal: sl, halves, wax, cordM, live: false, uL: 0.5, uR: 0.5, sep: SEP0, vs: 0, spin: 0, cls: null };
    return g;
  }
  const _m4 = new THREE.Matrix4(), _gR = new V3(), _gL = new V3(), _aR = new V3(), _aL = new V3(), _d = new V3(), _n = new V3(), _q = new QT(), _up = new V3(0, 1, 0);
  const _p = new V3(), _a = new V3(), _b = new V3(), _ax = new V3(), _mid = new V3(), _bx = new V3(), _by = new V3(), _bz = new V3();
  // the point of the roll the hand holds, in the hand's own space (the palm on the roll's side, the fingers round behind it)
  const gripLocal = (r, out) => out.set(0.004, -0.021 - r, -0.058);
  function tick(c, t, rig) {
    if (!HP) return;
    const hr = rig.R.hand, hl = rig.L.hand;
    hr.updateWorldMatrix(true, false); hl.updateWorldMatrix(true, false);
    HP.g.matrix.copy(_m4.copy(hr.matrixWorld).invert()); HP.g.matrixWorldNeedsUpdate = true;
    // (the class's tones in the wax and the cord)
    if (HP.cls !== HPcls) { HP.cls = HPcls; const tn = classTones(HPcls); HP.wax.color.copy(tn.wax); HP.cordM.color.copy(tn.cord); }
    // how far open: from how far apart the hands hold the rolls
    const r0 = HP.r || R0;
    hr.localToWorld(gripLocal(r0, _gR)); hl.localToWorld(gripLocal(r0, _gL));
    _aR.set(-1, 0, 0).transformDirection(hr.matrixWorld); _aL.set(-1, 0, 0).transformDirection(hl.matrixWorld);
    // (each roll stands up the way the hand holds it, drawn a little towards upright so the scroll hangs true)
    _aR.lerp(_up, 0.35).normalize(); _aL.lerp(_up, 0.35).normalize();
    const sep = _gR.distanceTo(_gL), open = ss(SEP0 + 0.01, SEP1 - 0.01, sep), dtt = t - (HP.lt === undefined ? t - 0.016 : HP.lt), dt = dtt > 1e-4 && dtt < 0.2 ? dtt : 0.016;
    HP.vs = HP.vs * 0.8 + 0.2 * Math.abs(sep - HP.sep) / dt; HP.sep = sep; HP.lt = t;
    const r = Math.sqrt(R1 * R1 + (R0 * R0 - R1 * R1) * (1 - open)); HP.r = r;
    // closed, the rolls are bound together: the left one laid against the right one (the right hand has the bundle), whatever the
    // left hand does; they part as the cord is off and the hands draw them apart
    const bind = 1 - ss(0.02, 0.25, open);
    _d.subVectors(_gL, _gR); _d.addScaledVector(_aR, -_d.dot(_aR)); if (_d.lengthSq() < 1e-8) _d.set(-1, 0, 0); _d.normalize();
    _p.copy(_gR).addScaledVector(_d, SEP0);
    _gL.lerp(_p, bind); _aL.lerp(_aR, bind).normalize();
    // the rolls: their foot below the hand by GRIP_Y of the sheet
    const roll = (R, g, ax, side) => {
      _a.copy(g).addScaledVector(ax, -GRIP_Y * H);
      R.g.position.copy(_a); R.g.quaternion.setFromUnitVectors(_up, ax);
      R.body.scale.set(r, 1, r);
      return _a;
    };
    const fR = roll(HP.rr, _gR, _aR).clone(), fL = roll(HP.rl, _gL, _aL).clone();
    // (each roll turns as the sheet comes off it)
    const wvis = Math.max(0.002, sep - 2 * r * 0.75);
    HP.rr.body.rotation.y = wvis / 2 / r * 0.5; HP.rl.body.rotation.y = 2.1 - wvis / 2 / r * 0.5;
    // the front: out of the sheet towards the eye
    _ax.addVectors(_aR, _aL).normalize(); _d.subVectors(fL, fR).normalize();
    _n.crossVectors(_d, _ax).normalize(); _mid.addVectors(fR, fL).multiplyScalar(0.5).addScaledVector(_ax, H / 2); if (_n.dot(_mid) > 0) _n.negate();
    // the sheet: from where it leaves the right roll (its front, inner side) to where it goes onto the left one; bowed a little away,
    // a ripple running through it while it is drawn open, settling as it stops
    HP.uL = 0.5 - wvis / LTOT / 2; HP.uR = 0.5 + wvis / LTOT / 2;
    const rip = Math.min(0.004, HP.vs * 0.006) * open, P = HP.pos, UV = HP.uv;
    for (let j = 0; j <= NY; j++) {
      const v = j / NY;
      const eR = _b.copy(fR).addScaledVector(_aR, v * H).addScaledVector(_d, r * 0.62).addScaledVector(_n, r * 0.78);
      const eL = _p.copy(fL).addScaledVector(_aL, v * H).addScaledVector(_d, -r * 0.62).addScaledVector(_n, r * 0.78);
      for (let i = 0; i <= NX; i++) {
        const u = i / NX, k = (j * (NX + 1) + i), s = Math.sin(Math.PI * u);
        const bow = -0.011 * s * open + rip * s * Math.sin(u * 11 + t * 26 + v * 2) + 0.0012 * Math.sin(u * 5.3 + v * 3.1) * open;
        P[k * 3] = eR.x + (eL.x - eR.x) * u + _n.x * bow; P[k * 3 + 1] = eR.y + (eL.y - eR.y) * u + _n.y * bow; P[k * 3 + 2] = eR.z + (eL.z - eR.z) * u + _n.z * bow;
        // (the picture runs from the right roll's side to the left's: u from uR down to uL, so it reads the right way round)
        UV[k * 2] = HP.uR + (HP.uL - HP.uR) * u; UV[k * 2 + 1] = v;
      }
    }
    const pg = HP.paper.geometry; pg.attributes.position.needsUpdate = true; pg.attributes.uv.needsUpdate = true; pg.computeVertexNormals();
    HP.paper.visible = wvis > 0.004;
    HP.live = true;
    // the bundle's own space (the cord, the seal): across the rolls, up them, out of the front
    _bx.copy(_d).negate(); _by.copy(_ax); _bz.copy(_n); _mid.addVectors(fR, fL).multiplyScalar(0.5);
    HP.bund.matrix.makeBasis(_bx, _by, _bz).setPosition(_mid); HP.bund.matrixWorldNeedsUpdate = true;
    // the seal broken at BREAK (the motion that opens it only), its halves falling away; the cord slipping down off the rolls and dropping
    const opening = c.id === 'tome_open', tb = t - BREAK;
    HP.seal.visible = opening && tb < 0;
    HP.cord.visible = opening && tb < 0.5;
    if (opening && tb >= 0 && tb < 0.5) { const fall = 0.25 * tb + 4.9 * Math.max(0, tb - 0.08) * Math.max(0, tb - 0.08); HP.cord.position.set(0, -fall / 1, 0); HP.cord.scale.setScalar(1 + tb * 0.5); }
    else { HP.cord.position.set(0, 0, 0); HP.cord.scale.setScalar(1); }
    for (let s = 0; s < 2; s++) {
      const h = HP.halves[s]; h.visible = opening && tb >= 0 && tb < 0.45;
      if (!h.visible) continue;
      const sd = s ? 1 : -1;
      h.position.copy(_mid).addScaledVector(_by, 0.535 * H - 4.9 * tb * tb - 0.05 * tb).addScaledVector(_bx, sd * (0.004 + 0.09 * tb)).addScaledVector(_bz, R0 + 0.0042 + 0.06 * tb);
      _q.setFromRotationMatrix(_m4.makeBasis(_bx, _by, _bz)); h.quaternion.copy(_q); h.rotateZ(sd * tb * 9); h.rotateX(tb * 6);
    }
    if (opening && !HP.cracked && tb >= 0) { HP.cracked = true; if (G.sfx.tome) G.sfx.tome('seal'); }
    if (!opening || tb < 0) HP.cracked = false;
  }

  // ------------------------------------------------ the motions of the arms (castanim.js)
  // Written for the right hand (the left the same in a mirror): where the hand holds its roll ('grip' targets below, in the arms'
  // space: the eye at the origin, -z ahead), turned so the palm is against the roll's outer side, the fingers round behind it, the
  // thumb up along its front. The wrist for a grip target: the target less the grip's own place in the hand, turned as the hand is.
  const HQ = [0.12, 0.18, -1.5], HQ_PRESS = [0.04, 0.32, -1.42];
  const wristFor = (g, q, r) => { const Q = new QT().setFromEuler(new THREE.Euler(q[0], q[1], q[2], 'XYZ')), o = gripLocal(r, new V3()).applyQuaternion(Q); return [g[0] - o.x, g[1] - o.y, g[2] - o.z]; };
  // the hand round a roll (closed: the thick bundle; open: the thinner roll), the thumb laid up along it
  const F_ROLL0 = { f: [[0.98, 1.3, 0.66, -0.06], [1.06, 1.38, 0.7, 0], [1.12, 1.44, 0.74, 0.05], [1.2, 1.5, 0.78, 0.1]], t: [0.78, 0.36, 0.3, 0.72] };
  // (round a thin rod the fingers close nearly to a fist behind the paper; the thumb lies on its face, towards the middle)
  const F_ROLL1 = { f: [[1.22, 1.52, 0.82, -0.04], [1.3, 1.6, 0.86, 0], [1.36, 1.66, 0.9, 0.03], [1.42, 1.7, 0.94, 0.07]], t: [0.86, 0.3, 0.22, 0.78] };
  const G_LOW = [0.06, -0.3, -0.32], G_CLOSED = [SEP0 / 2, -0.065, -0.38], G_OPEN = [SEP1 / 2, -0.055, -0.4];
  function openKeys() {
    const kc = wristFor(G_CLOSED, HQ, R0), kp = wristFor(G_CLOSED, HQ_PRESS, R0), ko = wristFor(G_OPEN, HQ, R1), kl = wristFor(G_LOW, HQ, R0);
    return [
      { t: 0, p: [kl[0] + 0.12, kl[1] - 0.2, kl[2] + 0.06], q: HQ, f: F_ROLL0 },
      { t: 0.3, p: kc, q: HQ, f: F_ROLL0, e: 'o' },
      // (the thumbs press into the seal and the wrists turn in: it cracks)
      { t: BREAK - 0.03, p: [kp[0] - 0.003, kp[1] - 0.002, kp[2]], q: HQ_PRESS, e: 'q' },
      { t: BREAK + 0.05, p: [kc[0] + 0.004, kc[1], kc[2]], q: HQ, e: 'o' },
      // drawn apart: the sheet comes off the rolls
      { t: 0.74, p: ko, q: HQ, f: F_ROLL1, e: 'o' },
      { t: 0.86, p: [ko[0] - 0.003, ko[1] + 0.002, ko[2]], e: 'b' },
      { t: HOLD_DUR, p: [ko[0] - 0.003, ko[1] + 0.002, ko[2]], e: 'l' }];
  }
  const holdKeys = () => { const ko = wristFor(G_OPEN, HQ, R1); return [{ t: 0, p: [ko[0] - 0.003, ko[1] + 0.002, ko[2]], q: HQ, f: F_ROLL1 }, { t: 0.2, e: 's' }, { t: HOLD_DUR, e: 'l' }]; };
  function closeKeys() {
    const kc = wristFor(G_CLOSED, HQ, R0);
    return [
      { t: 0, p: wristFor(G_OPEN, HQ, R1), q: HQ, f: F_ROLL1 },
      { t: 0.3, p: kc, q: HQ, f: F_ROLL0, e: 'q' },
      { t: 0.62, p: 'rest', q: [-0.4, 0.1, 0.5], f: 'rest', e: 'i' }];
  }
  const BODY_READ = [{ t: 0 }, { t: 0.3, p: -0.012, d: 0.004 }, { t: BREAK, p: -0.016, d: 0.006, f: 0.006 }, { t: 0.8, p: -0.02, d: 0.004 }, { t: HOLD_DUR, p: -0.02, d: 0.004 }];
  if (G.CastAnim && G.CastAnim.move) {
    const CA = G.CastAnim;
    CA.move('tome_open', () => ({ dur: HOLD_DUR, hit: 0.3, both: true, main: openKeys(), off: openKeys().map((k) => Object.assign({}, k, { t: k.t && k.t < HOLD_DUR ? k.t + 0.012 : k.t })), body: BODY_READ,
      snd: [[0, 'cl', 1.1], [0.16, 'sw', 0.14, 0.2], [BREAK - 0.04, 'cl', 1.2]], prop: handProp, tick }));
    CA.move('tome_hold', () => ({ dur: HOLD_DUR, hit: 0.1, both: true, main: holdKeys(), off: holdKeys(), body: [{ t: 0, p: -0.02, d: 0.004 }, { t: HOLD_DUR, p: -0.02, d: 0.004 }], snd: [], prop: handProp, tick }));
    CA.move('tome_close', () => ({ dur: 0.62, hit: 0.3, both: true, main: closeKeys(), off: closeKeys().map((k) => Object.assign({}, k, { t: k.t ? k.t + 0.01 : 0 })), body: [{ t: 0, p: -0.02, d: 0.004 }, { t: 0.3, p: -0.012, d: 0.006 }, { t: 0.62 }],
      snd: [[0, 'cl', 1], [0.3, 'cl', 0.8], [0.36, 'sw', 0.12, 0.18]], prop: handProp, tick }));
    CA.table({ tome_open: { m: 'tome_open', side: 'R', quiet: false }, tome_hold: { m: 'tome_hold', side: 'R' }, tome_close: { m: 'tome_close', side: 'R' } });
  }
  // (the unrolling's sound, as the hands draw the sheet off: started with the motion, timed to it)
  let snd = { open: -1, close: -1 };
  const _tick = TM.tick;
  TM.tick = function (dt) {
    _tick(dt);
    const CA = G.CastAnim, cur = CA && CA.current();
    if (HP && !(cur && /^tome_/.test(cur.id))) HP.live = false;
    if (cur && cur.id === 'tome_open') { if (snd.open < 0.44 && cur.t >= 0.44) { if (G.sfx.tome) G.sfx.tome('unroll'); } snd.open = cur.t; }
    else if (cur && cur.id === 'tome_close') { if (snd.close < 0 && cur.t >= 0) { if (G.sfx.tome) G.sfx.tome('roll'); } snd.close = cur.t; }
    else { snd.open = -1; snd.close = -1; }
  };

  // ------------------------------------------------ made ahead (warmup.js): the pictures, and the scroll's shaders in the world
  TM.warm = function (r) {
    try {
      textures(); mats(); geos(); cordGeo(); handProp();
      if (!r || !G.scene || !G.camera) return;
      const keep = world; world = null;
      const t = makeTome(V(0, -50, 0), 'soldier', {}); world = keep;
      G.scene.add(t.g, t.fx); t.shaft.material.opacity = 0.01; t.pool.material.opacity = 0.01;
      try { const cmp = () => r.compile(G.scene, G.camera); if (G.Post && G.Post.withTarget) G.Post.withTarget(cmp); else cmp(); } catch (e) { /* made at its first fall */ }
      G.scene.remove(t.g, t.fx);
      for (const k of ['paper', 'roll']) { try { r.initTexture(TX[k]); } catch (e) { /* sent at its first sight */ } }
    } catch (e) { console.warn('tome warm', e); }
  };
  // the same scroll for the late kit of each area (warmup.js): made there under the area's own lights (made at boot, under the title's,
  // the first scroll to fall in an area of other lights made its shaders again where it fell); built once, parked with the kit each area
  let kitT = null;
  TM.kitObj = function () {
    if (!kitT) {
      textures(); mats(); geos(); cordGeo();
      const keep = world; world = null;
      try { const t = makeTome(V(0, 0, 0), 'soldier', {}); t.shaft.material.opacity = 0.01; t.pool.material.opacity = 0.01; kitT = new THREE.Group(); kitT.add(t.g, t.fx); } finally { world = keep; }
    }
    return kitT;
  };
  // (for the tools and tests: the hand prop's state; where scrolls would lie; the scrolls taken off as when the area changes)
  TM._hp = () => HP;
  TM._spots = (at, n, slot) => spots(at, n, slot);
  TM._clear = () => clearWorld();
  TM.SHOW = SHOW;
})();
