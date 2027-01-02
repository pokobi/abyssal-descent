'use strict';
// The guardian of the neon city (neon), 夜警 (THE NIGHT WATCH): a security machine of the district that never came off its shift. It goes on
// its fists like a great ape: a low heavy chest over two short legs and two arms longer than it is tall, a cluster of camera lenses and two
// loudspeakers for a face, a light bar across its shoulders, a rotary gun for a right forearm, and - torn off a wall on its way up one -
// a shop's neon sign standing on its back, with a string of paper lanterns round its shoulder. It climbs the walls of the hall and fires down.
//  - Its back is its weak side: the cells that feed it stand there behind a cage, and on a wall they are turned to you. Shot enough up
//    there, it falls.
//  - Four limbs, each planted on a point of the world (the floor or a wall) until it steps (stepLimbs), the joints worked out from there
//    (poseBody). In a shared game only the joints go to the guests: how bright this or that burns rides on the places of hidden joints
//    (sig, sig2, sig3) and is read back on both sides (readLooks). Every joint is made in the constructor.
//  - Which walls it can climb is asked of the hall itself (wallSpots); where there is none (the extra's last field) it leaps instead.
(function () {
  const ID = 'fb_neon', FIELD = 'neon';
  const DEF = {
    id: ID, name: '夜警', title: 'THE NIGHT WATCH', icon: '🚨', field: true,
    desc: '無人になった街を今も巡回する警備機械。壁をよじ登り、右腕の機関砲で通りを掃射する。住人は帰らず、警報だけが鳴り続ける。',
    mech: ['背中の電源が弱点（+50%）', '壁にいる間は背中の電源の被ダメージ+100%', '壁で撃ち続けると落下して怯み', '掃射の後は機関砲が過熱して弱点（+100%）', '掃射は物陰か背後へ', '薙ぎ払いと衝撃波はジャンプで回避', '第3形態は装甲が剥がれる（+15%）'],
  };
  if (G.BOSSES && !G.BOSSES.some((b) => b.id === ID)) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
  if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['volt', 'water'];
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {})[FIELD] = ID; } // (its field's guardian, every time: runplan.js R.fixedBoss)
  if (G.Blame && G.Blame.BOSS) G.Blame.BOSS[ID] = { swipe: '薙ぎ払い', slam: '叩きつけ', rocket: '連射弾', mortar: '榴弾', charge: '突進', climb: '壁からの砲撃', volley: '掃射', leap: '飛びかかり', sign: '看板投げ', drones: '警備ドローン' };

  // ---- the numbers, in one place (base health and blows at the surface tier's measure: R.TIER_POW.grave = 4000 / 22)
  const NUM = {
    hp: 4000,
    fall: 0.05,            // so much of its health lost on a wall and it comes off it
    stun: 2.8,
    dmg: { sweep: 26, slam: 32, slamRing: 16, rocket: 13, mortar: 22, charge: 30, strafe: 19, pounce: 31, leap: 32, volley: 8, sign: 27, spark: 9 },
    mul: { cell: 1.5, cellWall: 2.0, hot: 2.0, limb: 0.8, bare: 1.15, stun: 1.3 },
    speed: 3.7, turn: 1.8, range: 7.5, radius: 2.6,
    cd: [1.5, 1.2, 1.0],
    p2: 2 / 3, p3: 1 / 3,
  };
  // ---- the three looks (a group of two or three in the extra wears them: setVariant): the shell / its darker plates / the band / the two
  // colours of the light bar / the lenses / the cells / the sign
  const VARS = [
    { paint: '#c9ccd0', trim: '#23272e', band: '#2f5fae', sirA: 0xff2a22, sirB: 0x2a6aff, eye: 0xffd9a0, cell: 0x58e0ff, sign: 0xff4fa0, sign2: 0x50e8ff },   // white and black, a blue band
    { paint: '#c98a1e', trim: '#2b2620', band: '#1c1a18', sirA: 0xffa020, sirB: 0xffd060, eye: 0xffb040, cell: 0xa8ff60, sign: 0x60ff90, sign2: 0xffe050 },   // the yellow of a works patrol
    { paint: '#3a3f4a', trim: '#5a1c20', band: '#b8bcc4', sirA: 0xff2020, sirB: 0xff5030, eye: 0xff5040, cell: 0xff6a3a, sign: 0xb060ff, sign2: 0xff5050 },   // riot black and dark red
  ];
  const COL = { phys: 0xff5030, shot: 0xffa040, elec: 0x80b0ff };
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] }; // (where a group stands, multiboss.js)
  const CONE = { half: 0.3, r: 16 };              // the fan of the long burst

  // ================================================================ surfaces and shapes
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const X = () => G.GFX || {};
  const PI = Math.PI, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, k) => a + (b - a) * k;
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  // (its painted pictures are the same on every page: a small dice of their own)
  let SEEDN = 7; const rnd = (a, b) => { SEEDN = (SEEDN * 16807) % 2147483647; return a + (b - a) * SEEDN / 2147483647; };
  let TEX = null;
  const texOf = (n, fb) => { let t = null; try { t = X().tex ? X().tex(n) : null; } catch (e) { t = null; } return t || fb || null; };
  function canvasTex(w, h, draw, rep) {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  }
  const wear = (g, w, h, n, k) => { for (let i = 0; i < n; i++) { g.globalAlpha = rnd(0.1, k); g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 9), rnd(1, 3)); } g.globalAlpha = 1; };
  function surfaces() {
    if (TEX) return TEX;
    SEEDN = 7;
    const T = (G.Tex && G.Tex.tex) || {};
    TEX = { paint: texOf('plPaint', T.metal), cast: texOf('castIron', T.metal), steel: texOf('steel', T.metal), gun: texOf('gunmetal', T.metal), rub: texOf('polymer', T.smooth), panel: texOf('plPanel', T.metal), plate: texOf('plPlate', T.metal), copper: texOf('plCopper', T.metal) };
    // the band of checks (white here: the shell's own colour is given by the material)
    TEX.band = canvasTex(512, 128, (g, w, h) => {
      g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#6a6e78'; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5);
      g.fillStyle = '#101114'; const s = h / 2; for (let i = 0; i < w / s; i++) g.fillRect(i * s, (i % 2) * s, s, s);
      g.fillStyle = '#7c7468'; wear(g, w, h, 260, 0.6);
    }, true);
    // letters painted on the shell, on nothing (oddscript.js)
    const word = (txt, n, w, h, px) => canvasTex(w, h, (g) => {
      g.clearRect(0, 0, w, h); G.Odd.text(g, txt, w / 2, h / 2, px, { n, w: 0.17, col: '#17191e', max: w * 0.86 });
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; wear(g, w, h, 160, 0.9); g.globalCompositeOperation = 'source-over';
    });
    TEX.kei = word('guard', 3, 256, 128, 92); TEX.num = word('unit', 1, 128, 128, 96);
    // the shop's sign, upright: a dark board in a steel frame, the tubes on it (drawn twice: a wide glow and the tube's white middle)
    TEX.sign = canvasTex(192, 640, (g, w, h) => {
      g.fillStyle = '#0c0a10'; g.fillRect(0, 0, w, h);
      const tube = (fn, col, lw) => { g.lineJoin = g.lineCap = 'round'; for (const [k, a, c] of [[4.2, 0.16, col], [2.4, 0.4, col], [1, 1, col], [0.36, 1, '#ffffff']]) { g.globalAlpha = a; g.strokeStyle = c; g.lineWidth = lw * k; fn(); } g.globalAlpha = 1; };
      tube(() => { g.beginPath(); g.moveTo(26, 14); g.lineTo(w - 26, 14); g.quadraticCurveTo(w - 14, 14, w - 14, 26); g.lineTo(w - 14, h - 26); g.quadraticCurveTo(w - 14, h - 14, w - 26, h - 14); g.lineTo(26, h - 14); g.quadraticCurveTo(14, h - 14, 14, h - 26); g.lineTo(14, 26); g.quadraticCurveTo(14, 14, 26, 14); g.stroke(); }, '#ff4fa0', 6);
      const lw = 7, neon = (txt, y, col) => { for (const [k, a, c] of [[4.2, 0.16, col], [2.4, 0.4, col], [1, 1, col], [0.36, 1, '#ffffff']]) { g.globalAlpha = a; G.Odd.text(g, txt, w / 2, y, 112, { n: 2, down: true, w: lw * k / 112, col: c }); } g.globalAlpha = 1; };
      neon('late', h * 0.27, '#50e8ff'); neon('open', h * 0.73, '#ffd070');
    });
    TEX.warn = canvasTex(128, 128, (g, s) => {
      g.fillStyle = '#d8b030'; g.fillRect(0, 0, s, s); g.strokeStyle = g.fillStyle = '#141210'; g.lineWidth = 8; g.strokeRect(6, 6, s - 12, s - 12);
      g.beginPath(); g.moveTo(72, 18); g.lineTo(40, 70); g.lineTo(60, 70); g.lineTo(50, 110); g.lineTo(90, 54); g.lineTo(68, 54); g.lineTo(84, 18); g.closePath(); g.fill();
      g.fillStyle = '#5a4028'; wear(g, s, s, 120, 0.6);
    });
    return TEX;
  }
  const stdMat = (tx, color, rough, metal, o) => {
    const m = new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(color), roughness: rough, metalness: metal }, tx && tx.map ? { map: tx.map, normalMap: tx.normalMap || null } : {}, tx && tx.orm ? { roughnessMap: tx.orm, aoMap: tx.orm, metalnessMap: tx.orm } : {}, o || {}));
    m.envMapIntensity = 0.5; m.userData.regrained = true; return m;
  };
  const glowMat = (hex, o) => new THREE.MeshBasicMaterial(Object.assign({ color: hex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }, o || {}));
  function makeMats() {
    const T = surfaces(), lit = (hex, c) => new THREE.MeshStandardMaterial({ color: c || 0x181a1e, emissive: new THREE.Color(hex), emissiveIntensity: 0, roughness: 0.25, metalness: 0.1 });
    const decal = (tx) => new THREE.MeshStandardMaterial({ map: tx, color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.7, metalness: 0.1 });
    const soft = G.Tex && G.Tex.spr ? G.Tex.spr.soft : null;
    return {
      paint: stdMat(T.paint, '#dfe2e6', 1, 0.4, { emissive: new THREE.Color(0x3a4250), emissiveIntensity: 0.42 }), trim: stdMat(T.paint, '#23272e', 1, 0.8), cast: stdMat(T.cast, '#4c4e54', 1, 1), steel: stdMat(T.steel, '#9a9ca0', 0.45, 1),
      gun: stdMat(T.gun, '#70747c', 1, 1, { emissive: new THREE.Color(0xff5a18), emissiveIntensity: 0 }), rub: stdMat(T.rub, '#1e1f22', 0.85, 0), plate: stdMat(T.plate, '#7c7f86', 1, 1), panel: stdMat(T.panel, '#4a505a', 1, 1),
      inner: stdMat(T.copper, '#b07848', 1, 1, { emissive: new THREE.Color(0x58e0ff), emissiveIntensity: 0 }),
      band: new THREE.MeshStandardMaterial({ map: T.band, color: new THREE.Color('#2f5fae'), roughness: 0.55, metalness: 0.15, emissive: new THREE.Color(0xffffff), emissiveMap: T.band, emissiveIntensity: 0.05 }),
      warn: new THREE.MeshStandardMaterial({ map: T.warn, roughness: 0.6, metalness: 0.2 }),
      kei: decal(T.kei), num: decal(T.num),
      sign: new THREE.MeshStandardMaterial({ map: T.sign, emissiveMap: T.sign, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0, color: 0x8a8a8a, roughness: 0.4 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x080a0d, roughness: 0.06, metalness: 0.7 }),
      eye: lit(0xffd9a0), cell: lit(0x58e0ff, 0x0c1a20), sirA: lit(0xff2a22, 0x3a0a08), sirB: lit(0x2a6aff, 0x081038), mark: lit(0xff3020, 0x300806),
      paper: new THREE.MeshStandardMaterial({ color: 0xa8281c, emissive: new THREE.Color(0xff4a20), emissiveIntensity: 0.0, roughness: 0.9 }),
      haloA: glowMat(0xff2a22, { map: soft }), haloB: glowMat(0x2a6aff, { map: soft }), beam: glowMat(0xffe8c0, { map: soft }), heat: glowMat(0xff6a20, { map: soft }),
    };
  }

  // ---- shapes, placed: what never moves by itself on a joint is gathered by material and merged into one mesh
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  function put(g, x, y, z, rx, ry, rz) { _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e); _p.set(x || 0, y || 0, z || 0); _m4.compose(_p, _q, _s.set(1, 1, 1)); g.applyMatrix4(_m4); return g; }
  const box = (w, h, d, r) => { const g = X().rbox ? X().rbox(w, h, d, r === undefined ? Math.min(0.07, Math.min(w, h, d) * 0.2) : r) : null; return g ? g.clone() : new THREE.BoxGeometry(w, h, d); };
  const cyl = (rt, rb, h, seg, open) => new THREE.CylinderGeometry(rt, rb, h, seg || 16, 1, !!open);
  const tor = (R, r, rs, ts, arc) => new THREE.TorusGeometry(R, r, rs || 6, ts || 24, arc === undefined ? PI * 2 : arc);
  // a plate narrower at one end: w0 x d0 at the top, w1 x d1 at the bottom, h high, its corners cut (c)
  function taper(w0, d0, w1, d1, h, c) {
    const ring = (w, d) => { const x = w / 2, z = d / 2; return [[x - c, z], [x, z - c], [x, -z + c], [x - c, -z], [-x + c, -z], [-x, -z + c], [-x, z - c], [-x + c, z]]; };
    const b = 0.09, R = [[ring(w0 - b * 2, d0 - b * 2), h / 2], [ring(w0, d0), h / 2 - b], [ring(w1, d1), -h / 2 + b], [ring(w1 - b * 2, d1 - b * 2), -h / 2]], P = [];
    const tri = (a, e, f) => { P.push(...a, ...e, ...f); }, at = (i, k) => { const q = R[i][0][k % 8]; return [q[0], R[i][1], q[1]]; };
    for (let i = 0; i < 3; i++) for (let k = 0; k < 8; k++) { tri(at(i, k), at(i + 1, k), at(i + 1, k + 1)); tri(at(i, k), at(i + 1, k + 1), at(i, k + 1)); }
    for (let k = 1; k < 7; k++) { tri(at(0, 0), at(0, k), at(0, k + 1)); tri(at(3, 0), at(3, k + 1), at(3, k)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(P.length / 3 * 2), 2));
    // (wound outward whichever way the ring was laid)
    g.computeVertexNormals(); { const p = g.attributes.position, n = g.attributes.normal; let s = 0; for (let i = 0; i < p.count; i++) s += p.getX(i) * n.getX(i) + p.getY(i) * n.getY(i) + p.getZ(i) * n.getZ(i); if (s < 0) { const a = p.array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } g.computeVertexNormals(); } }
    const ix = new Uint32Array(P.length / 3); for (let i = 0; i < ix.length; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
  }
  const _ra = new THREE.Vector3(), _rb = new THREE.Vector3();
  const rod = (a, b, r, seg, r2) => {
    _ra.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _ra.length(), g = new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, len, seg || 8, 1);
    g.translate(0, len / 2, 0); _q.setFromUnitVectors(_rb.set(0, 1, 0), _ra.normalize()); _m4.makeRotationFromQuaternion(_q); _m4.setPosition(a[0], a[1], a[2]); g.applyMatrix4(_m4); return g;
  };
  const hose = (pts, r, n) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n || 14, r, 7);
  function boxUV(g, k) {
    const P = g.attributes.position, N = g.attributes.normal, n = P.count, uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i)), nz = Math.abs(N.getZ(i)), x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      if (nx >= ny && nx >= nz) { uv[i * 2] = z * k; uv[i * 2 + 1] = y * k; } else if (ny >= nz) { uv[i * 2] = x * k; uv[i * 2 + 1] = z * k; } else { uv[i * 2] = x * k; uv[i * 2 + 1] = y * k; }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
  }
  // the band's checks go round what it is on: its height once over the picture, its length by the metre
  function bandUV(g, y0, h) {
    const P = g.attributes.position, N = g.attributes.normal, n = P.count, uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { uv[i * 2] = (Math.abs(N.getX(i)) > Math.abs(N.getZ(i)) ? P.getZ(i) : P.getX(i)) / (h * 4); uv[i * 2 + 1] = (P.getY(i) - y0) / h + 0.5; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
  }
  const UVK = { paint: 0.4, trim: 0.45, cast: 0.6, steel: 0.4, gun: 0.7, plate: 0.9, rub: 0.8, panel: 0.5, inner: 1.2 };
  function kit() {
    const L = new Map();
    return {
      add(k, g) { let a = L.get(k); if (!a) L.set(k, (a = [])); a.push(g); return g; },
      flush(j, M, o) {
        const out = {};
        for (const [k, list] of L) {
          for (const g of list) if (!g.index) { const n = g.attributes.position.count, ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1)); }
          let g = G.GFX && G.GFX.Geo ? G.GFX.Geo.merge(list) : list[0];
          if (UVK[k]) boxUV(g, UVK[k]);
          if (G.GFX && G.GFX.Geo && G.GFX.Geo.weld) g = G.GFX.Geo.weld(g);
          g.computeBoundingSphere();
          const m = new THREE.Mesh(g, M[k]); m.castShadow = !(o && o.flat); m.receiveShadow = true; j.add(m); out[k] = m;
          for (const s of list) if (s !== g) s.dispose();
        }
        L.clear(); return out;
      },
    };
  }
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
  const one = (parent, geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); parent.add(m); return m; };
  function bolts(K, k, ax, c, R, n, r, h) {
    for (let i = 0; i < n; i++) {
      const a = i / n * PI * 2, s = Math.sin(a) * R, co = Math.cos(a) * R, g = cyl(r, r, h, 6);
      if (ax === 'z') K.add(k, put(g, c[0] + co, c[1] + s, c[2], PI / 2)); else if (ax === 'x') K.add(k, put(g, c[0], c[1] + s, c[2] + co, 0, 0, PI / 2)); else K.add(k, put(g, c[0] + co, c[1], c[2] + s));
    }
  }

  // ================================================================ the body
  // Front is +z, its left +x. Metres. On its fists the shoulders are 5.6 m up; reared up, the head is at about 9.
  const L1 = 2.9, L2 = 3.1, L3 = 1.95, L4 = 1.95, SH = [2.3, 3.15, 0.15], HIP = [1.0, -0.1, 0], WRIST = 0.8, ANK = 0.55, MUZ = 1.35;
  function buildBody(root) {
    const M = makeMats(), J = { M, root, armorA: [], armorB: [] };
    J.body = joint(root, 0, 3.1, -1.1);
    // ---- the pelvis: a cast block between the hips' bearings, guard plates, the tail of cut cables
    {
      const K = kit(), j = J.body;
      K.add('cast', put(box(1.7, 0.9, 1.3, 0.12), 0, -0.05, 0)); K.add('trim', put(taper(1.9, 1.5, 1.3, 1.1, 0.7, 0.2), 0, -0.35, 0));
      K.add('paint', put(taper(1.5, 0.3, 1.0, 0.26, 1.0, 0.08), 0, -0.3, 0.78, -0.12)); K.add('paint', put(taper(1.6, 0.3, 1.1, 0.26, 1.1, 0.08), 0, -0.3, -0.8, 0.14));
      for (const s of [-1, 1]) { K.add('cast', put(cyl(0.5, 0.5, 0.5, 18), s * 0.92, -0.1, 0, 0, 0, PI / 2)); K.add('steel', put(cyl(0.2, 0.2, 0.62, 12), s * 0.95, -0.1, 0, 0, 0, PI / 2)); }
      for (let i = 0; i < 4; i++) K.add('rub', hose([[(i - 1.5) * 0.3, -0.2, -0.85], [(i - 1.5) * 0.42, -0.7, -1.2], [(i - 1.5) * 0.5, -1.3 - (i % 2) * 0.35, -1.25]], 0.06));
      K.add('warn', put(box(0.34, 0.34, 0.03, 0.01), 0.42, -0.1, -0.98, 0.14));
      K.flush(j, M);
    }
    // ---- the chest: a bellows of a waist, the ribcage, the yoke
    J.chest = joint(J.body, 0, 0.35, 0);
    {
      const K = kit(), c = J.chest;
      for (let i = 0; i < 5; i++) K.add('rub', put(tor(0.74 - Math.abs(i - 2) * 0.03, 0.13, 7, 20), 0, 0.12 + i * 0.2, 0, PI / 2));
      K.add('cast', put(cyl(0.68, 0.68, 1.1, 16), 0, 0.5, 0));
      for (const s of [-1, 1]) { K.add('steel', rod([s * 0.95, 0.0, 0.35], [s * 1.15, 1.4, 0.45], 0.09, 8)); K.add('cast', rod([s * 0.95, 0.0, 0.35], [s * 1.05, 0.75, 0.4], 0.15, 10)); }
      K.add('panel', put(taper(3.0, 1.9, 1.9, 1.4, 1.5, 0.3), 0, 1.75, 0.05));
      K.add('trim', put(taper(3.7, 2.1, 3.1, 2.0, 1.45, 0.35), 0, 3.05, 0.05));
      K.add('cast', put(cyl(0.6, 0.72, 0.5, 18), 0, 3.85, 0.65, 0.5)); K.add('rub', put(tor(0.55, 0.12, 7, 20), 0, 4.0, 0.78, PI / 2 + 0.5));
      // the shoulders' sockets
      for (const s of [-1, 1]) { K.add('cast', put(cyl(0.72, 0.8, 0.7, 20), s * 1.95, SH[1], SH[2], 0, 0, PI / 2)); bolts(K, 'steel', 'x', [s * 1.62, SH[1], SH[2]], 0.86, 10, 0.05, 0.1); }
      // the loudspeaker's grille low on the chest, conduits up to the neck
      K.add('gun', put(box(0.9, 0.62, 0.14, 0.05), 0, 1.72, 1.0)); for (let i = 0; i < 6; i++) K.add('rub', put(box(0.8, 0.045, 0.06, 0.01), 0, 1.5 + i * 0.088, 1.08));
      for (const s of [-1, 1]) K.add('rub', hose([[s * 0.5, 1.9, 1.0], [s * 0.62, 2.1, 1.12], [s * 1.2, 2.2, 1.0], [s * 1.5, 2.6, 0.6]], 0.075));
      K.flush(c, M);
      // the plates over it: they go when it is hurt (each a mesh of its own on a joint of its own)
      const plate = (L, x, y, z, rx, ry, rz, fn) => { const p = joint(c, x, y, z); p.rotation.set(rx, ry, rz); const k = kit(); fn(k); k.flush(p, M); L.push(p); return p; };
      for (const s of [-1, 1]) {
        plate(J.armorB, s * 0.92, 2.95, 1.12, -0.08, s * 0.2, 0, (k) => {
          k.add('paint', put(taper(1.7, 0.3, 1.35, 0.3, 1.5, 0.12), 0, 0, 0)); k.add('trim', put(box(1.35, 0.07, 0.34, 0.02), 0, 0.42, 0)); k.add('band', bandUV(put(box(1.52, 0.34, 0.34, 0.03), 0, -0.36, 0.01), -0.36, 0.34));
          for (const q of [-1, 1]) for (const r of [-1, 1]) k.add('steel', put(cyl(0.055, 0.055, 0.07, 6), q * 0.62, 0.02 + r * 0.6, 0.16, PI / 2));
        });
      }
      one(J.armorB[1], new THREE.PlaneGeometry(1.1, 0.55), M.kei, 0, 0.12, 0.157);
      for (const s of [-1, 1]) plate(J.armorB, s * 1.62, 1.8, 0.05, 0, 0, s * 0.3, (k) => { k.add('paint', put(taper(0.26, 1.5, 0.24, 1.1, 1.3, 0.09), 0, 0, 0)); k.add('trim', put(box(0.3, 0.09, 1.3, 0.02), 0, -0.1, 0)); });
      // what is bare under them: bus bars and windings
      const K2 = kit(); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) K2.add('inner', put(cyl(0.13, 0.13, 1.15, 12), s * (0.5 + i * 0.27), 2.95, 1.0 - i * 0.05)); K2.flush(c, M);
    }
    // ---- the power unit on its back: the cells behind a cage, fins, stacks
    {
      const K = kit(), z = -1.35;
      K.add('trim', put(taper(2.6, 1.0, 2.2, 0.9, 2.5, 0.25), 0, 2.4, z)); K.add('cast', put(box(2.1, 0.22, 0.5, 0.05), 0, 3.42, z - 0.5)); K.add('cast', put(box(2.1, 0.22, 0.5, 0.05), 0, 1.4, z - 0.5));
      K.add('gun', put(box(1.95, 1.8, 0.1, 0.02), 0, 2.4, z - 0.5));
      for (let i = 0; i < 5; i++) K.add('steel', rod([-0.98 + i * 0.49, 1.42, z - 0.76], [-0.98 + i * 0.49, 3.4, z - 0.76], 0.05, 6));
      for (const y of [1.95, 2.9]) K.add('steel', rod([-1.0, y, z - 0.77], [1.0, y, z - 0.77], 0.045, 6));
      for (const s of [-1, 1]) {
        for (let i = 0; i < 7; i++) K.add('plate', put(box(0.34, 0.05, 0.8, 0.01), s * 1.4, 1.6 + i * 0.26, z));
        K.add('cast', put(cyl(0.17, 0.2, 1.1, 14), s * 0.75, 3.95, z + 0.1, -0.35)); K.add('gun', put(cyl(0.2, 0.2, 0.2, 14, true), s * 0.75, 4.44, z - 0.08, -0.35));
        K.add('rub', hose([[s * 1.1, 1.5, z - 0.3], [s * 1.35, 0.9, z + 0.1], [s * 0.8, 0.3, -0.6]], 0.09));
      }
      K.add('warn', put(box(0.4, 0.4, 0.03, 0.01), -1.02, 3.42, z - 0.76)); K.add('steel', rod([-1.15, 3.6, z], [-1.5, 6.2, z - 0.7], 0.035, 5, 0.012));
      K.flush(J.chest, M);
      J.cells = []; for (let i = 0; i < 4; i++) { const c = joint(J.chest, -0.735 + i * 0.49, 2.4, z - 0.6); one(c, cyl(0.17, 0.17, 1.65, 14), M.cell, 0, 0, 0); J.cells.push(c); }
      J.cellHalo = one(J.chest, new THREE.PlaneGeometry(4.2, 3.6), M.heat.clone(), 0, 2.4, z - 0.9); M.cellGlow = J.cellHalo.material;
    }
    // ---- the light bar behind its neck
    {
      const K = kit(); K.add('trim', put(box(2.9, 0.16, 0.5, 0.04), 0, 3.86, -0.62)); for (const x of [-1.42, 0, 1.42]) K.add('cast', put(box(0.16, 0.42, 0.54, 0.04), x, 4.02, -0.62)); K.flush(J.chest, M);
      J.halo = []; for (const s of [-1, 1]) {
        const m = s < 0 ? 'sirA' : 'sirB'; one(J.chest, box(1.2, 0.32, 0.4, 0.1), M[m], s * 0.71, 4.06, -0.62).castShadow = true;
        for (const r of [0, PI / 2]) J.halo.push(one(J.chest, new THREE.PlaneGeometry(4.4, 3.0), s < 0 ? M.haloA : M.haloB, s * 0.71, 4.1, -0.62, 0, r, 0));
      }
    }
    // ---- the head: a cluster of lenses under a hood, a loudspeaker at each side
    J.head = joint(J.chest, 0, 4.15, 0.95);
    {
      const K = kit(), h = J.head;
      K.add('trim', put(taper(1.5, 1.35, 1.1, 1.0, 1.0, 0.2), 0, 0.35, 0.15)); K.add('paint', put(taper(1.7, 1.55, 1.62, 1.5, 0.3, 0.2), 0, 0.88, 0.12, 0.08)); K.add('paint', put(box(1.6, 0.14, 0.5, 0.05), 0, 0.84, 0.92, 0.2));
      K.add('paint', put(taper(1.0, 0.3, 0.7, 0.24, 0.42, 0.08), 0, -0.1, 0.78, 0.2)); K.add('glass', put(box(1.24, 0.72, 0.12, 0.04), 0, 0.42, 0.82));
      const lens = (x, y, r) => { K.add('gun', put(cyl(r * 1.25, r * 1.35, 0.26, 20, true), x, y, 0.95, PI / 2)); K.add('steel', put(tor(r * 1.2, 0.03, 6, 20), x, y, 1.07)); };
      lens(0.26, 0.42, 0.27); lens(-0.3, 0.58, 0.14); lens(-0.3, 0.24, 0.14);
      for (const s of [-1, 1]) { K.add('gun', put(new THREE.CylinderGeometry(0.34, 0.1, 0.7, 18, 1, true), s * 0.98, 0.45, 0.35, PI / 2)); K.add('steel', put(tor(0.34, 0.035, 6, 20), s * 0.98, 0.45, 0.7)); K.add('cast', put(cyl(0.13, 0.13, 0.5, 12), s * 0.98, 0.45, -0.05, PI / 2)); K.add('cast', put(box(0.4, 0.12, 0.16, 0.03), s * 0.8, 0.45, 0.0)); }
      K.add('steel', rod([0.6, 0.95, -0.35], [0.75, 2.1, -0.7], 0.022, 5)); K.add('rub', hose([[-0.35, 0.1, -0.5], [-0.5, -0.2, -0.8], [-0.35, -0.6, -0.6]], 0.07));
      K.flush(h, M); M.gun.side = THREE.DoubleSide;
      const eye = (x, y, r) => one(h, new THREE.SphereGeometry(r, 16, 10, 0, PI * 2, 0, PI / 2), M.eye, x, y, 0.86, PI / 2);
      eye(0.26, 0.42, 0.25); eye(-0.3, 0.58, 0.13); eye(-0.3, 0.24, 0.13);
      J.beam = one(h, put(new THREE.CylinderGeometry(0.2, 2.6, 11, 20, 1, true), 0, -5.5, 0), M.beam, 0.26, 0.42, 1.0, -PI / 2);
      J.beam.geometry.attributes.uv && (() => { const u = J.beam.geometry.attributes.uv; for (let i = 0; i < u.count; i++) { u.setX(i, 0.5); u.setY(i, 1 - u.getY(i) * 0.5); // (brightest at the lens, gone at its far end)
       } })();
      J.eyeW = joint(h, 0.26, 0.42, 1.1);
    }
    // ---- the arms
    const arm = (s) => {
      const A = { s, sh: joint(J.chest, s * SH[0], SH[1], SH[2]) }; A.el = joint(A.sh, 0, -L1, 0); A.hd = joint(A.el, 0, -L2, 0);
      const K = kit();
      K.add('cast', put(new THREE.SphereGeometry(0.68, 20, 14), 0, 0, 0)); K.add('trim', put(taper(0.95, 1.0, 0.8, 0.85, L1 - 1.0, 0.16), 0, -L1 / 2 - 0.05, 0)); K.add('steel', rod([s * 0.3, -0.5, -0.55], [s * 0.2, -L1 + 0.3, -0.5], 0.09, 8)); K.add('cast', rod([s * 0.3, -0.5, -0.55], [s * 0.25, -1.5, -0.53], 0.15, 10));
      K.add('rub', hose([[-s * 0.3, -0.4, 0.5], [-s * 0.55, -1.4, 0.6], [-s * 0.45, -L1 + 0.1, 0.45]], 0.07)); K.add('cast', put(cyl(0.52, 0.52, 1.1, 20), 0, -L1, 0, 0, 0, PI / 2)); K.add('steel', put(cyl(0.24, 0.24, 1.2, 14), 0, -L1, 0, 0, 0, PI / 2)); bolts(K, 'steel', 'x', [s * 0.56, -L1, 0], 0.38, 8, 0.045, 0.06);
      K.flush(A.sh, M);
      // the shell over the shoulder
      const P = joint(A.sh, s * 0.3, 0.2, 0); P.rotation.z = s * -0.12; const k = kit();
      k.add('paint', put(taper(1.5, 1.9, 1.75, 2.15, 1.35, 0.4), 0, 0.12, 0)); k.add('trim', put(taper(1.62, 2.02, 1.72, 2.1, 0.24, 0.4), 0, -0.6, 0)); k.add('band', bandUV(put(taper(1.62, 2.02, 1.68, 2.07, 0.34, 0.4), 0, 0.08, 0), 0.08, 0.34)); k.add('steel', put(cyl(0.22, 0.26, 0.16, 6), s * 0.1, 0.84, 0)); k.flush(P, M); A.pad = P;
      { const d = one(P, new THREE.PlaneGeometry(0.62, 0.62), M.num, s * 0.782, 0.46, 0, 0, s * PI / 2, 0); d.rotation.order = 'YXZ'; d.rotation.x = -0.09; }
      return A;
    };
    const AL = (J.al = arm(1)), AR = (J.ar = arm(-1)); J.armorA.push(AL.pad); // (the left shell goes first: the winding shows under it)
    { const K = kit(); K.add('inner', put(tor(0.6, 0.1, 8, 20), 0.25, 0.1, 0, 0, PI / 2)); K.add('inner', put(tor(0.55, 0.1, 8, 20), 0.45, 0.1, 0, 0, PI / 2)); K.flush(AL.sh, M); }
    {
      // the left: a heavy forearm, a fist of four fingers and a thumb
      const K = kit(), e = AL.el;
      K.add('paint', put(taper(1.05, 1.15, 1.45, 1.5, 2.1, 0.24), 0, -1.6, 0.04)); K.add('trim', put(taper(1.5, 1.56, 1.42, 1.46, 0.3, 0.24), 0, -2.6, 0.04)); K.add('band', bandUV(put(taper(1.36, 1.43, 1.44, 1.5, 0.36, 0.24), 0, -2.18, 0.04), -2.18, 0.36)); K.add('trim', put(taper(0.7, 0.3, 0.5, 0.3, 1.5, 0.1), 0, -1.3, -0.68)); K.add('steel', put(cyl(0.34, 0.34, 0.5, 16), 0, -2.9, 0)); K.add('cast', put(box(0.7, 0.7, 0.9, 0.1), 0, -0.45, 0));
      for (let i = 0; i < 3; i++) K.add('gun', put(box(0.06, 0.12, 0.7, 0.02), 0.68, -1.1 - i * 0.24, 0.04));
      K.flush(e, M);
      const H = AL.hd, k = kit(); k.add('cast', put(box(1.15, 0.5, 1.0, 0.12), 0, -0.2, 0.05)); k.add('paint', put(taper(1.2, 0.2, 1.05, 0.2, 0.5, 0.06), 0, -0.22, 0.6)); k.flush(H, M);
      J.fing = []; for (let i = 0; i < 4; i++) { const f = joint(H, -0.45 + i * 0.3, -0.4, 0.3), q = kit(); q.add('steel', put(cyl(0.11, 0.11, 0.24, 10), 0, 0, 0, 0, 0, PI / 2)); q.add('trim', put(box(0.24, 0.55, 0.28, 0.05), 0, -0.26, 0.02)); q.add('cast', put(taper(0.22, 0.26, 0.1, 0.08, 0.55, 0.03), 0, -0.7, -0.12, 0.5)); q.flush(f, M); J.fing.push(f); }
      { const f = joint(H, -0.5, -0.3, -0.25), q = kit(); q.add('trim', put(box(0.26, 0.5, 0.26, 0.05), 0, -0.22, 0)); q.add('cast', put(taper(0.2, 0.22, 0.09, 0.08, 0.45, 0.03), 0, -0.6, 0.08, -0.4)); q.flush(f, M); f.rotation.z = 0.35; J.thumb = f; }
    }
    {
      // the right: the gun on a slide along the forearm, a drum of shells outside it, a clawed skid to walk on
      const K = kit(), e = AR.el;
      K.add('cast', put(box(0.75, 0.8, 0.95, 0.1), 0, -0.45, 0)); K.add('paint', put(taper(1.0, 0.7, 1.15, 0.8, 1.9, 0.18), 0, -1.6, -0.35)); K.add('trim', put(taper(1.2, 0.84, 1.1, 0.76, 0.28, 0.18), 0, -2.55, -0.35)); K.add('band', bandUV(put(taper(1.13, 0.8, 1.17, 0.83, 0.34, 0.18), 0, -2.1, -0.35), -2.1, 0.34));
      K.add('gun', put(cyl(0.62, 0.62, 0.95, 22), -0.72, -0.95, 0.25, 0, 0, PI / 2 - 0.0)); K.add('steel', put(tor(0.5, 0.05, 6, 22), -1.21, -0.95, 0.25, 0, PI / 2)); bolts(K, 'steel', 'x', [-1.2, -0.95, 0.25], 0.32, 8, 0.05, 0.07); K.add('warn', put(box(0.03, 0.34, 0.34, 0.01), -1.215, -0.95, 0.25));
      for (const x of [-0.34, 0.34]) K.add('steel', rod([x, -0.5, 0.12], [x, -2.7, 0.12], 0.06, 8)); K.add('rub', hose([[0.35, -0.5, 0.4], [0.62, -1.2, 0.5], [0.45, -1.9, 0.6]], 0.08));
      K.add('steel', put(cyl(0.28, 0.28, 0.5, 14), 0, -2.9, -0.35));
      K.flush(e, M);
      const H = AR.hd, k = kit(); k.add('cast', put(box(0.8, 0.45, 0.7, 0.1), 0, -0.18, -0.35)); for (const x of [-0.32, 0, 0.32]) k.add('trim', put(taper(0.24, 0.5, 0.12, 0.3, 0.6, 0.05), x, -0.5, -0.25 + Math.abs(x) * -0.3, 0.12)); k.flush(H, M);
      J.gun = joint(e, 0, -1.1, 0.42); const g = kit(); g.add('gun', put(cyl(0.5, 0.56, 1.0, 22), 0, 0, 0)); g.add('trim', put(taper(1.0, 0.9, 1.0, 0.9, 0.7, 0.2), 0, 0.15, 0)); g.add('steel', put(tor(0.52, 0.05, 6, 24), 0, -0.5, 0, PI / 2)); g.add('mark', put(box(0.2, 0.08, 0.06, 0.02), 0, 0.3, 0.47)); g.flush(J.gun, M);
      J.spin = joint(J.gun, 0, -0.5, 0); const b = kit(); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; b.add('gun', put(cyl(0.105, 0.115, 2.4, 10, true), Math.cos(a) * 0.29, -1.2, Math.sin(a) * 0.29)); }
      for (const y of [-0.35, -1.3, -2.1]) b.add('steel', put(cyl(0.43, 0.43, 0.12, 24), 0, y, 0)); b.add('steel', put(cyl(0.1, 0.1, 2.1, 8), 0, -1.05, 0)); b.flush(J.spin, M);
      J.muz = joint(J.gun, 0, -3.0, 0); J.heatH = one(J.spin, new THREE.PlaneGeometry(1.5, 3.0), M.heat, 0, -1.3, 0); J.heatH2 = one(J.spin, new THREE.PlaneGeometry(1.5, 3.0), M.heat, 0, -1.3, 0, 0, PI / 2);
    }
    // ---- the legs
    const leg = (s) => {
      const L = { s, hip: joint(J.body, s * HIP[0], HIP[1], HIP[2]) }; L.kn = joint(L.hip, 0, -L3, 0); L.ft = joint(L.kn, 0, -L4, 0);
      const K = kit(); K.add('cast', put(new THREE.SphereGeometry(0.52, 18, 12))); K.add('trim', put(taper(0.95, 1.1, 0.8, 0.85, L3 - 0.5, 0.18), s * 0.05, -L3 / 2, 0)); K.add('paint', put(taper(0.26, 1.0, 0.24, 0.75, L3 - 0.55, 0.08), s * 0.52, -L3 / 2 + 0.05, 0)); K.add('steel', rod([0, -0.4, -0.55], [0, -L3 + 0.2, -0.5], 0.08, 8)); K.flush(L.hip, M);
      const k = kit(); k.add('cast', put(cyl(0.44, 0.44, 0.95, 18), 0, 0, 0, 0, 0, PI / 2)); k.add('steel', put(cyl(0.18, 0.18, 1.05, 12), 0, 0, 0, 0, 0, PI / 2)); k.add('paint', put(taper(0.8, 0.8, 1.0, 1.05, L4 - 0.6, 0.18), 0, -L4 / 2 - 0.1, 0.02)); k.add('trim', put(taper(1.05, 1.1, 1.0, 1.0, 0.24, 0.18), 0, -L4 + 0.36, 0.02)); k.add('paint', put(box(0.7, 0.5, 0.3, 0.08), 0, 0.02, 0.45, -0.2)); k.add('rub', hose([[s * 0.3, 0.1, -0.35], [s * 0.45, -0.8, -0.55], [s * 0.2, -1.5, -0.4]], 0.06)); k.flush(L.kn, M);
      const f = kit(); f.add('cast', put(cyl(0.3, 0.36, 0.4, 14), 0, 0, 0)); f.add('trim', put(taper(0.9, 1.1, 1.15, 1.5, 0.36, 0.2), 0, -0.3, 0.12)); f.add('rub', put(box(1.0, 0.1, 1.3, 0.03), 0, -0.5, 0.12)); for (const x of [-0.38, 0, 0.38]) f.add('cast', put(taper(0.26, 0.34, 0.12, 0.12, 0.62, 0.04), x, -0.36, 0.98, -1.15)); f.add('cast', put(taper(0.26, 0.3, 0.12, 0.12, 0.5, 0.04), 0, -0.36, -0.72, 1.15)); f.flush(L.ft, M);
      return L;
    };
    J.ll = leg(1); J.lr = leg(-1);
    // ---- the shop's sign (placed in the world by itself: on the back, in the fist, in the air), and the wire it hangs on
    J.sign = joint(root, 0, 0, 0);
    {
      const K = kit(); K.add('trim', put(box(1.3, 4.1, 0.26, 0.05), 0, 0, 0)); for (const y of [-1.35, 1.35]) K.add('steel', put(box(0.16, 0.12, 0.9, 0.02), 0, y, -0.45)); K.add('steel', put(box(0.12, 3.2, 0.12, 0.02), 0, 0, -0.86)); for (const s of [-1, 1]) K.add('steel', put(box(0.08, 4.2, 0.34, 0.02), s * 0.66, 0, 0)); K.add('rub', hose([[0.3, -2.0, 0], [0.45, -2.5, 0.1], [0.2, -2.9, -0.1]], 0.04)); K.flush(J.sign, M);
      one(J.sign, new THREE.PlaneGeometry(1.2, 4.0), M.sign, 0, 0, 0.142); one(J.sign, new THREE.PlaneGeometry(1.2, 4.0), M.sign, 0, 0, -0.142, 0, PI, 0);
    }
    // ---- the lid of a drain, torn out of the road and thrown at one in the air (fboss_air.js); inside its chest until then
    J.lids = [joint(root, 0, 0, 0), joint(root, 0, 0, 0)];   // (one may be on its way yet as the next is torn out)
    for (const lid of J.lids) { const K = kit(); K.add('cast', put(cyl(0.78, 0.82, 0.16, 28), 0, 0, 0)); for (const f of [-1, 1]) { K.add('steel', put(tor(0.68, 0.045, 6, 28), 0, f * 0.08, 0, PI / 2)); K.add('steel', put(tor(0.34, 0.035, 6, 20), 0, f * 0.08, 0, PI / 2)); for (let i = 0; i < 8; i++) { const a = i * PI / 4; K.add('steel', rod([Math.cos(a) * 0.36, f * 0.085, Math.sin(a) * 0.36], [Math.cos(a) * 0.66, f * 0.085, Math.sin(a) * 0.66], 0.03, 5)); } } K.flush(lid, M); }
    J.wire = joint(root, 0, 0, 0); { const m = one(J.wire, put(cyl(0.035, 0.035, 1, 5), 0, 0.5, 0), M.rub, 0, 0, 0); m.castShadow = false; } J.wire.visible = false;
    // ---- the string of lanterns from the right shoulder round to the waist: each swings
    J.lan = [];
    {
      const at = [[-1.72, 3.75, 0.95], [-1.62, 3.1, 1.32], [-1.42, 2.35, 1.3], [-1.2, 1.6, 1.05]], K = kit();
      K.add('rub', hose([[-1.5, 4.0, -0.5], ...at, [-1.0, 1.0, 0.7]], 0.03, 24)); K.flush(J.chest, M);
      for (const p of at) { const j = joint(J.chest, ...p), k = kit(); k.add('rub', rod([0, 0, 0], [0, -0.16, 0], 0.02, 5)); const pr = [[0.08, -0.15], [0.2, -0.2], [0.27, -0.32], [0.28, -0.45], [0.24, -0.58], [0.1, -0.66]]; k.add('paper', new THREE.LatheGeometry(pr.map((q) => new THREE.Vector2(q[0], q[1])).reverse(), 14)); k.add('trim', put(cyl(0.11, 0.11, 0.06, 10), 0, -0.15, 0)); k.add('trim', put(cyl(0.11, 0.11, 0.06, 10), 0, -0.67, 0)); for (const y of [-0.27, -0.38, -0.5]) k.add('trim', put(tor(0.275 - Math.abs(y + 0.4) * 0.25, 0.012, 4, 14), 0, y, 0, PI / 2)); k.flush(j, M); J.lan.push(j); }
    }
    // how bright this or that burns (hidden joints: their places go to the guests with the rest)
    J.sig = joint(root); J.sig2 = joint(root); J.sig3 = joint(root);
    applyVariant(J, 0); return J;
  }
  function applyVariant(J, k) {
    const v = VARS[k] || VARS[0], M = J.M;
    M.paint.color.set(v.paint); M.trim.color.set(v.trim); M.band.color.set(k === 1 ? '#e8e4da' : v.band).lerp(new THREE.Color('#ffffff'), k ? 0 : 0.25); M.eye.emissive.setHex(v.eye); M.beam.color.setHex(v.eye); M.cell.emissive.setHex(v.cell); M.inner.emissive.setHex(v.cell); M.cellGlow.color.setHex(v.cell);
    M.sirA.emissive.setHex(v.sirA); M.sirB.emissive.setHex(v.sirB); M.haloA.color.setHex(v.sirA); M.haloB.color.setHex(v.sirB); M.sign.emissive.setHex(k ? v.sign2 : 0xffffff); if (k) M.sign.emissive.lerp(new THREE.Color(0xffffff), 0.35); M.kei.color.setHex(k ? 0xd8d8d0 : 0xffffff); M.num.color.copy(M.kei.color);
    if (k) { M.kei.emissive.setHex(0xc8c4b8); M.num.emissive.setHex(0xc8c4b8); M.kei.emissiveIntensity = M.num.emissiveIntensity = 0.35; }
    J.v = v; J.k = k;
  }

  // ================================================================ the pose
  // A: the numbers of the pose; L: the four limbs { p: where on the world, n: which way that surface faces, f: which way its toes point }, in
  // the order left hand, right hand, left foot, right foot; root's own matrix must be up to date
  const POSE = { hy: 3.1, hz: -1.1, hp: 0, pitch: 0.8, twist: 0, roll: 0, headY: 0, headP: -0.55, grip: 1, gun: 0, wl: 0, wr: 0, aim: 0, lx: 2.6, ly: 3, lz: 3, rx: -2.6, ry: 3, rz: 3, flare: 0 };
  const Pv = Array.from({ length: 12 }, () => V()), Qv = Array.from({ length: 8 }, () => new THREE.Quaternion()), Mb = new THREE.Matrix4();
  // the way a bone of the body lies: its -y from a to b, its x the hinge h
  function boneQ(out, a, b, h) { const y = Pv[8].copy(a).sub(b).normalize(), x = Pv[9].copy(h).addScaledVector(y, -h.dot(y)).normalize(), z = Pv[10].crossVectors(x, y); return out.setFromRotationMatrix(Mb.makeBasis(x, y, z)); }
  // a limb of two bones from s to t, bent toward pole: the ways of both in the world. sg: -1 where the pole is in front (a knee)
  function reach(s, t, la, lb, pole, sg, qa, qb) {
    const u = Pv[4].copy(t).sub(s); let d = u.length() || 1e-3; u.multiplyScalar(1 / d); d = clamp(d, Math.abs(la - lb) + 0.05, la + lb - 0.02);
    const v = Pv[5].copy(pole).addScaledVector(u, -pole.dot(u)); if (v.lengthSq() < 1e-5) v.set(0, 0, sg).addScaledVector(u, -u.z * sg); v.normalize();
    const c = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1), e = Pv[6].copy(s).addScaledVector(u, c * la).addScaledVector(v, Math.sqrt(1 - c * c) * la), w = Pv[7].copy(s).addScaledVector(u, d), h = Pv[11].crossVectors(u, v).multiplyScalar(sg < 0 ? -1 : 1);
    boneQ(qa, s, e, h); boneQ(qb, e, w, h);
  }
  function standQ(out, n, f) { const y = Pv[8].copy(n), z = Pv[9].copy(f).addScaledVector(y, -f.dot(y)).normalize(), x = Pv[10].crossVectors(y, z); return out.setFromRotationMatrix(Mb.makeBasis(x, y, z)); }
  const S0 = V(), G0 = V(), P0 = V(), AIMV = V(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), QC = new THREE.Quaternion(), QD = new THREE.Quaternion(), QE = new THREE.Quaternion(), QP = new THREE.Quaternion(), QR = new THREE.Quaternion(), YAX = V(0, 1, 0);
  function poseBody(J, A, L, alt, aim) {
    const root = J.root;
    J.body.position.set(0, A.hy + alt, A.hz); J.body.rotation.set(A.hp, 0, A.roll); J.chest.rotation.set(A.pitch - A.hp, A.twist, 0);
    J.head.rotation.set(A.headP, A.headY, 0, 'YXZ');
    J.gun.position.y = -1.1 - A.gun * MUZ;
    for (let i = 0; i < 4; i++) J.fing[i].rotation.x = -0.35 + A.grip * 1.5; J.thumb.rotation.x = 0.3 - A.grip * 1.0;
    root.updateMatrixWorld(true); root.getWorldQuaternion(QR);
    for (let i = 0; i < 4; i++) {
      const hand = i < 2, left = i % 2 === 0, l = L[i], B = hand ? (left ? J.al : J.ar) : left ? J.ll : J.lr, a = hand ? B.sh : B.hip, b = hand ? B.el : B.kn, c = hand ? B.hd : B.ft, s = left ? 1 : -1;
      a.getWorldPosition(S0); a.parent.getWorldQuaternion(QP);
      G0.copy(l.p).addScaledVector(l.n, hand ? WRIST : ANK);
      // (the elbows out and back; the knees out and ahead)
      P0.set(s * (hand ? 0.8 : 0.55), hand ? 0.1 : 0.15, hand ? -0.75 : 1).applyQuaternion(QR); reach(S0, G0, hand ? L1 : L3, hand ? L2 : L4, P0, hand ? 1 : -1, QA, QB);
      standQ(QC, l.n, l.f);
      const w = hand ? (left ? A.wl : A.wr) : 0;
      if (w > 0.001) {
        // free: the fist to a place about it (root's own space), or the gun along a line in the world
        if (!left && A.aim > 0.001 && aim) {
          AIMV.copy(aim).normalize(); P0.set(-0.75, -0.62, -0.1).applyQuaternion(QR).addScaledVector(AIMV, 0.35).normalize(); const E = Pv[0].copy(S0).addScaledVector(P0, L1), W = Pv[1].copy(E).addScaledVector(AIMV, L2), h = Pv[2].crossVectors(P0, AIMV); if (h.lengthSq() < 1e-4) h.set(1, 0, 0).applyQuaternion(QR); h.normalize().negate();
          // (the hinge so that the gun lies on top of the forearm)
          { const up = Pv[3].crossVectors(h, Pv[8].copy(AIMV).negate()); if (up.y < 0) h.negate(); } boneQ(QD, S0, E, h); boneQ(QE, E, W, h);
        } else {
          G0.set(left ? A.lx : A.rx, left ? A.ly : A.ry, left ? A.lz : A.rz); G0.y += alt; root.localToWorld(G0); P0.set(s * 0.8, -0.25, -0.6).applyQuaternion(QR); reach(S0, G0, L1, L2, P0, 1, QD, QE);
        }
        QA.slerp(QD, w); QB.slerp(QE, w); QC.slerp(QE, w);
      }
      a.quaternion.copy(QP).invert().multiply(QA); b.quaternion.copy(QA).invert().multiply(QB); c.quaternion.copy(QB).invert().multiply(QC);
    }
    root.updateMatrixWorld(true);
  }
  // where a limb rests about the body: on the floor under it, or on a wall ahead of it (W: { n, d }, d: how far the wall is before its middle)
  const HOME = [[2.35, 0, 2.2], [-2.35, 0, 2.2], [1.65, 0, -1.2], [-1.65, 0, -1.2]], WHOME = [[2.1, 4.9], [-2.1, 4.9], [1.7, -1.1], [-1.7, -1.1]];
  function homeOf(out, i, pos, yaw, alt, W, hy) {
    const s = Math.sin(yaw), c = Math.cos(yaw), h = W ? [WHOME[i][0], alt + hy + WHOME[i][1], W.d] : HOME[i];
    return out.set(pos.x + h[0] * c + h[2] * s, h[1], pos.z - h[0] * s + h[2] * c);
  }
  // the pose of one hanging on a wall
  const HANG = { hy: 0, hz: 0.1, hp: 0.05, pitch: 0.12, headP: -0.3, headY: 0, grip: 0.15, gun: 0.5 };
  const STAND = 2.0; // (how far off a wall its middle hangs)

  // ---- the walls a hall has for it: places on a face at least 9 m high, sheer and 5 m wide, with room before them and a floor below. Asked of
  // the hall's own boxes, once; the same on every page. [{ x, z (on the face), nx, nz (out of it), top }]
  function wallSpots(w) {
    if (w._fbWalls) return w._fbWalls;
    const out = []; w._fbWalls = out;
    if (typeof w.query !== 'function' || !w.raycast) return out;
    try {
      const D = w.arenaD || w.D, a = V(), d = V(), seen = new Set();
      // the neon streets' own hall says which of its towers face the square (field_neon.js); any other is looked over face by face
      const face = (x, z, nx, nz, y1) => {
        const X1 = nx !== 0, sx = x + nx * 2.6, sz = z + nz * 2.6; if (sx < 2 || sz < 2 || sx > w.W - 2 || sz > D - 2) return;
        const key = Math.round(x) + ',' + Math.round(z) + ',' + nx + nz; if (seen.has(key)) return; seen.add(key);
        // room before it, a floor there, and the face whole behind it
        const x0 = X1 ? Math.min(x + nx * 0.12, x + nx * 4.6) : x - 2.5, x1 = X1 ? Math.max(x + nx * 0.12, x + nx * 4.6) : x + 2.5, z0 = X1 ? z - 2.5 : Math.min(z + nz * 0.12, z + nz * 4.6), z1 = X1 ? z + 2.5 : Math.max(z + nz * 0.12, z + nz * 4.6);
        if (!w.boxFree(x0, 1.0, z0, x1, Math.min(y1, 13), z1)) return;
        if (w.floorBelow && !(w.floorBelow(sx, 1.2, sz) > -0.3)) return;
        let ok = true, top = 9; d.set(-nx, 0, -nz);
        for (let y = 1.5; y < 18 && ok; y += 1.5) for (const o of [-2.1, 0, 2.1]) { a.set(sx + (X1 ? 0 : o), y, sz + (X1 ? o : 0)); const h = w.raycast(a, d, 3.2); if (!h || Math.abs(h.t - 2.6) > 0.35) { if (y < 9) ok = false; else y = 99; break; } top = Math.max(top, Math.min(y, 17)); }
        if (ok) out.push({ x, z, nx, nz, top });
      };
      for (const q of w.neonWalls || []) { const X1 = q.ax === 'x', m = (q.a + q.b) / 2, L = q.b - q.a; for (const o of L > 9 ? [-L / 2 + 3, 0, L / 2 - 3] : [0]) face(X1 ? q.at : m + o, X1 ? m + o : q.at, X1 ? q.n : 0, X1 ? 0 : q.n, q.h); }
      if (out.length >= 3) return out;
      for (const c of w.query(-2, 1, -2, w.W + 2, 9.5, D + 2)) {
        if (c.y0 > 1.5 || c.y1 < 9 || c.navIgnore || c.shotOnly || c.dest || c.mover) continue;
        for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X1 = nx !== 0, lo = X1 ? c.z0 : c.x0, hi = X1 ? c.z1 : c.x1, f = X1 ? (nx > 0 ? c.x1 : c.x0) : nz > 0 ? c.z1 : c.z0;
          for (let q = Math.max(4, Math.ceil((lo + 0.5) / 4) * 4); q <= Math.min(hi - 0.5, (X1 ? D : w.W) - 4.5); q += 4) {
            face(X1 ? f : q, X1 ? q : f, nx, nz, c.y1);
          }
        }
      }
    } catch (e) { console.error(e); }
    return out;
  }
  const hangAlt = (s) => clamp(s.top - 6.4, 2.6, 7.5);
  // is most of one hanging there seen from where you stand (no pillar or gate's beam over it)?
  const EYE = new THREE.Vector3(), HUNG = new THREE.Vector3();
  const seenHung = (w, s, P) => { let n = 0; EYE.set(P.x, P.y + 1.6, P.z); for (const [o, h] of [[0, 1.2], [-1.5, 2.6], [1.5, 2.6], [0, 4]]) if (w.los(EYE, HUNG.set(s.x + s.nx * STAND + (s.nz ? o : 0), hangAlt(s) + h, s.z + s.nz * STAND + (s.nx ? o : 0)))) n++; return n >= 3; };
  const standAt = (out, s) => out.set(s.x + s.nx * STAND, 0, s.z + s.nz * STAND);
  // where the i-th of n waits for whoever comes: a wall at the far side, the nearest to the middle first, well apart; null where there is none
  function lairOf(w, i, n) {
    const c = w.arenaCenter, L = wallSpots(w).filter((s) => s.z < c.z + 4 && Math.hypot(s.x - c.x, s.z - c.z) < 46 && (c.x - s.x) * s.nx + (c.z - s.z) * s.nz > 4)
      .sort((a, b) => (Math.abs(a.x - c.x) + Math.abs(a.z - c.z + 14) * 0.6 - (a.nz > 0 ? 8 : 0)) - (Math.abs(b.x - c.x) + Math.abs(b.z - c.z + 14) * 0.6 - (b.nz > 0 ? 8 : 0)) || a.x - b.x || a.z - b.z), got = [];
    for (const s of L) if (got.every((g) => Math.hypot(g.x - s.x, g.z - s.z) > 9)) { got.push(s); if (got.length >= n) break; }
    return got[i] || null;
  }
  // one hanging there, still and dark (pr: a body of its own; o: how far it is awake)
  function poseHung(J, s) {
    const yaw = Math.atan2(-s.nx, -s.nz), alt = hangAlt(s), pos = standAt(V(), s), W = { d: STAND }, n = V(s.nx, 0, s.nz), f = V(0, 1, 0);
    J.root.position.copy(pos); J.root.rotation.y = yaw; J.root.updateMatrixWorld(true);
    poseBody(J, Object.assign({}, POSE, HANG), [0, 1, 2, 3].map((i) => ({ p: homeOf(V(), i, pos, yaw, alt, W, 0), n, f })), alt, null);
  }
  function poseCrouch(J, x, z, yaw) {
    const pos = V(x, 0, z), n = V(0, 1, 0), f = V(Math.sin(yaw), 0, Math.cos(yaw)); J.root.position.copy(pos); J.root.rotation.y = yaw; J.root.updateMatrixWorld(true);
    poseBody(J, Object.assign({}, POSE, { hy: 1.9, pitch: 1.15, headP: -0.3 }), [0, 1, 2, 3].map((i) => ({ p: homeOf(V(), i, pos, yaw, 0, null, 0), n, f })), 0, null);
  }
  const SIGN_AT = V(1.55, 3.7, -1.75), SIGN_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.25, PI, -0.2));
  function dockSign(J) { const c = J.chest; c.updateWorldMatrix(true, false); J.sign.position.copy(J.root.worldToLocal(c.localToWorld(Pv[0].copy(SIGN_AT)))); c.getWorldQuaternion(QA); J.root.getWorldQuaternion(QR); J.sign.quaternion.copy(QR.invert().multiply(QA).multiply(SIGN_Q)); }

  function setup() {
    const BS = G.bosses, U = G.U; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    const Pl = () => G.player, C = () => G.combat, FX = () => G.fx, VX = () => G.vfx;
    const sfx = (fn, ...a) => { try { if (G.sfx[fn]) G.sfx[fn](...a); } catch (e) { /* no sound */ } };
    const shapesOff = (g) => g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    const T0 = V(), T1 = V(), T2 = V(), T3 = V(), T4 = V(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), UP = V(0, 1, 0);
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
    const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const COL_SIGN = new THREE.Color(0xff7aa0), DUST = 0x6a665e, HOT = 0xffd8a8;
    const KEYS = Object.keys(POSE);

    class NightWatch extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = [NUM.p2, NUM.p3];
        this.bloodColor = 0x15161a;
        this.S = { radius: NUM.radius, speed: NUM.speed, stride: 3, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root)); J.height = 8.5; J.anim = (b, dt) => b.animate(dt);
        this.variant = 0;
        const w = world; this.pos.set(w.arenaCenter.x, 0, w.arenaCenter.z - 8); this.yaw = 0;
        if (w.fbNeonProps) { for (const pr of w.fbNeonProps) { if (pr.parent) pr.parent.remove(pr); if (!pr.userData.kept) shapesOff(pr); } w.fbNeonProps = null; }
        const H = [
          { n: J.chest, r: 1.6, part: 'body', o: V(0, 2.6, 0.1) },
          { n: J.chest, r: 1.05, part: 'cell', o: V(0, 2.4, -1.55) },
          { n: J.head, r: 0.85, part: 'head', o: V(0, 0.4, 0.3) },
          { n: J.body, r: 1.05, part: 'body', o: V(0, 0, 0) },
          { n: J.gun, r: 0.75, part: 'gun', o: V(0, -0.4, 0) }, { n: J.gun, r: 0.6, part: 'gun', o: V(0, -1.9, 0) },
        ];
        for (const A of [J.al, J.ar]) H.push({ n: A.sh, r: 0.95, part: 'limb', o: V(A.s * 0.2, 0.1, 0) }, { n: A.sh, r: 0.6, part: 'limb', o: V(0, -1.7, 0) }, { n: A.el, r: 0.78, part: 'limb', o: V(0, -1.6, 0) });
        for (const L of [J.ll, J.lr]) H.push({ n: L.hip, r: 0.65, part: 'limb', o: V(0, -1.0, 0) }, { n: L.kn, r: 0.62, part: 'limb', o: V(0, -1.0, 0) });
        this.main = this.part({ name: def.name, hitW: H, blood: this.bloodColor, radius: NUM.radius, height: 8 });
        this.main.dmgMul = (info) => this.dmgMulOf(info);
        // state
        this.state = 'intro'; this.introT = 0; this.cd = 2.0; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1;
        this.minions = []; this.lastK = null; this.lastAt = {}; this.mv = 0; this.mvD = V();
        this.wall = null; this.alt = 0; this.altV = 0; this.air = false; this.gait = 1;
        this.T = Object.assign({}, POSE); this.A = Object.assign({}, POSE); this.kP = 7;
        this.aimT = V(0, 0, 1); this.aimD = V(0, 0, 1);
        this.look = { eye: 0, cell: 0, heat: 0, siren: 0, sign: 0, beam: 0, wake: 0, red: 0 };
        this.spinV = 0; this.spinA = 0;
        this.L = [0, 1, 2, 3].map(() => ({ p: V(), n: V(0, 1, 0), f: V(0, 0, 1), from: V(), to: V(), n0: V(0, 1, 0), t: 1, sw: false }));
        this.lids = J.lids.map((S) => ({ S, mode: 'in', p: V(), q: new THREE.Quaternion(), hk: 0, a: 0, n: V(0, 1, 0) })); this.lid = this.lids[0];
        this.sg = { mode: 'dock', p: V(), v: V(), q: new THREE.Quaternion(), a: 0, t: 0 };
        this.lanA = J.lan.map(() => ({ x: 0, z: 0, vx: 0, vz: 0 })); this._ly = 0;
        // (its light bar and the sign on its back light the street about it: one of the pool of lights, bosses.js)
        this.light = { pos: V(), color: new THREE.Color(0xff6a90), intensity: 0, range: 17, flame: 0, emit: false, ph: 0, prio: 5, steady: true };
        if (world.lightSources) world.lightSources.push(this.light);
        this.setLimbs(); this.settle();
        if (typeof world.query !== 'function') this.showPose(); // (a model only - the codex, an echo)
        this.animate(0); this.updateHits();
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant % VARS.length); }
      showPose() { this.state = 'fight'; Object.assign(this.look, { eye: 1, cell: 0.7, siren: 0.6, sign: 1, wake: 1 }); this.idlePose(); this.settle(); this.setLimbs(); this.animate(0); this.updateHits(); }
      settle() { Object.assign(this.A, this.T); this.aimD.copy(this.aimT); }
      phaseText() {
        if (this.state === 'stun') return '💫 落下して怯んでいる — 総攻撃！';
        if (this.state === 'hot') return '🔥 機関砲が過熱（被ダメージ+100%）';
        const k = this.act && this.act.k;
        if (k === 'climb') return this.wall ? '🎯 壁の上 — 背中の電源を撃って落とせ' : '⚠ 壁へ向かっている';
        const HINT = { swipe: '⚠ 薙ぎ払い — 跳べ', slam: '⚠ 叩きつけ — 円から出て衝撃は跳べ', rocket: '⚠ 連射弾 — 横へ動け', mortar: '⚠ 榴弾 — 印から出ろ', charge: '⚠ 突進 — 線から横へ', volley: '⚠ 掃射 — 物陰か背後へ', leap: '⚠ 跳躍 — 円から出ろ', sign: '⚠ 看板投げ — 線から横へ', drones: '🚨 応援要請' };
        if (HINT[k]) return HINT[k];
        return this.phase >= 3 ? '装甲が剥がれている（被ダメージ+15%）　|　背中の電源が弱点' : '背中の電源が弱点';
      }
      dmgMulOf(info) {
        const p = info && info.part, N = NUM.mul;
        let m = p === 'cell' ? (this.onWall() ? N.cellWall : N.cell) : p === 'gun' ? (this.state === 'hot' ? N.hot : 1) : p === 'limb' ? N.limb : 1;
        if (this.phase >= 3) m *= N.bare;
        if (this.state === 'stun') m *= N.stun;
        return m;
      }
      // (on a guest's page there is no wall in its state: how far its cells burn says it, readLooks)
      onWall() { return !!this.wall || (this._kPose ? this.J.sig.position.y > 1.4 : false); }
      dispose() { super.dispose(); shapesOff(this.root); }

      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt; this._dt = dt;
        if (!this._placed) { this._placed = 1; this.toLair(); } // (a group's guardian is moved aside after it is made: multiboss.js)
        const P = Pl(), frac = this.hp / this.maxHp;
        if (this.state !== 'intro' && this.state !== 'shift') {
          if (this.phase === 1 && frac <= NUM.p2) this.beginShift(2); else if (this.phase === 2 && frac <= NUM.p3) this.beginShift(3);
        }
        this.minions = this.minions.filter((e) => e.alive);
        if (this.graceT > 0) this.graceT -= dt;
        this.mv = 0; this.kP = 7; this.gait = 1;
        // (an attack set from outside - tests/bosstest.js - is run at once, whatever it was doing)
        if (this.act && this.state !== 'fight') { this.state = 'fight'; Object.assign(this.look, { wake: 1, eye: 1, sign: 1 }); }
        if (this.wall && this.act && this.act.k !== 'climb') this.letGo();
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'stun') this.updStun(dt);
        else if (this.state === 'hot') this.updHot(dt);
        else if (this.act) this.runAct(dt);
        else {
          const dh = this.playerDistH();
          if (this.wall) this.letGo();   // (nothing keeps it up there between two of its blows: or it would hang there, out of reach, for good)
          this.face(P.pos, dt, NUM.turn * this.speedK);
          if (this.alt <= 0) {
            if (dh > NUM.range) this.stepMove((P.pos.x - this.pos.x) / dh, (P.pos.z - this.pos.z) / dh, NUM.speed * this.speedK, dt);
            else if (dh < 4) this.stepMove(-(P.pos.x - this.pos.x) / (dh || 1), -(P.pos.z - this.pos.z) / (dh || 1), NUM.speed * 0.6, dt);
          }
          this.idlePose();
          this.cd -= dt * this.speedK * this.tempo;
          if (this.cd <= 0 && !(this.graceT > 0) && this.alt <= 0) this.choose(dh);
        }
        // off a wall and not in a leap of its own: down it comes
        if (!this.wall && !this.air && this.alt > 0) this.drop(dt);
        this.jolt(dt);
        this.animate(dt); this.updateHits(); this.bar();
      }
      // a burst of damage over a short time knocks its frame back; on a wall enough of it brings it down
      jolt(dt) {
        const lost = (this._hp0 ?? this.hp) - this.hp; this._hp0 = this.hp;
        this._jolt = Math.max(0, (this._jolt || 0) - dt * 3) + Math.max(0, lost / this.maxHp - 0.002) * 12;
        if (this._jolt > 0.02 && !this._jk) { this._jk = 1; this.A.pitch -= Math.min(0.08, this._jolt * 0.5); this.A.twist += (Math.random() - 0.5) * Math.min(0.12, this._jolt); }
        if (this._jolt <= 0.01) this._jk = 0;
        if (this.wall && this.act && this.act.k === 'climb' && lost > 0) { this.wallLost = (this.wallLost || 0) + lost; if (this.wallLost > this.maxHp * NUM.fall && !this.gated()) this.knockOff(); }
      }
      stepMove(dx, dz, sp, dt) {
        const ox = this.pos.x, oz = this.pos.z, hit = this.groundMove(dx, dz, sp, dt, NUM.radius);
        // (extra's last hall: it does not walk out over a hole)
        if (this.world.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.2)) { this.pos.x = ox; this.pos.z = oz; return true; }
        this.mvD.set(this.pos.x - ox, 0, this.pos.z - oz); this.mv = this.mvD.length() / Math.max(dt, 1e-4) / NUM.speed; if (this.mv > 0.01) this.mvD.normalize();
        return hit;
      }
      idlePose() {
        const T = this.T, br = Math.sin(this.t * 1.3), lk = this.look, dt = this._dt || 0.016;
        Object.assign(T, { hy: 3.1 + br * 0.05, hz: -1.1, hp: 0.12, pitch: 0.8 + br * 0.02 + this.mv * 0.05, twist: Math.sin(this.t * 0.5) * 0.04, roll: 0, grip: 1.05, gun: 0, wl: 0, wr: 0, aim: 0 });
        this.gazeAt(Pl().pos); this.spinV = 0;
        lk.eye = 1; lk.cell = 0.7 + br * 0.08; lk.heat = Math.max(0, lk.heat - dt * 0.3); lk.siren = this.phase >= 2 ? 0.75 : 0.45; lk.red = this.phase >= 2 ? 1 : 0; lk.beam = 0; lk.sign = 1; lk.wake = 1;
      }
      // the head turned on p, whatever the chest does
      gazeAt(p, k) {
        const T = this.T, A = this.A, dx = p.x - this.pos.x, dz = p.z - this.pos.z, y = U.wrapAngle(Math.atan2(dx, dz) - this.yaw - A.twist);
        T.headY = clamp(y, -1.3, 1.3); const down = Math.atan2(this.alt + A.hy + 3 - (p.y + 1.2), Math.max(3, Math.hypot(dx, dz)));
        T.headP = clamp(-A.pitch * Math.cos(T.headY) + down * 0.45 - 0.08, -1.25, 0.8) * (k ?? 1);
      }
      // ---------------------------------------------------------------- the walls
      toLair() {
        const w = this.world, n = BS.list ? Math.max(1, BS.list.filter(Boolean).length) : 1, i = this.mbI | 0;
        this._home = this.pos.clone(); const s = w.final || w.abyssIds || typeof w.query !== 'function' ? null : lairOf(w, i, n);
        if (s) { this.hang(s); this.alt = hangAlt(s); this._lair = s; Object.assign(this.T, HANG); const h = this._home, l = Math.hypot(h.x - this.pos.x, h.z - this.pos.z); if (l > 24) h.set(lerp(this.pos.x, h.x, 24 / l), 0, lerp(this.pos.z, h.z, 24 / l)); this.clearOf(h); } else Object.assign(this.T, { hy: 1.9, pitch: 1.15, headP: -0.3 });
        this.settle(); this.setLimbs(); this._ly = this.alt;
      }
      hang(s) { this.wall = { s, d: STAND, n: V(s.nx, 0, s.nz) }; standAt(this.pos, s); this.yaw = Math.atan2(-s.nx, -s.nz); this.wallLost = 0; }
      letGo() { if (!this.wall) return; this.pushOff = this.wall.n.clone(); this.wall = null; this.altV = 0; }
      // the wall to climb: near enough to spring to, the one it goes for before it and not under it
      pickWall() {
        const P = Pl().pos; let best = null, bs = 1e9;
        if (this.world.final || this.world.abyssIds) return null;
        for (const s of wallSpots(this.world)) {
          const x = s.x + s.nx * STAND, z = s.z + s.nz * STAND, d = Math.hypot(x - this.pos.x, z - this.pos.z), q = Math.hypot(x - P.x, z - P.z), fr = ((P.x - s.x) * s.nx + (P.z - s.z) * s.nz) / (q || 1);
          if (d < 3 || d > 46 || q < 8 || q > 44 || fr < 0.35) continue;
          if (s.nx && (this.world.exits || []).some((e) => Math.hypot(e.x - s.x, e.z - s.z) < 14)) continue; // (the walls of a gate's recess: hid from most of the square)
          if (!seenHung(this.world, s, P)) continue;
          const v = d * 0.7 + Math.abs(q - 15) + (1 - fr) * 6 + (this._lastW === s ? 14 : 0); if (v >= bs) continue;
          if (BS.all && BS.all().some((b) => b !== this && b.wall && Math.hypot(b.pos.x - x, b.pos.z - z) < 8)) continue;
          // (nothing tall between it and the wall)
          const dx = (x - this.pos.x) / d, dz = (z - this.pos.z) / d; let ok = true; for (const o of [-1.5, 1.5]) { T0.set(this.pos.x - dz * o, 4.5, this.pos.z + dx * o); T1.set(dx, 0, dz); const h = this.world.raycast(T0, T1, d); if (h && h.t < d - 0.5) ok = false; }
          if (ok) { best = s; bs = v; }
        }
        return best;
      }
      knockOff() {
        this.endAct(true); this.letGo(); this.state = 'stun'; this.stunT = NUM.stun + 0.5; this._landed = false;
        const c = this.partW(this.J.chest, 0, 2.4, -1.9); FX().explosion(c, 2.2, this.J.v.cell, { decal: false }); FX().sparks(c, null, 24, 0xcfe8ff, 9); sfx('shieldBreak', c); sfx('zap', c);
        G.ui.toast(`💫 ${this.def.name}が壁から落ちた！ 好機だ`, 'good');
      }
      drop(dt) {
        this.altV -= 30 * dt; this.alt += this.altV * dt;
        if (this.pushOff) { const k = Math.min(1, dt * 4); this.pos.addScaledVector(this.pushOff, 2.2 * k); this.pos.x = clamp(this.pos.x, 3, this.world.W - 3); this.pos.z = clamp(this.pos.z, 3, (this.world.arenaD || this.world.D) - 3); }
        this.dangle();
        if (this.alt <= 0) {
          this.alt = 0; this.altV = 0; this.pushOff = null; if (this.world.tiles) this.solid(this.pos, 1.5); this.setLimbs(); this._landed = true;
          const c = this.pos.clone().setY(0); FX().dust(c, UP, DUST, 22); FX().debris(c.clone().setY(0.4), this.J.M.cast, 8, 0.25, 7); sfx('impact', c.clone(), 'metal'); sfx('rumble', 0.8, 1.0); Pl().addShake(Math.max(0.15, 0.7 - this.playerDistH() * 0.03));
        }
      }
      // ---------------------------------------------------------------- the states
      updIntro(dt) {
        const k = (this.introT += dt), T = this.T, lk = this.look, P = Pl(), w = this.world;
        lk.wake = ease(k / 1.2); lk.sign = k < 0.3 ? 0 : k < 1.1 ? (Math.random() < 0.55 ? 1 : 0.1) : 1; lk.eye = k < 0.7 ? 0 : k < 1.0 ? (Math.random() < 0.5 ? 1 : 0) : 1; lk.siren = k > 1.2 ? 1 : 0; lk.beam = k > 1.0 && k < 3 ? 0.8 : 0; lk.cell = 0.7 * lk.wake; lk.red = 1;
        if (!this._s1 && k > 0.25) { this._s1 = 1; sfx('mech', 'boltBack', 0, 1.6); sfx('plantFoeNet', this.partW(this.J.chest, 0, 2, 0), 'mWind'); sfx('elecSnap', this.partW(this.J.chest, 0, 3, -1), 'arc'); }
        const J0 = 1.6, AIR = 1.05;
        if (k < J0) { if (this.wall) { Object.assign(T, HANG); T.headY = -1.2 * ease((k - 0.7) / 0.6); T.headP = -0.1; T.twist = -0.25 * ease((k - 0.9) / 0.5); if (k > 1.3) { T.hz = -0.3; T.hy = -0.5; } } else Object.assign(T, { hy: 1.8, pitch: 1.15, headP: -0.5 }); return; }
        if (!this._s2) {
          this._s2 = 1; this.from = this.pos.clone(); this.y0 = this.yaw; this.a0 = this.alt; this.air = true; const to = this._home; if (w.tiles) this.solid(to, 2.5); this.to = to.clone(); this.y1 = Math.atan2(P.pos.x - to.x, P.pos.z - to.z);
          if (this.wall) { FX().debris(this.partW(this.J.al.hd, 0, 0, 0), this.J.M.cast, 8, 0.3, 6); FX().dust(this.partW(this.J.al.hd, 0, 0, 0), this.wall.n, DUST, 10); } this.wall = null; sfx('whoosh', 1.0, 1.0); sfx('mech', 'boltBack', 0, 1.2);
        }
        if (k < J0 + AIR) {
          const f = (k - J0) / AIR; this.pos.lerpVectors(this.from, this.to, ease(f)); this.alt = lerp(this.a0, 0, f * f) + Math.sin(f * PI) * 2.6; this.yaw = this.y0 + U.wrapAngle(this.y1 - this.y0) * ease(f); this.kP = 9; Object.assign(T, { hy: 3.0, hz: -0.8, pitch: 0.5, twist: 0, headP: -0.4, headY: 0, grip: 0.2 }); this.dangle(); return;
        }
        if (!this._s3) { this._s3 = 1; this.alt = 0; this.air = false; this.setLimbs(); this.landFx(6); T.hy = 1.7; T.pitch = 1.15; T.hz = -0.8; }
        const g = k - J0 - AIR;
        if (g < 0.6) return;
        // it rears up on its legs, both arms thrown wide, and gives the alarm
        const e = ease((g - 0.6) / 0.6), z = ease((g - 2.0) / 0.6); this.kP = 6;
        Object.assign(T, { hy: lerp(2.6, 3.5, e) - z * 0.4, hz: lerp(-0.8, -0.4, e) - z * 0.7, pitch: lerp(1.0, -0.12, e) + z * 0.9, wl: e * (1 - z), wr: e * (1 - z), aim: 0, lx: 5.0, ly: 6.6, lz: 1.6, rx: -5.0, ry: 6.8, rz: 1.6, headP: -0.2 * (1 - e), headY: 0, grip: 0.4, gun: e * (1 - z) });
        this.spinV = e * (1 - z) * 20;
        if (!this._s4 && g > 1.0) { this._s4 = 1; sfx('alarm'); sfx('monster', this.pos.clone().setY(7), 'roar', 0.34, 1.4); sfx('plantFoeNet', this.pos.clone().setY(6), 'mRing'); P.addShake(0.6); G.ui.banner && G.ui.banner(this.def.name, '— 終わらない巡回 —', true); }
        if (g > 2.7) { this.state = 'fight'; this.cd = 0.9; this.spinV = 0; }
      }
      landFx(r, col) {
        const c = this.pos.clone().setY(0); VX().nova(c, r, 0.2, { style: 'shock', dome: false, ground: col || 0xffc080 }); FX().dust(c, UP, DUST, 26); FX().debris(c.clone().setY(0.4), this.J.M.cast, 10, 0.3, 9);
        sfx('explosion', c, 1.2); sfx('impact', c.clone(), 'metal'); sfx('rumble', 0.8, 1.0); Pl().addShake(Math.max(0.2, 0.9 - this.playerDistH() * 0.025));
      }
      beginShift(n) {
        this.phase = n; this.endAct(true); this.letGo(); this.state = 'shift'; this.shiftT = 0; this.speedK = n >= 3 ? 1.22 : 1.1;
        sfx('monster', this.pos.clone().setY(6), 'roar', 0.32, 1.3); Pl().addShake(0.5);
        G.ui.toast(n === 2 ? `🚨 ${this.def.name}の警報が鳴り響く` : `💥 ${this.def.name}の装甲が剥がれ落ちた`, 'warn');
      }
      updShift(dt) {
        const k = (this.shiftT += dt), T = this.T, lk = this.look, J = this.J;
        if (this.alt > 0) this.shiftT = Math.min(k, 0.3);
        const e = ease(k / 0.7), z = ease((k - 2.0) / 0.6);
        Object.assign(T, { hy: 2.0 + e * 1.4 - z * 0.3, hz: -0.9 + e * 0.5 - z * 0.7, pitch: 1.1 - e * 1.2 + z * 0.9 + Math.sin(k * 26) * 0.02, twist: Math.sin(k * 9) * 0.08, wl: e * (1 - z), wr: e * (1 - z), aim: 0, lx: 4.6, ly: 5.6 + Math.sin(k * 11) * 0.4, lz: 2.2, rx: -4.6, ry: 5.6 - Math.sin(k * 11) * 0.4, rz: 2.2, headP: -0.2, headY: Math.sin(k * 7) * 0.3, grip: 0.2, gun: 0.6 });
        lk.siren = 1.2; lk.red = 1; lk.eye = Math.random() < 0.2 ? 0.2 : 1.4; lk.beam = 0;
        if (Math.random() < dt * 9) FX().sparks(this.partW(J.chest, U.rand(-1.6, 1.6), U.rand(1.6, 3.6), U.rand(-1.2, 1.2)), null, 6, HOT, 7);
        const blow = (L) => { for (const pj of L) { if (!pj.visible) continue; const p = pj.getWorldPosition(V()); pj.visible = false; FX().explosion(p, 1.8, 0xffa050, { decal: false }); FX().debris(p, J.M.paint, 8, 0.5, 11); } sfx('explosion', this.pos.clone().setY(4), 1.3); Pl().addShake(0.7); FX().flash(this.pos.clone().setY(5), 0xffc080, 90, 0.3, 26); };
        if (this.phase === 2 && !this._p2 && k > 0.9) { this._p2 = 1; blow(J.armorA); sfx('alarm'); }
        if (this.phase === 3 && !this._p3 && k > 0.9) { this._p3 = 1; blow(J.armorA.concat(J.armorB)); sfx('alarm'); }
        if (k > 2.7) { this.state = 'fight'; this.cd = 0.5; this.recover(0.5); }
      }
      updStun(dt) {
        const T = this.T, lk = this.look; if (this.alt <= 0) this.stunT -= dt;
        const up = ease(1 - this.stunT / 0.6);
        if (this.alt > 0) Object.assign(T, { hy: 2.6, hz: -0.5, pitch: -0.2, twist: 0.3, roll: 0.25, headP: 0.4, wl: 0, wr: 0, aim: 0 });
        else Object.assign(T, { hy: 1.55 + up, hz: -1.0, hp: 0.25, pitch: 1.35 - up * 0.4, twist: 0.12, roll: 0.1 * (1 - up), headP: -0.45, headY: Math.sin(this.t * 2) * 0.25, wl: 0, wr: 0, aim: 0, grip: 0.3, gun: 0 });
        this.kP = 9; this.spinV = 0; lk.eye = Math.random() < 0.35 ? 0.1 : 0.6; lk.cell = Math.random() < 0.3 ? 0.2 : 1.2; lk.siren = 0.1; lk.beam = 0; lk.sign = Math.random() < 0.3 ? 0.2 : 0.9;
        if (Math.random() < dt * 8) FX().sparks(this.partW(this.J.chest, U.rand(-0.9, 0.9), U.rand(1.6, 3.2), -2), null, 5, 0xcfe8ff, 6);
        if (this.stunT <= 0) { this.state = 'fight'; this.recover(0.9); }
      }
      // the gun run too hot: it sinks on its fists and lets the barrels cool
      updHot(dt) {
        const T = this.T, lk = this.look, a = (this.hotT -= dt), up = ease(1 - a / 0.5);
        Object.assign(T, { hy: 2.2 + up * 0.7, hz: -1.1, hp: 0.15, pitch: 1.0, twist: -0.3 * (1 - up), roll: 0, wl: 0, wr: 1 - up, aim: 1 - up, gun: 1 - up, headP: -0.5, headY: 0.2 }); const f = this.fwd(T1); this.aimT.set(f.x, -0.5, f.z).addScaledVector(T2.set(f.z, 0, -f.x), -0.35);
        this.kP = 4; this.spinV = Math.max(0, this.spinV - dt * 12); lk.heat = Math.max(0.35, lk.heat - dt * 0.12); lk.beam = 0; lk.siren = 0.3; lk.eye = 0.6;
        if (Math.random() < dt * 9) FX().smoke(this.partW(this.J.spin, U.rand(-0.3, 0.3), U.rand(-2.2, 0), 0), 2, 0.9, 0xd8d8d8, 2.6, 1.4);
        if (a <= 0) { this.state = 'fight'; this.recover(0.4); }
      }
      // ---------------------------------------------------------------- choosing
      choose(dh) {
        const rank = BS.diffRank ? BS.diffRank() : 1, free = !BS.bigFree || BS.bigFree(this), since = (k) => this.t - (this.lastAt[k] ?? -99);
        const list = BS.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || a.k === 'swipe' || a.k === 'rocket') && !(a.gap && since(a.k) < a.gap) && !(a.k === 'drones' && this.minions.length >= a.cap)
          && !(a.k === 'sign' && this.sg.mode !== 'dock') && !(a.k === 'climb' && !this.pickWall()) && !(a.diff && a.diff > rank)), dh);
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.k === this.lastK ? 0.2 : 1) * (a.heavy && BS.heavyMul ? BS.heavyMul() : 1); let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0]; for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.startAct(pick); if (this.act && this.phase >= 3 && (pick.k === 'swipe' || pick.k === 'charge')) this.act.combo = 2;
      }
      startAct(spec) { this.act = Object.assign({ t: 0, step: 0 }, spec); this.lastK = spec.k; this.lastAt[spec.k] = this.t; }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      endAct(quiet) {
        const a = this.act; this.act = null; if (a && quiet) BS.callOff(this);
        if (this.sg.mode === 'hand') this.sg.mode = 'reel'; if (this.lid.mode === 'hand') { FX().debris(this.lid.p.clone(), this.J.M.cast, 6, 0.2, 4); this.lid.mode = 'in'; }
        if (a && this.wall) this.letGo(); this.air = false; this.look.beam = 0; this.spinV = 0;
        if (!quiet) this.cd = NUM.cd[Math.min(2, this.phase - 1)];
      }
      end(cd) { this.endAct(true); this.cd = cd ?? NUM.cd[Math.min(2, this.phase - 1)]; } // (multiboss.js calls it on one of a group that must wait)
      runAct(dt) {
        const a = this.act, rate = this.atkRate(); G.fx.teleK = rate; let done = false;
        try { a.t += dt * rate; done = this['a_' + a.k] ? this['a_' + a.k](a, dt * rate, dt) : true; } finally { G.fx.teleK = 1; }
        if (done && this.act === a) this.endAct(false);
      }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src || 'melee', pos, elem); }
      fwd(o) { return (o || T0).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      partW(j, x, y, z) { j.updateWorldMatrix(true, false); return V(x, y, z).applyMatrix4(j.matrixWorld); }
      push(from, h, up) { const P = Pl(), d = T4.copy(P.pos).sub(from).setY(0); if (d.lengthSq() < 0.01) this.fwd(d); d.normalize(); P.vel.addScaledVector(d, h); P.vel.y = Math.max(P.vel.y, up); }
      // the fist sent to a place in the world (put in root's own space: it turns with it)
      fist(p, k) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), dx = p.x - this.pos.x, dz = p.z - this.pos.z, T = this.T; T[k + 'x'] = dx * c - dz * s; T[k + 'y'] = p.y - this.alt; T[k + 'z'] = dx * s + dz * c; }
      faceOff(p, dt, rate, off) { const want = Math.atan2(p.x - this.pos.x, p.z - this.pos.z) + off; this.yaw += U.wrapAngle(want - this.yaw) * Math.min(1, dt * rate); }
      arenaClamp(p) { const w = this.world; p.x = clamp(p.x, 3.5, w.W - 3.5); p.z = clamp(p.z, 3.5, (w.arenaD || w.D) - 3.5); return p; }
      floorUnder(x, z, r) { const w = this.world; if (!w.tiles || !w.floorBelow) return true; for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!(w.floorBelow(x + dx, 3, z + dz) > -1)) return false; return true; }
      solid(p, r) {
        if (this.floorUnder(p.x, p.z, r)) return p;
        for (let d = 2; d <= 30; d += 2) for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (this.floorUnder(x, z, r)) { p.x = x; p.z = z; return p; } }
        p.x = this.pos.x; p.z = this.pos.z; return p;
      }
      // the gun brought up along the line from it to p (k: how far out its barrels are)
      aimGun(p, k) { const T = this.T, m = this.J.gun.getWorldPosition(T3); T.wr = 1; T.aim = 1; T.gun = k ?? 1; this.aimT.copy(p).sub(m).normalize(); }
      muzzle() { return this.partW(this.J.muz, 0, 0, 0); }
      shotFx(m, big) { const c = big ? 0xffb060 : 0xffc880; FX().flash(m, c, big ? 60 : 26, 0.07, big ? 18 : 12); FX().sparks(m, this.aimD.clone(), big ? 8 : 3, 0xffd090, big ? 12 : 9); FX().smoke(m, big ? 4 : 1, big ? 1.1 : 0.5, 0x9a9a98, 0.8, 0.8); }

      // ---------------------------------------------------------------- the attacks
      // sweep: up on one fist, the left arm brought round low in front (jump it, or be out of its reach)
      a_swipe(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, fy = this.swingY(a, W), dir = a.dir || 1, MID = 0.4, HALF = 1.15; Object.assign(T, { wl: 1, hp: 0.3, grip: 1.15 }); this.gazeAt(P.pos);
        const at = (th, r, y) => { T.lx = Math.sin(th) * r; T.lz = Math.cos(th) * r; T.ly = y; };
        if (a.t < W) {
          this.face(P.pos, rdt, 2.6); const e = ease(a.t / W), q = ease(a.t / W * 1.6 - 0.6);
          Object.assign(T, { hy: 3.1 - 0.5 * q, hz: -1.1 + 0.3 * q, pitch: 0.65 + 0.35 * q, twist: 0.6 * e * dir }); at(dir > 0 ? 1.75 : -0.7, 5.8, 3.6 - 2.2 * q + fy * q);
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, W - a.t, COL.phys, [this.yaw + MID, HALF]); sfx('plantFoeNet', this.pos.clone().setY(4), 'mWind'); sfx('whoosh', 0.6, 0.4); } else G.fx.teleMove(a.tc, this.pos.clone().setY(0), this.yaw + MID);
          return false;
        }
        const s = (a.t - W) / 0.46;
        if (s <= 1.12) {
          const e = clamp(s, 0, 1), th = dir > 0 ? lerp(1.5, -0.72, e) : lerp(-0.72, 1.5, e); this.kP = 26; Object.assign(T, { hy: 2.5, hz: -0.35, pitch: 1.18, twist: (0.55 - 1.15 * e) * dir }); at(th, 7.2, fy + 0.85);
          if (!a.sw) { a.sw = 1; sfx('whoosh', 0.9, 1.1); }
          const el = this.J.al.el.getWorldPosition(T1), h = this.partW(this.J.al.hd, 0, -0.55, 0), hy = h.y;
          this.each(a, a.n || 1, { hitP: false, _sw: null }, () => { if (!a.hitP && this.swung(a, el, h, 1.35) && this.swept(a, 0.6)) {
            a.hitP = true; this.hit(a.dmg, 'melee', h.clone(), null); const tg = T2.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize(); P.vel.addScaledVector(tg, 7).addScaledVector(T4.set(tg.z, 0, -tg.x), -8 * dir); P.vel.y = Math.max(P.vel.y, 4); FX().sparks(h.clone(), null, 10, HOT, 8); sfx('impact', h.clone(), 'metal');
          } });
          if (Math.random() < 0.6) { FX().dust(V(h.x, fy + 0.1, h.z), UP, DUST, 3); if (hy < fy + 1.4) FX().sparks(V(h.x, fy + 0.15, h.z), null, 2, HOT, 5); }
          return false;
        }
        if (a.combo > 1 && (a.n || 1) < a.combo) { a.n = (a.n || 1) + 1; a.t = W * 0.35; a.dir = -dir; a.tc = null; a.hitP = false; a.sw = 0; a._sw = null; a.fy = undefined; return false; }
        if (a.t > W + 0.8) T.wl = 0;
        return a.t > W + 0.52 + a.rec;
      }
      // slam: reared up, the left fist brought down on the circle; a shock runs out over the floor from it (jump it)
      a_slam(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, HITT = 0.14; T.grip = 1.3; T.wl = 1;
        if (!a.c) { const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1, R = clamp(d, 4.4, 7.2); a.c = this.arenaClamp(V(this.pos.x + dx / d * R, 0, this.pos.z + dz / d * R)); a.c.y = this.landY(a.c); a.tc = this.mark(a.c.clone(), a.r, W + HITT, COL.phys, 2.6); sfx('plantFoeNet', this.pos.clone().setY(5), 'mCharge'); }
        if (a.t < W) {
          this.faceOff(a.c, rdt, 4, -0.22); const e = ease(a.t / W * 1.35); Object.assign(T, { hy: 3.1 + 0.6 * e, hz: -1.1 + 0.6 * e, hp: 0, pitch: 0.8 - 0.75 * e, twist: 0.35 * e, wr: e, aim: 0, rx: -3.6, ry: 4.6, rz: 1.8, lx: 2.6, ly: 4 + 5.4 * e, lz: 1.2 - 1.0 * e }); this.gazeAt(a.c); return false;
        }
        this.kP = 30; T.wr = 0; Object.assign(T, { hy: 2.3, hz: -0.2, pitch: 1.2, twist: -0.25, headP: -0.95, headY: 0.1 }); this.fist(T0.set(a.c.x, a.c.y + 0.75, a.c.z), 'l');
        if (a.t < W + HITT) { if (!a.sw) { a.sw = 1; sfx('whoosh', 0.5, 1.2); } return false; }
        if (!a.land) {
          a.land = 1; a.lt = a.t; const c = a.c; FX().explosion(V(c.x, c.y + 0.4, c.z), 2.4, 0xffa060, { decal: false, noRing: true }); VX().nova(c.clone().setY(0), 9, 0.6 / this.atkRate(), { style: 'shock', dome: false, ground: 0xffc080, lin: true, hw: 0.8 }); VX().quake && VX().quake(c.clone(), a.r, this.fwd(T1).clone());
          FX().dust(c, UP, DUST, 20); FX().debris(V(c.x, c.y + 0.3, c.z), this.J.M.cast, 8, 0.25, 8); sfx('impact', c.clone(), 'metal'); sfx('stoneGrind', c.clone(), 0.6); sfx('rumble', 0.6, 0.9); P.addShake(Math.max(0.15, 0.8 - hd(P.pos, c) * 0.03));
          this.area(() => { if (hd(P.pos, c) < a.r && this.felt(c, a.r, 2.6)) { this.hit(a.dmg, 'aoe', c.clone(), null); this.push(c, 10, 5); a.hitP = true; } }, a, 0, { hitP: false, ring: 0 });
        }
        const s = a.t - a.lt, rf = 9 * Math.min(1, s / 0.6);
        if (s < 0.65) this.area(() => { const d = hd(P.pos, a.c); if (!a.ring && !a.hitP && d > a.r && Math.abs(d - rf) < 0.8 && this.over() < 0.6) { a.ring = 1; this.hit(NUM.dmg.slamRing, 'aoe', a.c.clone(), null); P.vel.y = Math.max(P.vel.y, 3); } }, a, 0, { hitP: false, ring: 0 }, 0.6);
        if (s > 0.7) { T.wl = 0; T.hy = 2.8; T.pitch = 0.95; this.kP = 6; }
        return s > a.rec;
      }
      // the gun, shot by shot: the line is held for a moment, then a shell goes along it (step off the line)
      a_rocket(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LOCK = 0.56, GAP = 0.72, n = 2 + this.phase; this.gazeAt(P.pos); Object.assign(T, { hy: 2.9, hz: -1.0, pitch: 0.5, twist: 0.25, hp: 0.1 }); this.look.beam = 0.5;
        const i = a.i || 0, tS = W + i * GAP; this.kP = 10;
        if (!a.lock) { a.aim = P.chestPos(); if (i % 2 === 1) a.aim.addScaledVector(T0.copy(P.vel).setY(0), Math.min(1, LOCK / this.atkRate() + Math.max(0, this.playerDistH() - 5) / 32)); // (every other one where you will be if you go on as you go)
          this.face(P.pos, rdt, 3.2); }
        this.aimGun(a.aim, 1); this.spinV = 9;
        if (!a.lock && i < n && a.t >= tS - LOCK) {
          a.lock = 1; const o = this.muzzle(), f = T1.copy(a.aim).sub(o).setY(0).normalize(), l = this.world.raycast(T2.copy(o).setY(Math.max(1.2, a.aim.y)), f, 34), e = o.clone().setY(0).addScaledVector(f, l ? l.t : 34); a.tl = G.fx.teleLine(o.clone().setY(0), e, 1.7, tS - a.t, COL.shot); a.tele = [a.tl]; sfx('mech', 'boltBack', 0, 0.9);
        }
        if (a.lock && a.t >= tS) {
          a.lock = 0; a.i = i + 1; const m = this.muzzle(), d = a.aim.clone().sub(m).normalize(); this.A.gun = 0.45; this.A.twist -= 0.1; this.A.pitch -= 0.05;
          C().spawnProjectile({ kind: 'rocket', pos: m.clone(), vel: d.multiplyScalar(32), owner: 'enemy', dmg: a.dmg * this.dmgScale, radius: 0.35, explode: 1.7, life: 3, attacker: this.main, info: { color: 0xffa050 } }); this.shotFx(m, true); sfx('launcher', 'rl', m.clone()); sfx('explosion', m.clone(), 0.35);
        }
        return (a.i || 0) >= n && a.t > W + (n - 1) * GAP + a.rec;
      }
      // the gun turned up: shells lobbed high come down on marks (get out of them)
      a_mortar(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, WARN = 1.3, GAP = 0.24, n = 4 + this.phase; this.face(P.pos, rdt, 1.5); this.gazeAt(P.pos); const f = this.fwd(T1);
        Object.assign(T, { hy: 2.6, hz: -1.2, pitch: 0.35, twist: -0.1, wr: 1, aim: 1, gun: 1 }); this.aimT.set(f.x * 0.42 - f.z * -0.12, 1, f.z * 0.42 - f.x * 0.12).normalize(); this.spinV = 5;
        if (!a.sw) { a.sw = 1; a.pts = []; sfx('plantFoeNet', this.pos.clone().setY(5), 'mMove'); sfx('mech', 'boltBack', 0, 1.0); }
        while (a.t >= W + a.pts.length * GAP && a.pts.length < n) {
          const i = a.pts.length, m = this.muzzle(), an = Math.random() * PI * 2, R = U.rand(3.5, 7.5), c = P.pos.clone(); if (i === 1 || i === 4) c.addScaledVector(T0.copy(P.vel).setY(0), WARN / this.atkRate()); else if (i > 1) c.add(V(Math.cos(an) * R, 0, Math.sin(an) * R)); this.arenaClamp(c); c.y = 0; c.y = this.landY(c);
          a.pts.push({ c, at: a.t + WARN, tc: this.mark(c.clone(), a.r, WARN, COL.shot, 2.8) }); this.shotFx(m, true); this.A.gun = 0.4; sfx('launcher', 'gl', m.clone());
          C().spawnProjectile({ kind: 'rocket', pos: m.clone(), vel: this.aimD.clone().multiplyScalar(46), owner: 'enemy', dmg: 0, radius: 0.05, life: 0.35, attacker: this.main });
        }
        for (const p of a.pts) {
          // (the falling shell is only to be seen: gone over their head, the burst itself is the area)
          if (!p.fall && a.t >= p.at - 0.42 * this.atkRate()) { p.fall = 1; const roof = this.world.raycast(T2.set(p.c.x, p.c.y + 0.5, p.c.z), UP, 20), h = roof ? Math.max(2, roof.t - 0.3) : 18; C().spawnProjectile({ kind: 'rocket', pos: p.c.clone().setY(p.c.y + h), vel: V(0, -h / 0.42, 0), owner: 'enemy', dmg: 0, radius: 0.05, life: 0.42 * Math.max(0.05, 1 - 2.7 / h), attacker: this.main }); }
          if (!p.done && a.t >= p.at) { p.done = 1; const c = p.c; FX().explosion(c.clone().setY(c.y + 0.4), a.r, 0xffa050); sfx('explosion', c.clone(), 0.9); P.addShake(Math.max(0, 0.4 - hd(P.pos, c) * 0.03)); this.area(() => { if (hd(P.pos, c) < a.r && this.felt(c, a.r, 2.8)) { this.hit(a.dmg, 'explosion', c.clone(), null); this.push(c, 7, 4); } }); }
        }
        if (a.pts.length >= n && a.t > a.pts[n - 1].at - 0.7) { T.wr = 0; T.pitch = 0.7; }
        return a.pts.length >= n && a.pts.every((p) => p.done) && a.t > a.pts[n - 1].at + a.rec;
      }
      // the rush: on all fours straight down the line; a wall or a pillar stops it dead (be off the line)
      a_charge(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? a.wind * 0.75 : a.wind, SP = 17;
        if (a.t < W) {
          const LK = 0.55; if (a.t < W - LK) { this.face(P.pos, rdt, 4.5); } else if (!a.tl) {
            const f = this.fwd(V()).clone(), o = this.pos.clone().setY(0); let l = 30; for (const q of [-1.8, 0, 1.8]) { const h = this.world.raycast(T2.set(o.x + f.z * q, 1.6, o.z - f.x * q), f, 30); if (h) l = Math.min(l, h.t); } l = Math.max(4, l - 0.6); if (this.world.tiles) { let k = 2; while (k < l && this.floorUnder(o.x + f.x * k, o.z + f.z * k, 1.6)) k += 1; l = Math.max(2, k - 1.5); }
            l = Math.min(l, Math.max(12, this.playerDistH() + 7)); a.f = f; a.len = l; a.tl = G.fx.teleLine(o, o.clone().addScaledVector(f, l), a.wid, W - a.t, COL.phys); a.tele = [a.tl]; sfx('plantFoeNet', this.pos.clone().setY(4), 'mRingW');
          }
          const e = ease(a.t / W); Object.assign(T, { hy: 2.7 - 0.5 * e, hz: -1.5 - 0.5 * e, hp: 0.2, pitch: 1.0 + Math.sin(a.t * 24) * 0.015 * e, twist: 0, wl: 0, wr: 0, grip: 1.1 }); this.gazeAt(P.pos); this.look.siren = 1.2; this.look.beam = 0.8 * e;
          if (!a.sw) { a.sw = 1; sfx('alarm'); } if (Math.random() < rdt * 14) FX().smoke(this.partW(this.J.chest, U.rand(-1, 1) > 0 ? 0.75 : -0.75, 4.6, -1.4), 2, 0.9, 0x55504a, 2.5, 1.2); return false;
        }
        if (!a.end) {
          a.went = a.went || 0; const st = SP * dt, bl = this.stepMove(a.f.x, a.f.z, SP * dt / Math.max(rdt, 1e-5), rdt); a.went += st; this.gait = 3.4; Object.assign(T, { hy: 2.7 + Math.sin(a.t * 13) * 0.35, hz: -1.0, hp: 0.25 + Math.cos(a.t * 13) * 0.12, pitch: 1.05 - Math.cos(a.t * 13) * 0.14, twist: 0, headP: -0.8, headY: 0 }); this.kP = 14; this.look.siren = 1.2; this.look.beam = 0.8;
          this.each(a, a.n || 1, { hitP: false }, () => { const x = P.pos.x - this.pos.x, z = P.pos.z - this.pos.z, al = x * a.f.x + z * a.f.z, si = Math.abs(x * a.f.z - z * a.f.x); if (!a.hitP && al > -1.5 && al < 3.6 && si < a.wid / 2 + 0.2 && P.pos.y < 3.2) { a.hitP = true; this.hit(a.dmg, 'melee', this.pos.clone().setY(1.5), null); const sd = (x * a.f.z - z * a.f.x) >= 0 ? 1 : -1; P.vel.addScaledVector(a.f, 11).addScaledVector(T4.set(a.f.z, 0, -a.f.x), 8 * sd); P.vel.y = Math.max(P.vel.y, 6); sfx('impact', P.pos.clone(), 'metal'); } });
          if (Math.random() < rdt * 22) { FX().dust(this.pos.clone().setY(0.1), UP, DUST, 5); FX().sparks(this.pos.clone().add(V(U.rand(-2, 2), 0.2, U.rand(-1, 2))), null, 3, HOT, 6); } P.addShake(rdt * Math.max(0, 1.6 - this.playerDistH() * 0.06));
          if ((bl && a.went > 1) || a.went >= a.len) { a.end = a.t; a.crash = !!bl; if (bl) { const h = this.pos.clone().addScaledVector(a.f, 3).setY(3); FX().debris(h, this.J.M.cast, 14, 0.35, 9); FX().dust(h, T2.copy(a.f).negate(), DUST, 24); FX().sparks(h, null, 14, HOT, 9); sfx('explosion', h, 1.0); sfx('impact', h.clone(), 'metal'); P.addShake(0.6); } else sfx('stoneGrind', this.pos.clone(), 0.7); }
          return false;
        }
        const s = a.t - a.end;
        if (a.n !== 2 && a.combo > 1 && !a.crash && s > 0.25) { a.n = 2; a.t = 0; a.sw = 0; a.tl = null; a.end = 0; a.went = 0; a.hitP = false; return false; }
        Object.assign(T, a.crash ? { hy: 2.0, hz: -1.4, pitch: 0.95, twist: 0.25, roll: 0.1, headP: -0.2 } : { hy: 2.5, hz: -1.4, pitch: 0.85, twist: 0, headP: -0.6 }); this.kP = 8; if (a.crash && Math.random() < rdt * 6) FX().sparks(this.partW(this.J.head, 0, 0.5, 0.8), null, 3, HOT, 5);
        return s > (a.crash ? 1.7 : a.rec);
      }
      // up a wall: a spring to it, hand over hand to a height, bursts stitched over the floor along lines (off them), then it drops on you
      a_climb(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind;
        if (!a.go) {
          a.go = 1; a.s = this.pickWall(); if (!a.s) { const nx = ATTACKS.find((x) => x.k === 'leap'); this.act = null; this.startAct(nx); return false; }
          this._lastW = a.s; a.to = standAt(V(), a.s); a.air = clamp(Math.hypot(a.to.x - this.pos.x, a.to.z - this.pos.z) / 27, 0.6, 1.25); a.yaw = Math.atan2(-a.s.nx, -a.s.nz); a.h = hangAlt(a.s); sfx('plantFoeNet', this.pos.clone().setY(4), 'mCharge');
        }
        // far from it: on all fours to within a spring of it first
        const far = hd(a.to, this.pos);
        if (!a.near && far > 17 && (a.run = (a.run || 0) + rdt) < 3) {
          a.t = 0; this.face(a.to, rdt, 5); this.gait = 3.2; this.kP = 12; const ph = a.run * 12; Object.assign(T, { hy: 2.7 + Math.sin(ph) * 0.3, hz: -1.0, hp: 0.25, pitch: 1.0 - Math.cos(ph) * 0.12, wl: 0, wr: 0, aim: 0, twist: 0, headP: -0.8, headY: 0 });
          if (this.stepMove((a.to.x - this.pos.x) / far, (a.to.z - this.pos.z) / far, 13, rdt) && a.run > 0.6) a.stuck = (a.stuck || 0) + rdt; if (a.stuck > 0.5) a.near = 1; return false;
        }
        if (!a.near) { a.near = 1; a.air = clamp(far / 27, 0.6, 1.25); }
        if (a.t < W) { this.face(a.to, rdt, 5); const e = ease(a.t / W); Object.assign(T, { hy: 3.0 - 1.2 * e, hz: -1.1, pitch: 0.95, wl: 0, wr: 0, twist: 0, headP: -1.0, headY: 0 }); return false; }
        const AIR = a.air;
        if (a.t < W + AIR) {
          if (!a.jump) { a.jump = 1; a.from = this.pos.clone(); a.y0 = this.yaw; this.air = true; FX().dust(this.pos.clone(), UP, DUST, 16); sfx('whoosh', 0.9, 1.0); }
          const f = (a.t - W) / AIR; this.pos.lerpVectors(a.from, a.to, f); this.alt = lerp(0, a.h * 0.55, f) + Math.sin(f * PI) * 1.4; this.yaw = a.y0 + U.wrapAngle(a.yaw - a.y0) * ease(f * 1.6); Object.assign(T, HANG, { hy: 2.6 * (1 - f), hz: -0.6, pitch: 0.25 }); this.kP = 9; this.dangle(); return false;
        }
        if (!a.on) {
          a.on = 1; this.air = false; this.hang(a.s); this.alt = a.h * 0.55; this.A.hy = 0; this.setLimbs(); a.tOn = a.t; for (const i of [0, 1]) { const p = this.L[i].p.clone(); FX().dust(p, this.wall.n, DUST, 10); FX().debris(p, this.J.M.cast, 5, 0.25, 5); } sfx('impact', this.L[0].p.clone(), 'metal'); sfx('stoneGrind', this.L[0].p.clone(), 0.5); P.addShake(0.3);
        }
        Object.assign(T, HANG); this.look.cell = 1.6; this.look.siren = 1; const s = a.t - a.tOn, UPT = 1.1;
        if (s < UPT) { this.alt = lerp(a.h * 0.55, a.h, s / UPT); this.gait = 2.2; T.twist = Math.sin(s * 11) * 0.12; T.headP = -0.9; return false; }
        // over its right shoulder it looks down and lays its bursts
        const n = 1 + this.phase, WARN = 1.05, RUN = 0.34, GAP = WARN + RUN + 0.12; a.ln = a.ln || []; const q = s - UPT;
        if (!a.p0) {
          T.twist = -0.75; T.hz = -0.25; T.headY = -1.3; T.headP = 0.25; this.spinV = 16; this.look.beam = 0.5; this.kP = 10;
          const i = a.ln.length, cur = a.ln[i - 1];
          if (i < n && q >= 0.25 + i * GAP) {
            // the line: through where they stand, now away from the wall, now along it
            const nW = this.wall.n, d = i % 2 === 0 ? T1.copy(P.pos).sub(this.pos).setY(0).normalize().clone() : V(nW.z, 0, -nW.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1), c = P.pos.clone().setY(0); if (i > 0) c.addScaledVector(T0.copy(P.vel).setY(0), i % 2 ? (WARN + RUN / 2) / this.atkRate() : 0.3);
            const len = 13, p0 = this.arenaClamp(c.clone().addScaledVector(d, -len / 2)), p1 = this.arenaClamp(c.clone().addScaledVector(d, len / 2)); a.ln.push({ a: p0, b: p1, at: a.t + WARN, hit: false }); G.fx.teleLine(p0, p1, a.wid, WARN, COL.shot); sfx('mech', 'boltBack', 0, 0.8);
          }
          if (cur) {
            const f = clamp((a.t - cur.at) / RUN, 0, 1), y0 = this.floorOf(2.4), p = T2.copy(cur.a).lerp(cur.b, f).setY(y0); this.aimGun(T0.copy(p), 1);
            if (a.t >= cur.at && a.t < cur.at + RUN + dt) {
              const m = this.muzzle(); this.look.heat = Math.min(0.7, this.look.heat + rdt * 0.6); cur.sh = (cur.sh || 0) - rdt;
              if (cur.sh <= 0) { cur.sh = 0.03; const e = p.clone().add(V(U.rand(-0.7, 0.7), 0, U.rand(-0.7, 0.7))), dd = e.clone().sub(m), L = dd.length(), h = this.world.raycast(m, dd.normalize(), L - 0.3), end = h ? m.clone().addScaledVector(dd, h.t) : e; FX().tracer(m, end, 0xffc070, 0.09, 0.07); FX().dust(end, UP, DUST, 4); FX().sparks(end, null, 3, HOT, 7); this.shotFx(m, false); if ((cur.n = (cur.n || 0) + 1) % 2) sfx('impact', end.clone(), 'stone'); if (cur.n % 2) sfx('explosion', m.clone(), 0.22); }
              this.area(() => { const dx = cur.b.x - cur.a.x, dz = cur.b.z - cur.a.z, L = Math.hypot(dx, dz) || 1, x = P.pos.x - p.x, z = P.pos.z - p.z; if (!cur.hit && Math.abs(x * dz - z * dx) / L < a.wid / 2 + 0.2 && Math.abs(x * dx + z * dz) / L < 1.7 && P.pos.y - y0 < 1.6 && this.world.los(m, P.chestPos())) { cur.hit = true; this.hit(a.dmg, 'ranged', p.clone(), null); } }, cur, 0, { hit: false });
            }
          } else this.aimGun(P.pos, 1);
          if (i >= n && cur && a.t > cur.at + RUN + 0.35) { a.p0 = a.t; }
          return false;
        }
        // the drop
        const u = a.t - a.p0, PRE = 1.05, FL = 0.8; this.look.beam = 0;
        if (u < PRE) {
          Object.assign(T, { hy: -0.6, hz: 0.3, pitch: 0.3, headY: -1.2, headP: 0.1, wr: 0, aim: 0 });
          if (!a.c && u > 0.05) { a.c = this.solid(this.arenaClamp(P.pos.clone().setY(0)), 2.4); this.clearOf(a.c); a.tc = G.fx.telegraph(a.c.clone(), a.r, PRE + FL - u, COL.phys); sfx('monster', this.pos.clone().setY(this.alt), 'roar', 0.36, 0.9); } return false;
        }
        if (u < PRE + FL) {
          if (!a.off) { a.off = 1; a.from = this.pos.clone(); a.a0 = this.alt; a.y0 = this.yaw; const nn = this.wall.n.clone(); this.wall = null; this.air = true; FX().debris(a.from.clone().setY(a.a0), this.J.M.cast, 10, 0.3, 7); FX().dust(a.from.clone().setY(a.a0), nn, DUST, 14); sfx('whoosh', 1.0, 1.0); a.y1 = Math.atan2(a.c.x - a.from.x, a.c.z - a.from.z); }
          const f = (u - PRE) / FL; this.pos.lerpVectors(a.from, a.c, f); this.alt = lerp(a.a0, 0, f * f) + Math.sin(f * PI) * 1.8; this.yaw = a.y0 + U.wrapAngle(a.y1 - a.y0) * ease(f * 1.5); this.kP = 9; Object.assign(T, { hy: 2.6, hz: -0.8, pitch: 0.6, twist: 0, wl: 1, wr: 0, aim: 0, lx: 2.4, ly: 6.5, lz: 2.4, grip: 1.2, headY: 0, headP: -0.5 }); this.dangle(); return false;
        }
        return this.touchDown(a, a.dmgP, P);
      }
      // (come down on a floor clear of what stands on it: set out of a pillar's way)
      clearOf(p) { const w = this.world; for (let i = 0; i < 3; i++) for (const c of w.query(p.x - 2.4, 0.8, p.z - 2.4, p.x + 2.4, 5, p.z + 2.4)) { const cx = clamp(p.x, c.x0, c.x1), cz = clamp(p.z, c.z0, c.z1), ox = p.x - cx, oz = p.z - cz, d = Math.hypot(ox, oz); if (d < 2.4) { if (d > 1e-3) { p.x += ox / d * (2.4 - d); p.z += oz / d * (2.4 - d); } else { p.x += (this.pos.x - p.x) * 0.3; p.z += (this.pos.z - p.z) * 0.3; } } } return this.arenaClamp(p); }
      touchDown(a, dmg, P) {
        const T = this.T;
        if (!a.land) { a.land = 1; a.lt = a.t; this.alt = 0; this.air = false; this.setLimbs(); this.landFx(a.r); this.area(() => { if (hd(P.pos, a.c) < a.r && P.pos.y < 2.3) { this.hit(dmg, 'aoe', a.c.clone(), null); this.push(a.c, 12, 6); } }); }
        this.kP = 12; const s = a.t - a.lt; Object.assign(T, { hy: 1.8 + ease(s - 0.3) * 0.9, hz: -0.9, pitch: 1.15, twist: 0, roll: 0, wl: 0, wr: 0, aim: 0, headP: -0.95, headY: 0 });
        return s > a.rec;
      }
      // the long burst: the light fixed on you, then the gun let run in a fan before it (behind something, or behind it); it overheats
      a_volley(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 1.0, RUN = 1.5, lk = this.look; Object.assign(T, { hy: 2.7, hz: -1.0, pitch: 0.42, twist: 0.3, hp: 0.1, wl: 0 }); lk.beam = 1.3; lk.siren = 1.2; this.gazeAt(P.pos);
        if (a.t < W - LK) this.face(P.pos, rdt, 3.4); const f = this.fwd(T1).clone();
        if (a.t < W) {
          this.kP = 6; this.spinV = 24 * a.t / W; a.aim = this.pos.clone().addScaledVector(f, 12).setY(1.2); this.aimGun(a.aim, 1);
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, W - a.t, COL.shot, [this.yaw, CONE.half]); a.tele = [a.tc]; sfx('alarm'); sfx('plantFoeNet', this.pos.clone().setY(4), 'mRun'); } else G.fx.teleMove(a.tc, this.pos.clone().setY(0), this.yaw); return false;
        }
        const s = a.t - W;
        if (s < RUN) {
          const an = this.yaw + Math.sin(s * 9) * CONE.half * 0.8; a.aim = V(this.pos.x + Math.sin(an) * 12, 1.0, this.pos.z + Math.cos(an) * 12); this.aimGun(a.aim, 0.9 + Math.random() * 0.1); this.kP = 16; this.spinV = 26; lk.heat = 0.3 + 0.7 * s / RUN; const m = this.muzzle();
          a.sh = (a.sh || 0) - rdt; if (a.sh <= 0) { a.sh = 0.03; const y = this.yaw + U.rand(-1, 1) * CONE.half, R = U.rand(5, a.r), e = V(this.pos.x + Math.sin(y) * R, this.floorOf(2.4), this.pos.z + Math.cos(y) * R), d = e.clone().sub(m), L = d.length(), h = this.world.raycast(m, d.normalize(), L - 0.2), end = h ? m.clone().addScaledVector(d, h.t) : e; FX().tracer(m, end, 0xffc070, 0.09, 0.07); FX().sparks(end, null, 3, HOT, 7); if (Math.random() < 0.5) FX().dust(end, UP, DUST, 4); this.shotFx(m, false); if ((a.sn = (a.sn || 0) + 1) % 3 === 0) { sfx('explosion', m.clone(), 0.24); sfx('impact', end.clone(), 'stone'); } }
          a.tk = (a.tk || 0) - dt; if (a.tk <= 0) { a.tk += 0.18; this.area(() => { const x = P.pos.x - this.pos.x, z = P.pos.z - this.pos.z, d = Math.hypot(x, z); if (d < a.r && d > 1.6 && (x * f.x + z * f.z) / d > Math.cos(CONE.half) && P.pos.y < 5 && this.world.los(m, P.chestPos())) this.hit(a.dmg, 'ranged', m.clone(), null); }); }
          P.addShake(rdt * 0.6); return false;
        }
        this.act = null; this.spinV = 14; lk.beam = 0; this.state = 'hot'; this.hotT = a.cool; lk.heat = 1; this.cd = NUM.cd[Math.min(2, this.phase - 1)]; const m = this.muzzle(); FX().smoke(m, 14, 1.4, 0xd8d8d8, 2.6, 1.8); sfx('hiss', m.clone(), 1.6); sfx('plantFoeNet', this.pos.clone().setY(4), 'mDie'); G.ui.toastSmall('🔥 機関砲が過熱した');
        return false;
      }
      // the spring onto where you stood
      a_leap(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind;
        if (!a.c) { const to = this.arenaClamp(P.pos.clone().setY(0)); a.c = this.clearOf(this.solid(to, 2.4)); if (this.world.tiles) this.solid(a.c, 1.6); a.tc = G.fx.telegraph(a.c.clone(), a.r, W + a.air, COL.phys); }
        if (a.t < W) { this.face(a.c, rdt, 5); const e = ease(a.t / W); Object.assign(T, { hy: 3.0 - 1.3 * e, hz: -1.3, pitch: 1.0, wl: 0, wr: 0, twist: 0 }); this.gazeAt(P.pos); if (!a.sw) { a.sw = 1; sfx('plantFoeNet', this.pos.clone().setY(3), 'mCharge'); } return false; }
        if (!a.from) { a.from = this.pos.clone(); a.arc = BS.arcOf(this, a.from, a.c, a.height); this.air = true; FX().dust(this.pos.clone(), UP, DUST, 16); sfx('whoosh', 1.0, 1.0); }
        const f = (a.t - W) / a.air;
        if (f < 1) { this.face(a.c, rdt, 4); this.pos.lerpVectors(a.from, a.c, f); this.alt = Math.sin(f * PI) * a.arc; this.kP = 9; const up = ease(f * 1.8); Object.assign(T, { hy: 2.7, hz: -0.8, pitch: lerp(0.3, 0.75, f), wl: up, wr: 0, lx: 2.0, ly: 6.6 - 1.6 * f, lz: 2.6, grip: 1.25, headP: -0.6 }); this.dangle(); return false; }
        return this.touchDown(a, a.dmg, P);
      }
      // the shop's sign torn off its back and flung flat along a line; it lies there live for a while, then its own wire winds it in
      a_sign(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 0.6, g = this.sg; this.gazeAt(P.pos);
        if (a.t < W) {
          if (a.t < W - LK) this.face(P.pos, rdt, 3.6); else if (!a.tl) {
            const f = this.fwd(V()).clone(), o = this.pos.clone().setY(0).addScaledVector(f, 2.5); let l = 24; for (const q of [-1.6, 0, 1.6]) { const h = this.world.raycast(T2.set(o.x + f.z * q, 1.4, o.z - f.x * q), f, 24); if (h) l = Math.min(l, h.t); } l = Math.max(2.5, l - 1.2); a.f = f; a.o = o; a.len = l; a.tl = G.fx.teleLine(o, o.clone().addScaledVector(f, l), a.wid, LK, COL.elec); a.tele = [a.tl]; sfx('plantFoeNet', this.pos.clone().setY(4), 'mRingW');
          }
          const k = a.t / W; T.wl = 1; T.grip = 0.9; if (k < 0.42) { Object.assign(T, { pitch: 0.55, twist: 0.45, hy: 3.1, hz: -0.9, lx: 2.2, ly: 7.4, lz: -1.6 }); } else { if (g.mode === 'dock') { g.mode = 'hand'; const p = this.partW(this.J.al.hd, 0, -0.6, 0); FX().sparks(p, null, 16, 0xffc0e0, 8); sfx('breakObj', p.clone(), 'metal'); sfx('zap', p.clone()); } const e = ease((k - 0.42) / 0.4); Object.assign(T, { hy: 3.4, hz: -0.7, pitch: 0.55 - 0.45 * e, twist: 0.45 + 0.2 * e, lx: 3.2, ly: 7.6 + e * 0.8, lz: -1.4 - e * 0.6 }); } return false;
        }
        this.kP = 24; Object.assign(T, { hy: 2.7, hz: -0.5, pitch: 1.05, twist: -0.5, lx: 1.0, ly: 1.6, lz: 6.2 });
        if (!a.shot && a.t > W + 0.1) { a.shot = 1; if (g.mode === 'dock') { g.mode = 'hand'; } g.mode = 'fly'; g.t = 0; g.p.copy(a.o).setY(1.25); g.f = a.f.clone(); g.len = a.len; g.went = 0; g.a = 0; g.hitP = false; g.dmg = a.dmg; g.wid = a.wid; g.k = this.atkRate(); sfx('whoosh', 0.8, 1.2); }
        if (a.t > W + 0.55) { this.kP = 6; T.wl = 0; T.pitch = 0.85; T.twist = 0; T.hz = -1.1; }
        return a.t > W + 0.4 + a.rec;
      }
      // the alarm given: two of the district's drones come
      a_drones(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind; this.face(P.pos, rdt, 1.5); Object.assign(T, { hy: 3.3, hz: -0.7, pitch: 0.1, wl: 0, wr: 0, twist: 0, headP: -0.5, headY: Math.sin(a.t * 5) * 0.4 }); this.look.siren = 1.3; this.look.beam = 0.6;
        if (!a.sw) { a.sw = 1; sfx('alarm'); sfx('plantFoeNet', this.pos.clone().setY(6), 'mRingW'); FX().ring(this.pos.clone().setY(0.1), 5, 0xff4030, 0.6); }
        if (a.t < W) return false;
        if (!a.done) {
          a.done = 1; const room = Math.max(0, a.cap - this.minions.length), def = a.foe.map((id) => G.ENEMY_BY_ID[id]).find(Boolean);
          for (let i = 0; i < Math.min(a.n, room) && def; i++) {
            const f = this.fwd(T1), p = this.pos.clone().addScaledVector(f, -2.5).addScaledVector(T2.set(f.z, 0, -f.x), i ? -5 : 5); this.clearOf(this.solid(this.arenaClamp(p), 1)); p.y = def.flyer ? 5 : 0;
            const e = G.enemies.spawn(def, Math.max(1, this.level - 1), p, { hpMul: G.Run.bossHpMul(G.game.area || 1), noLoot: true }); if (!e) continue; e.noLoot = true; e.state = 'chase'; this.minions.push(e); FX().smoke(p.clone().setY(p.y + 0.5), 8, 1.1, 0x3a3a3c, 0.8, 1.2); FX().sparks(p.clone().setY(p.y + 0.5), null, 6, HOT, 5);
          }
          G.ui.toastSmall(`🚨 ${this.def.name}が応援を呼んだ`);
        }
        return a.t > W + 0.8;
      }
      // ---------------------------------------------------------------- the sign, wherever it is
      updSign(dt) {
        const g = this.sg, J = this.J, P = Pl(), S = J.sign;
        const lay = (p, q) => { S.position.copy(J.root.worldToLocal(T0.copy(p))); J.root.getWorldQuaternion(Q1); S.quaternion.copy(Q1.invert().multiply(q)); };
        if (g.mode === 'dock') { dockSign(J); J.wire.visible = false; g.p.copy(S.getWorldPosition(T0)); S.getWorldQuaternion(g.q); return; }
        if (g.mode === 'hand') { const h = J.al.hd; h.getWorldQuaternion(Q0); Q0.multiply(Q1.setFromEuler(new THREE.Euler(PI / 2, 0, PI / 2))); g.p.lerp(this.partW(h, 0, -0.75, 0.1), Math.min(1, dt * 22)); g.q.slerp(Q0, Math.min(1, dt * 14)); lay(g.p, g.q); }
        else if (g.mode === 'up') { // (flung up at one in the air: over and over, as far as the first thing in its way; its wire winds it in from there)
          g.a += dt * 11; Q0.setFromAxisAngle(UP, Math.atan2(g.v3.x, g.v3.z)).multiply(Q1.setFromEuler(new THREE.Euler(g.a, 0, 0.25))); g.q.slerp(Q0, Math.min(1, dt * 16)); const q = this.sail(g, dt); lay(g.p, g.q); if (Math.random() < dt * 24) FX().sparks(g.p.clone(), null, 2, 0xffc0e0, 6);
          if (q) { g.mode = 'reel'; if (q !== true) { FX().sparks(q.clone(), null, 20, 0xffc0e0, 9); FX().debris(q.clone(), J.M.glass, 8, 0.15, 6); FX().dust(q.clone(), UP, DUST, 8); sfx('impact', q.clone(), 'metal'); sfx('breakObj', q.clone(), 'glass'); } sfx('chain', 0.8, 0.7); }
        } else if (g.mode === 'fly') {
          const sp = 27 * g.k * dt; g.went += sp; g.p.addScaledVector(g.f, sp); g.a += dt * 13; const fy = this.floorOf(1.6); g.p.y = damp(g.p.y, fy + 1.15, 8, dt); Q0.setFromAxisAngle(UP, g.a).multiply(Q1.setFromEuler(new THREE.Euler(PI / 2 + 0.06, 0, 0))); g.q.copy(Q0); lay(g.p, g.q);
          this.each(g, 0, { hitP: false }, () => { const x = P.pos.x - g.p.x, z = P.pos.z - g.p.z, al = x * g.f.x + z * g.f.z, si = Math.abs(x * g.f.z - z * g.f.x); if (!g.hitP && Math.abs(al) < 1.7 && si < g.wid / 2 && P.pos.y < g.p.y + 0.5 && P.pos.y + 1.7 > g.p.y - 0.4) { g.hitP = true; this.hit(g.dmg, 'melee', g.p.clone(), 'volt'); P.vel.addScaledVector(g.f, 9); P.vel.y = Math.max(P.vel.y, 5); sfx('zap', g.p.clone()); } });
          if (Math.random() < dt * 30) FX().sparks(g.p.clone(), null, 2, 0xffc0e0, 6);
          if (g.went >= g.len) { g.mode = 'lay'; g.t = 2.8; const q = BS.poolAt(g.p, 2.5); g.p.y = q[0].y + 0.2; C().zone(q[0], q[1], g.t, 'shock', NUM.dmg.spark * this.dmgScale, { enemy: true, elem: 'volt', interval: 0.4, flat: true, attacker: this.main }); FX().sparks(g.p.clone(), null, 20, 0xffc0e0, 9); FX().debris(g.p.clone(), this.J.M.glass, 8, 0.15, 6); FX().dust(g.p.clone(), UP, DUST, 10); sfx('impact', g.p.clone(), 'metal'); sfx('breakObj', g.p.clone(), 'glass'); }
        } else if (g.mode === 'lay') { g.t -= dt; lay(g.p, g.q); if (Math.random() < dt * 9) FX().sparks(g.p.clone().add(V(U.rand(-1.5, 1.5), 0.2, U.rand(-1.5, 1.5))), null, 3, 0xcfe0ff, 5); if (g.t <= 0) { g.mode = 'reel'; sfx('chain', 0.8, 0.7); } }
        else { const to = J.chest.localToWorld(T1.copy(SIGN_AT)), d = T2.copy(to).sub(g.p), l = d.length(); if (l < 1.4) { g.mode = 'dock'; sfx('impact', to.clone(), 'metal'); FX().sparks(to.clone(), null, 8, HOT, 5); this.updSign(0); return; } g.p.addScaledVector(d, Math.min(1, 26 * dt / l)); if (g.p.y < 0.4) g.p.y = 0.4; J.chest.getWorldQuaternion(Q0); g.q.slerp(Q0.multiply(SIGN_Q), Math.min(1, dt * 4)); lay(g.p, g.q); }
        // the wire from its back to it
        const a = J.chest.localToWorld(T1.set(1.2, 3.0, -1.7)), d = T2.copy(g.p).sub(a), l = d.length(); J.wire.visible = l > 1; J.wire.position.copy(J.root.worldToLocal(T3.copy(a))); J.root.getWorldQuaternion(Q1); J.wire.quaternion.copy(Q1.invert().multiply(Q0.setFromUnitVectors(UP, d.multiplyScalar(1 / (l || 1))))); J.wire.scale.set(1, Math.max(0.01, l), 1);
      }
      // ---- thrown by hand at one who stays up in the air (fboss_air.js). The palm of its left hand; on its way: through the air to the first
      // thing that stops it, at whoever it comes by (gives where it struck; true: out of the hall without meeting any)
      palm() { return this.partW(this.J.al.hd, 0, -0.75, 0.1); }
      toss(o, from, v, g, dmg, r) { o.p.copy(from); o.v3 = v.clone(); o.g3 = g; o.t3 = 0; o.dmg3 = dmg; o.r3 = r; o.hitP = false; o.was = V(); }
      sail(o, dt) {
        const was = o.was.copy(o.p); o.t3 += dt; o.v3.y -= o.g3 * dt; o.p.addScaledVector(o.v3, dt); const d = T4.subVectors(o.p, was), l = d.length(), AIR = G.Air; let end = o.t3 > 6 || o.p.y < -6;
        if (!end && l > 1e-3 && this.world.raycast) { const h = this.world.raycast(was, d.multiplyScalar(1 / l), l + 0.1); if (h) { o.p.copy(h.point); end = o.p.clone(); } }
        this.each(o, 0, { hitP: false }, () => { if (!o.hitP && AIR.nearLine(was, o.p) < o.r3 && AIR.open(o.p, AIR.chest())) { o.hitP = true; this.hit(o.dmg3, 'ranged', o.p.clone(), null); sfx('impact', Pl().pos.clone(), 'flesh'); } }); return end;
      }
      updLid(dt, o) {
        const J = this.J, S = o.S; if (o.mode === 'in') { J.chest.updateWorldMatrix(true, false); S.position.copy(J.root.worldToLocal(J.chest.localToWorld(T0.set(0, 2.4, -0.2)))); S.quaternion.identity(); return; }
        if (o.mode === 'hand') { const h = J.al.hd; h.getWorldQuaternion(Q0).multiply(Q1.setFromEuler(new THREE.Euler(0, 0, PI / 2))); const to = this.palm().lerp(T1.copy(o.at || o.p), 1 - o.hk); o.p.copy(to); o.q.slerp(Q0, o.hk < 1 ? o.hk * o.hk : Math.min(1, dt * 16)); }
        else { o.a += dt * 17; Q0.setFromUnitVectors(UP, o.n).multiply(Q1.setFromAxisAngle(UP, o.a)); o.q.slerp(Q0, Math.min(1, dt * 20)); const q = this.sail(o, dt); if (q) { o.mode = 'in'; if (q !== true) { FX().sparks(q.clone(), null, 18, HOT, 9); FX().debris(q.clone(), J.M.cast, 9, 0.22, 7); FX().dust(q.clone(), UP, DUST, 10); sfx('impact', q.clone(), 'metal'); } this.updLid(0, o); return; } }
        S.position.copy(J.root.worldToLocal(T0.copy(o.p))); J.root.getWorldQuaternion(Q1); S.quaternion.copy(Q1.invert().multiply(o.q));
      }
      // ---------------------------------------------------------------- the limbs
      home(i, out) { return homeOf(out, i, this.pos, this.yaw, this.alt, this.wall, this.wall ? this.A.hy : 0); }
      way(l) { if (this.wall) { l.n.copy(this.wall.n); l.f.set(0, 1, 0); } else { l.n.set(0, 1, 0); this.fwd(l.f); } }
      setLimbs() { for (let i = 0; i < 4; i++) { const l = this.L[i]; this.home(i, l.p); this.way(l); l.sw = false; l.t = 1; } }
      // in the air: the feet trail under it, the hands reach ahead
      dangle() {
        this._dang = true; const s = Math.sin(this.yaw), c = Math.cos(this.yaw), y = this.alt;
        const D = [[2.3, 1.2, 2.8], [-2.3, 1.2, 2.8], [1.3, 0.35, -2.0], [-1.3, 0.35, -2.0]]; for (let i = 0; i < 4; i++) { const l = this.L[i], q = D[i]; l.sw = false; l.p.set(this.pos.x + q[0] * c + q[2] * s, y + q[1], this.pos.z - q[0] * s + q[2] * c); l.n.set(0, 1, 0); this.fwd(l.f); }
      }
      stepLimbs(dt) {
        const mv = this.mv, wl = !!this.wall, sp = 2.6 * this.gait * Math.max(1, this.speedK * 0.9), far = this.gait > 3 ? 1.6 : mv > 0.05 ? 0.75 : wl ? 0.5 : 0.4; let up = [false, false];
        for (let i = 0; i < 4; i++) if (this.L[i].sw) up[i === 0 || i === 3 ? 0 : 1] = true;
        for (let i = 0; i < 4; i++) {
          const l = this.L[i], g = i === 0 || i === 3 ? 0 : 1; if (i === 0 && this.A.wl > 0.5 || i === 1 && this.A.wr > 0.5) { this.home(i, l.p); this.way(l); l.sw = false; continue; }
          this.home(i, T0);
          if (l.sw) {
            l.t += dt * sp; const e = ease(l.t); if (mv > 0.05 && l.t < 0.7) l.to.copy(T0).addScaledVector(this.mvD, Math.min(1.5, 0.55 * mv)); l.p.lerpVectors(l.from, l.to, e); l.p.addScaledVector(l.n, Math.sin(Math.min(1, l.t) * PI) * (wl ? 0.45 : 0.7)); if (!wl) this.fwd(l.f);
            if (l.t >= 1) { l.sw = false; l.p.copy(l.to); this.footfall(i, l); }
          } else if (!up[1 - g]) { const d = l.p.distanceTo(T0); if (d > far) { l.sw = true; up[g] = true; l.t = 0; l.from.copy(l.p); l.to.copy(T0); if (mv > 0.05) l.to.addScaledVector(this.mvD, Math.min(1.5, 0.55 * mv)); if (d > 4) { l.p.copy(T0); l.sw = false; } } }
        }
      }
      footfall(i, l) { const P = Pl(), d = l.p.distanceTo(P.pos); FX().dust(l.p.clone(), l.n, DUST, i < 2 ? 5 : 3); if (d < 32 && this.state !== 'intro') { sfx('impact', l.p.clone(), 'metal'); P.addShake(Math.max(0, (i < 2 ? 0.2 : 0.12) - d * 0.008)); if (Math.random() < 0.3) sfx('plantFoeNet', l.p.clone(), 'mMove'); } }
      // ---------------------------------------------------------------- the body in motion
      animate(dt) {
        const T = this.T, A = this.A, J = this.J, k = this.kP;
        for (const n of KEYS) A[n] = damp(A[n], T[n], n === 'headY' || n === 'headP' ? 6 : n === 'wl' || n === 'wr' || n === 'aim' ? Math.max(9, k) : n === 'grip' || n === 'gun' ? 10 : k, dt);
        if (dt > 0) this.aimD.lerp(this.aimT, 1 - Math.exp(-Math.max(12, k * 1.5) * dt)).normalize();
        J.root.position.set(this.pos.x, 0, this.pos.z); J.root.rotation.y = this.yaw; J.root.updateMatrixWorld(true);
        if (!this.air && this.alt <= 0 || this.wall) this.stepLimbs(dt);
        poseBody(J, A, this.L, this.alt, this.aimD);
        this.spinA = (this.spinA + clamp(this.spinV, 0, 26) * dt) % (PI * 2); J.spin.rotation.y = this.spinA;
        // the lanterns: pendulums, thrown about by how the chest moves
        if (dt > 0) {
          const c = J.chest.getWorldPosition(T0), q = J.chest.getWorldQuaternion(Q0).invert(), v = T1.copy(c).sub(this._cp || c).multiplyScalar(1 / dt); this._cp = (this._cp || V()).copy(c); const ac = T2.copy(v).sub(this._cv || v).multiplyScalar(1 / dt); this._cv = (this._cv || V()).copy(v); const g = T3.set(-ac.x * 0.12, -9.8 - clamp(ac.y, -40, 40) * 0.1, -ac.z * 0.12).applyQuaternion(q).normalize(), tz = clamp(Math.atan2(g.x, -g.y), -1.3, 1.3), tx = clamp(Math.atan2(-g.z, -g.y), -1.5, 1.5);
          J.lan.forEach((j, i) => { const o = this.lanA[i], K = 34 + i * 5; o.vx += ((tx - o.x) * K - o.vx * 2.6) * dt; o.vz += ((tz - o.z) * K - o.vz * 2.6) * dt; o.x = clamp(o.x + o.vx * dt, -1.6, 1.6); o.z = clamp(o.z + o.vz * dt, -1.4, 1.4); j.rotation.set(o.x, 0, o.z); });
        }
        this.updSign(dt); for (const o of this.lids) this.updLid(dt, o);
        const lk = this.look; J.sig.position.set(lk.eye, lk.cell, lk.heat); J.sig2.position.set(lk.siren, lk.sign, lk.beam); J.sig3.position.set(lk.wake, lk.red, 0);
      }
      updateHits() { this.readLooks(); super.updateHits(); }
      readLooks() {
        // one of a group wears the look of its place in it, here and on a guest's page alike, unless told otherwise
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && G.bosses.list && G.bosses.list.filter(Boolean).length > 1) { this._vI = this.mbI; this.variant = this.mbI % VARS.length; applyVariant(this.J, this.variant); }
        const J = this.J, M = J.M, now = performance.now() / 1000, dt = Math.min(0.1, now - (this._lt || now)); this._lt = now;
        const { x: eye, y: cell, z: heat } = J.sig.position, { x: siren, y: sign, z: beam } = J.sig2.position, { x: wake, y: red } = J.sig3.position, fl = 0.9 + 0.1 * Math.sin(now * 31) * Math.sin(now * 7.3);
        M.eye.emissiveIntensity = eye * 2.6 * fl; M.cell.emissiveIntensity = cell * 2.0 * fl; M.cellGlow.opacity = clamp(cell - 0.25, 0, 1.4) * 0.16 * fl; M.gun.emissiveIntensity = 0; M.heat.opacity = heat * 0.5 * fl; M.mark.emissiveIntensity = wake * (Math.sin(now * 5) > 0 ? 2 : 0.3);
        // (the light bar: the two sides by turns, twice each)
        // (one swell a side at a time, never faster than about two a second)
        const p = (now * (red > 0.5 ? 1.05 : 0.7)) % 1, on = (q) => { const u = (p - q + 1) % 1; return u < 0.42 ? Math.pow(Math.sin(u / 0.42 * PI), 1.5) : 0; }, a = on(0) * siren, b = on(0.5) * siren;
        M.sirA.emissiveIntensity = 0.12 * wake + a * 3.4; M.sirB.emissiveIntensity = 0.12 * wake + b * 3.4; M.haloA.opacity = a * 0.34; M.haloB.opacity = b * 0.34;
        if (!this._off) {
          const L = this.light, s = Math.sin(this.root.rotation.y), c = Math.cos(this.root.rotation.y); J.chest.localToWorld(L.pos.set(0, 4.6, 0.6)); const o = this.onWall() ? -4.2 : 3.2; L.pos.x += s * o; L.pos.z += c * o; // (on a wall: the street's side of it)
          L.pos.y = Math.max(2.5, L.pos.y - 0.5);
          L.intensity = (sign * 5 + (a + b) * 17) * (wake > 0.05 ? 1 : 0) / (G.LIGHT_K || 1); L.color.copy(a > b && a > 0.3 ? M.sirA.emissive : b > 0.3 ? M.sirB.emissive : COL_SIGN); // (between its flashes: the sign's own pink)
        }
        M.sign.emissiveIntensity = sign * (Math.sin(now * 2.1) * Math.sin(now * 13.7) > 0.86 ? 0.35 : 1.25); M.paper.emissiveIntensity = wake * 0.55 * fl; M.beam.opacity = beam * 0.1; J.beam.visible = beam > 0.02; J.heatH.visible = J.heatH2.visible = heat > 0.02;
        const bare = J.armorB.length && !J.armorB[0].visible; M.inner.emissiveIntensity = (bare ? 0.9 + (Math.random() < 0.08 ? 1 : 0) : 0.25) * wake * fl;
        if (bare && !this.dead && dt > 0 && Math.random() < dt * 5) G.fx.sparks(this.partW(J.chest, (Math.random() - 0.5) * 2.4, 2.4 + Math.random(), 1.2), null, 5, Math.random() < 0.5 ? 0xffb040 : J.v.cell, 5);
        if (wake > 0.3 && !this.dead) sfx('elecHum', 'fbn' + (this.mbI | 0), 'zone', this.partW(J.chest, 0, 2.4, -1.6), 0.4 + clamp(cell, 0, 1.6) * 0.3);
      }
      extraDispose() {
        const L = this.world && this.world.lightSources, i = L ? L.indexOf(this.light) : -1; this.light.intensity = 0; if (i >= 0) L.splice(i, 1);
        sfx('elecHumStop', 'fbn' + (this.mbI | 0), 0.3); }
      // ---------------------------------------------------------------- the fall
      // (a guest's copy is posed by the host's snapshots and falls on its own from here: the pose taken back from its joints)
      adoptPose() {
        const J = this.J, A = this.A; this.root.updateMatrixWorld(true); this.pos.set(this.root.position.x, 0, this.root.position.z); this.yaw = this.root.rotation.y;
        const h = J.body.position.y; A.pitch = J.chest.rotation.x + J.body.rotation.x; A.hp = J.body.rotation.x; A.twist = J.chest.rotation.y; A.roll = J.body.rotation.z; A.headP = J.head.rotation.x; A.headY = J.head.rotation.y; A.hz = J.body.position.z; A.gun = clamp((-1.1 - J.gun.position.y) / MUZ, 0, 1);
        this.alt = Math.max(0, h - 3.6); if (this.alt < 0.4) this.alt = 0; A.hy = h - this.alt; A.wl = A.wr = A.aim = 0;
        [J.al.hd, J.ar.hd, J.ll.ft, J.lr.ft].forEach((j, i) => { const l = this.L[i]; j.getWorldPosition(l.p); l.p.y = Math.max(0, l.p.y - (i < 2 ? WRIST : ANK)); l.n.set(0, 1, 0); this.fwd(l.f); l.sw = false; });
        Object.assign(this.T, A); this.look = { eye: J.sig.position.x, cell: J.sig.position.y, heat: J.sig.position.z, siren: J.sig2.position.x, sign: J.sig2.position.y, beam: 0, wake: J.sig3.position.x, red: J.sig3.position.y };
        this.spinA = J.spin.rotation.y; if (this.sg.mode !== 'dock' || J.wire.visible) { J.sign.getWorldPosition(this.sg.p); J.sign.getWorldQuaternion(this.sg.q); this.sg.mode = 'lay'; this.sg.t = 99; } this._placed = 1;
      }
      kill() {
        const own = !this._kPose; super.kill(); if (!own) this.adoptPose(); else { this.endAct(true); if (this.wall) this.letGo(); }
        this.state = 'dead'; sfx('plantFoeNet', this.pos.clone().setY(5), 'mDie'); sfx('elecHumStop', 'fbn' + (this.mbI | 0), 2.0);
        for (const o of this.lids) o.mode = 'in'; if (this.sg.mode === 'hand' || this.sg.mode === 'fly' || this.sg.mode === 'up' || this.sg.mode === 'reel') { this.sg.mode = 'lay'; this.sg.t = 99; this.sg.p.y = 0.25; }
      }
      updateDeath(dt) {
        const T = this.T, lk = this.look, P = Pl(), J = this.J; this.t += dt; this.mv = 0; this.kP = 5; this.gait = 1; this.spinV = Math.max(0, this.spinV - dt * 8);
        if (this.alt > 0) { this.drop(dt); Object.assign(T, { hy: 2.6, pitch: 0.1, roll: 0.3, wl: 0, wr: 0, aim: 0 }); this.animate(dt); this.readLooks(); this.root.updateMatrixWorld(true); return false; }
        const k = (this.deathT += dt); lk.beam = 0; lk.heat = Math.max(0, lk.heat - dt * 0.3); lk.siren = k < 1.6 ? 1 : k < 2.4 ? 0.4 * (Math.random() < 0.5 ? 1 : 0) : 0; lk.eye = k < 2.0 ? (Math.random() < 0.6 ? 1 : 0.1) : Math.max(0, 0.5 - (k - 2)); lk.cell = k < 2.4 ? 0.8 + Math.random() : Math.max(0, 1 - (k - 2.4)); lk.sign = k < 4.0 ? (Math.random() < 0.7 ? 1 : 0.2) : 0; lk.wake = k < 3 ? 1 : Math.max(0, 1 - (k - 3));
        // it rears up once more, clawing at its own back; the cells go one after another; then the legs, the fist, and it is down on its face
        if (k < 1.7) { const e = ease(k / 0.6); Object.assign(T, { hy: 3.4, hz: -0.5, pitch: 0.8 - 0.95 * e, twist: Math.sin(k * 8) * 0.2, wl: e, lx: 2.0, ly: 7.2, lz: -1.4, wr: e, rx: -4.4, ry: 5.4 + Math.sin(k * 10) * 0.5, rz: 2.4, aim: 0, headP: -0.1, headY: Math.sin(k * 9) * 0.5, grip: 0.2 }); }
        else if (k < 2.7) { const e = ease((k - 1.7) / 0.5); this.kP = 9; Object.assign(T, { hy: 3.4 - 1.5 * e, hz: -0.9, pitch: 0.2 + 0.85 * e, twist: 0.1, roll: 0.08, wl: 0, wr: 0, headP: -0.5, headY: 0.2 }); }
        else { const e = ease((k - 2.7) / 0.7); this.kP = 11; Object.assign(T, { hy: 1.9 - 1.1 * e, hz: -1.3, hp: 0.3, pitch: 1.05 + 0.5 * e, twist: 0.12, roll: 0.1 * e, wl: e, lx: 3.4, ly: 0.7, lz: 3.6, wr: e, rx: -3.6, ry: 0.7, rz: 3.0, aim: 0, headP: -0.35 + 0.3 * e, headY: 0.35, grip: 0.1 }); }
        for (let i = 0; i < 4; i++) if (!this['_c' + i] && k > 0.5 + i * 0.5) { this['_c' + i] = 1; const p = J.cells[i].getWorldPosition(V()); J.cells[i].visible = false; FX().explosion(p, 1.7, J.v.cell, { decal: false }); FX().sparks(p, null, 14, 0xcfe8ff, 9); sfx('explosion', p, 0.6); sfx('zap', p); }
        if (!this._d1 && k > 3.15) { this._d1 = 1; const c = this.pos.clone().addScaledVector(this.fwd(T1), 2).setY(0); FX().dust(c, UP, DUST, 34); FX().debris(c.clone().setY(0.5), J.M.paint, 14, 0.35, 8); sfx('impact', c.clone(), 'metal'); sfx('stoneGrind', c.clone(), 1.0); sfx('rumble', 1.4, 1.0); P.addShake(Math.max(0.2, 0.9 - this.playerDistH() * 0.02)); }
        if (k > 1.5 && Math.random() < dt * 5) FX().smoke(this.partW(J.chest, U.rand(-1, 1), U.rand(2, 3.4), -1.6), 3, 1.4, 0x2a2826, 2, 2);
        if (k < 3 && Math.random() < dt * 9) FX().sparks(this.partW(J.chest, U.rand(-1.6, 1.6), U.rand(1.5, 3.6), U.rand(-1.4, 1.4)), null, 5, HOT, 7);
        this.animate(dt); this.readLooks(); this.root.updateMatrixWorld(true);
        if (k > 5.4) { const c = this.partW(J.chest, 0, 2, 0); FX().explosion(c, 5, 0xffb060); FX().debris(c, J.M.trim, 16, 0.4, 11); sfx('explosion', c, 2.2); sfx('bell'); P.addShake(0.6); this._off = 1; this.dispose(); BS.active = null; BS.defeated(this); return true; }
        return false;
      }
    }
    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn; onto: how high
    // a floor it gets to, ontoLow: its shock or its line there: bosses.js)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'swipe', wind: 1.0, r: 8.4, dmg: D.sweep, max: 8, w: 2.4, rec: 0.5, combo: 1, onto: 2.4 },
      { k: 'slam', wind: 1.2, r: 3.1, dmg: D.slam, max: 10, w: 2.1, rec: 1.1, onto: 2.4, ontoLow: 1.6 },
      { k: 'rocket', wind: 1.15, dmg: D.rocket, min: 6, max: 34, w: 2.0, rec: 0.7, onto: 99, ontoLow: 4.5 },
      { k: 'mortar', wind: 0.85, r: 2.7, dmg: D.mortar, min: 5, w: 1.7, rec: 0.3, onto: 99 },
      { k: 'charge', wind: 1.35, wid: 5, dmg: D.charge, min: 7, max: 30, w: 1.7, rec: 0.7, gap: 7, onto: 2.6 },
      { k: 'climb', wind: 0.5, wid: 2.6, r: 5.2, dmg: D.strafe, dmgP: D.pounce, rec: 1.2, w: 2.6, gap: 18, onto: 2.2 },
      { k: 'volley', wind: 1.9, r: CONE.r, dmg: D.volley, cool: 4.2, min: 4, max: 15, w: 1.7, gap: 15, heavy: 1, phase: 2, onto: 4.5 },
      { k: 'leap', wind: 0.8, air: 1.1, r: 5.2, dmg: D.leap, height: 5.5, min: 8, max: 28, w: 1.5, rec: 1.0, phase: 2, onto: 2.2 },
      { k: 'sign', wind: 1.35, wid: 4.2, dmg: D.sign, min: 5, max: 24, w: 1.7, rec: 0.7, gap: 10, phase: 2, onto: 1.6 },
      { k: 'drones', wind: 1.0, foe: ['ff_drone', 'ff_rover'], n: 2, cap: 2, w: 0.7, gap: 28, phase: 2, onto: 99 },
    ];
    BS.CLS[ID] = NightWatch;

    // ---------------------------------------------------------------- the hall: it hangs there already, dark, on the far wall
    const LG = G.LevelGen, lb = LG && LG.boss;
    if (lb && !lb._fbNeon) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try {
          const ids = Array.isArray(bossId) ? bossId : [bossId];
          if (w && w.group && ids.includes(ID) && w.arenaCenter && !w.final && !w.abyssIds) { // (not in extra's last hall of falling tiles: bossabyss.js)
            const n = ids.length, sp = SPREAD[n] || [0]; w.fbNeonProps = [];
            ids.forEach((id, i) => {
              if (id !== ID) return; const g = new THREE.Group(), J = buildBody(g), s = lairOf(w, i, n); applyVariant(J, n > 1 ? i % VARS.length : 0);
              if (s) poseHung(J, s); else poseCrouch(J, w.arenaCenter.x + (sp[i] || 0), w.arenaCenter.z - 8, 0);
              dockSign(J); J.wire.visible = true; J.wire.scale.set(1, 0.01, 1); w.group.add(g); w.fbNeonProps.push(g); // (everything of it drawn once in the warm-up: its shaders made with the rest)
            });
            // the drones it calls: their first one takes long to make, so it is made here, before the fight, and put away under the floor
            const dr = ['ff_drone', 'ff_rover'].map((q) => G.ENEMY_BY_ID[q]).find(Boolean), m = dr && G.enemies.buildModel ? G.enemies.buildModel(dr, {}) : null;
            if (m && m.group) { m.group.position.set(w.arenaCenter.x, -9, w.arenaCenter.z); m.group.userData.kept = true; w.group.add(m.group); w.fbNeonProps.push(m.group); }
          }
        } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbNeon = true;
    }
  }
  G.FBossNeon = { NUM, VARS, POSE, HANG, buildBody, applyVariant, poseBody, wallSpots, lairOf, poseHung };
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
