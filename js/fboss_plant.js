'use strict';
// The guardian of the power station (plant): 一号機, a turbine-generator set of the station that got up and walks.
// Its body is the station's own plant: two reverse-jointed hydraulic legs under the low-pressure casing of a turbine (the intake and
// its rotor in front, the generator's drum behind), a transformer on its back with three porcelain bushings, the control cab with its
// gauges for a head and a beacon on it, the overhead crane's jib and hook for a left arm, a hydraulic arm with a clamshell grab on a
// chain for a right arm, and a heavy power cable trailing from the transformer over the floor.
// One guardian a field (G.Run.FIELD_BOSS.plant). Its own class on BS.Boss; the attacks are listed in S.attacks (tests/bosstest.js
// forces each), the state machine is its own. In a shared game only the joints' poses go to the guests: how bright the gauges are,
// how hot the casing is and how open the core is ride on the place of a hidden joint (sig) and are read back on both sides in
// updateHits. Every joint is made in the constructor (the guests build the same body and pose it joint by joint).
// The hall: a dormant copy of the body is set down where it will stand up (LG.boss is wrapped below), so the area's warm-up compiles its
// surfaces, and the player sees the machine before it moves.
(function () {
  const ID = 'fb_plant', FIELD = 'plant';
  // ---- the codex entry (data now; the class once the guardians' code is there, below)
  const DEF = {
    id: ID, name: '一号機', title: 'UNIT ONE', icon: '⚙️', field: true,
    desc: '廃発電所の奥で眠っていた発電機。クレーンの鉤と掴み爪を振るい、背の碍子から雷を落とす。冷却水の水たまりは雷を通す。',
    mech: ['碍子の破壊で怯み', '背中の変圧器が弱点（+50%）', '冷却中は正面の炉心が弱点（+150%）', '薙ぎ払いと衝撃波はジャンプで回避', '排気は柱の陰へ', '第3形態は巻き線がむき出し（+15%）'],
  };
  if (G.BOSSES && !G.BOSSES.some((b) => b.id === ID)) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
  if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['volt', 'water'];
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {})[FIELD] = ID; } // (its field's guardian, every time: runplan.js R.fixedBoss)

  // ---- the numbers, in one place (base health and blows at the deep tier's measure: R.TIER_POW.ruin = 6500 / 30)
  const NUM = {
    hp: 6500,
    insulHp: 0.045,        // each bushing's own health, a share of the guardian's
    insulLeak: 0.5,        // what a shot on a bushing also takes from the guardian
    stun: 2.6,             // a bushing broken: the guardian kneels for this long
    dmg: { sweep: 37, hook: 45, hookRing: 18, claw: 22, strike: 28, cable: 34, band: 14, stomp: 40, leap: 44, blast: 34, pulse: 24, puddle: 16 },
    mul: { core: 2.5, coreSuck: 1.6, xfmr: 1.5, leg: 0.75, bare: 1.15, stun: 1.3 },
    speed: 3.4, turn: 1.5, range: 9, radius: 3.0,
    cd: [1.55, 1.25, 1.05],
    p2: 2 / 3, p3: 1 / 3,
  };
  // ---- the three looks of the body (a group of two or three in the extra wears them: setVariant)
  const VARS = [
    { paint: '#b4913e', trim: '#6c6a62', stripe: '#d3a32c', xf: '#6f7360', glow: 0xffa040, eye: 0xffb050, arc: 0xbcd6ff, rust: 1.0 },   // rusted iron, the yellow of the station's plant
    { paint: '#4c6a88', trim: '#3c4550', stripe: '#d8dde2', xf: '#3e4a56', glow: 0x60d8ff, eye: 0x80e0ff, arc: 0xa8e8ff, rust: 0.7 },   // blue steel
    { paint: '#2f2c2a', trim: '#463a33', stripe: '#b23422', xf: '#2a2826', glow: 0xff4a2a, eye: 0xff5a30, arc: 0xffc8a8, rust: 1.2 },   // soot-black
  ];
  const COL = { phys: 0xff5030, elec: 0x80b0ff, heat: 0xff7020 };
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] }; // (where a group stands, multiboss.js: the dormant copies are set down there too)

  // ================================================================ surfaces and shapes
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const X = () => G.GFX || {};
  let TEX = null;
  const texOf = (n, fb) => { let t = null; try { t = X().tex ? X().tex(n) : null; } catch (e) { t = null; } return t || fb || null; };
  function surfaces() {
    if (TEX) return TEX;
    try { if (G.FieldGen && G.FieldGen._plant && G.FieldGen._plant.mats) G.FieldGen._plant.mats(null); } catch (e) { /* the station's surfaces registered at its load anyway */ }
    const T = (G.Tex && G.Tex.tex) || {};
    TEX = { paint: texOf('plPaint', T.metal), rust: texOf('plRust', T.metal), cast: texOf('castIron', T.metal), plate: texOf('plPlate', T.metal), copper: texOf('plCopper', T.metal), porc: texOf('saltGlaze', T.smooth), rub: texOf('polymer', T.smooth), panel: texOf('plPanel', T.metal), steel: texOf('steel', T.metal) };
    TEX.stripe = canvasTex(256, (g, s) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); g.fillStyle = '#141210';
      for (let i = -4; i < 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + 32, 0); g.lineTo(i * 64 + 32 + s, s); g.lineTo(i * 64 + s, s); g.closePath(); g.fill(); }
      for (let i = 0; i < 900; i++) { const a = Math.random() * 0.22; g.fillStyle = `rgba(${40 + (i % 3) * 20},${30 + (i % 5) * 6},${20},${a})`; g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 7, 1 + Math.random() * 3); }
      for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(90,60,40,0.5)'; g.beginPath(); g.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 5, 0, 7); g.fill(); }
    });
    TEX.gauge = canvasTex(256, (g, s) => {
      const c = s / 2; g.fillStyle = '#16130f'; g.fillRect(0, 0, s, s);
      g.fillStyle = '#e8e0c8'; g.beginPath(); g.arc(c, c, c * 0.92, 0, 7); g.fill();
      g.strokeStyle = '#b02a18'; g.lineWidth = s * 0.07; g.beginPath(); g.arc(c, c, c * 0.72, -0.2, 0.75); g.stroke();
      g.strokeStyle = '#1a1612'; for (let i = 0; i <= 20; i++) { const a = Math.PI * 0.75 + i / 20 * Math.PI * 1.5, l = i % 5 ? 0.1 : 0.2; g.lineWidth = i % 5 ? 2 : 5; g.beginPath(); g.moveTo(c + Math.cos(a) * c * 0.84, c + Math.sin(a) * c * 0.84); g.lineTo(c + Math.cos(a) * c * (0.84 - l), c + Math.sin(a) * c * (0.84 - l)); g.stroke(); }
      g.fillStyle = 'rgba(60,40,20,0.35)'; g.beginPath(); g.arc(c * 1.2, c * 0.7, c * 0.5, 0, 7); g.fill();
      g.strokeStyle = 'rgba(30,25,20,0.7)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(c * 0.3, c * 0.4); g.lineTo(c * 0.9, c * 1.1); g.lineTo(c * 1.4, c * 1.0); g.stroke();
    });
    TEX.warn = canvasTex(128, (g, s) => {
      g.fillStyle = '#2a2620'; g.fillRect(0, 0, s, s);
      g.fillStyle = '#d8b030'; g.beginPath(); g.moveTo(s / 2, 8); g.lineTo(s - 8, s - 12); g.lineTo(8, s - 12); g.closePath(); g.fill();
      g.strokeStyle = '#141210'; g.lineWidth = 6; g.stroke();
      g.fillStyle = '#141210'; g.beginPath(); g.moveTo(70, 34); g.lineTo(48, 76); g.lineTo(64, 76); g.lineTo(54, 104); g.lineTo(84, 62); g.lineTo(68, 62); g.lineTo(78, 34); g.closePath(); g.fill();
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(70,45,25,${Math.random() * 0.4})`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
    });
    return TEX;
  }
  function canvasTex(size, draw) {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); draw(g, size);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  }
  const stdMat = (tx, color, rough, metal, o) => {
    const m = new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(color), roughness: rough, metalness: metal }, tx && tx.map ? { map: tx.map, normalMap: tx.normalMap || null } : {}, tx && tx.orm ? { roughnessMap: tx.orm, aoMap: tx.orm, metalnessMap: tx.orm } : {}, o || {}));
    m.envMapIntensity = 0.45; m.userData.regrained = true; return m;
  };
  // the materials of one body (its own: the casing heats, the gauges light, a look is changed on it)
  function makeMats() {
    const T = surfaces();
    const M = {
      paint: stdMat(T.paint, '#b4913e', 1, 1),
      trim: stdMat(T.paint, '#6c6a62', 1, 1),
      xf: stdMat(T.panel || T.paint, '#6f7360', 1, 1),
      rust: stdMat(T.rust, '#ffffff', 1, 1),
      cast: stdMat(T.cast, '#5a5854', 1, 1),
      plate: stdMat(T.plate, '#9a9890', 1, 1),
      steel: stdMat(T.steel || T.plate, '#8e8c88', 0.45, 1),
      copper: stdMat(T.copper, '#ffffff', 1, 1, { emissive: new THREE.Color(0xff6a20), emissiveIntensity: 0 }),
      porc: stdMat(T.porc, '#7a4628', 0.35, 0, { emissive: new THREE.Color(0x80b0ff), emissiveIntensity: 0 }),
      rub: stdMat(T.rub, '#2a2826', 0.85, 0),
      stripe: new THREE.MeshStandardMaterial({ map: T.stripe, emissiveMap: T.stripe, emissive: new THREE.Color('#d3a32c'), emissiveIntensity: 0, color: new THREE.Color('#d3a32c'), roughness: 0.75, metalness: 0.3 }), // (reflective tape: a faint edge in the dark)
      warn: new THREE.MeshStandardMaterial({ map: T.warn, roughness: 0.6, metalness: 0.2 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x0b0d0e, roughness: 0.08, metalness: 0.6, emissive: new THREE.Color(0xffa040), emissiveIntensity: 0 }),
      gauge: new THREE.MeshStandardMaterial({ map: T.gauge, emissiveMap: T.gauge, emissive: new THREE.Color(0xffa040), emissiveIntensity: 0, roughness: 0.3, metalness: 0 }),
      needle: new THREE.MeshStandardMaterial({ color: 0x1a0a06, emissive: new THREE.Color(0xff3010), emissiveIntensity: 0, roughness: 0.4 }),
      lamp: new THREE.MeshStandardMaterial({ color: 0x6a4010, emissive: new THREE.Color(0xffa030), emissiveIntensity: 0, roughness: 0.2, transparent: true, opacity: 0.92 }),
      core: new THREE.MeshBasicMaterial({ color: 0x140a04 }), // (unlit: how bright it burns is set in readLooks)
      coreC: new THREE.Color(0xff7a28),
      heat: new THREE.MeshBasicMaterial({ color: 0xff8a40, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      beam: new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, map: G.Tex && G.Tex.spr ? G.Tex.spr.soft : null }),
      blur: new THREE.MeshBasicMaterial({ color: 0x8a8070, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    };
    for (const k of ['paint', 'trim', 'xf']) { M[k].emissive = new THREE.Color(0xff6a20); M[k].emissiveIntensity = 0; }
    // the small lamps on the frame (amber, and the red one at the jib's tip)
    M.marker = new THREE.MeshStandardMaterial({ color: 0x3a2008, emissive: new THREE.Color(0xffa040), emissiveIntensity: 0, roughness: 0.3 });
    M.red = new THREE.MeshStandardMaterial({ color: 0x3a0806, emissive: new THREE.Color(0xff2010), emissiveIntensity: 0, roughness: 0.3 });
    return M;
  }

  // ---- shapes, placed: every part of a joint that never moves by itself is gathered by material and merged into one mesh
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  function put(g, x, y, z, rx, ry, rz, sx, sy, sz) {
    _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e); _p.set(x || 0, y || 0, z || 0);
    const a = sx === undefined ? 1 : sx; _s.set(a, sy === undefined ? a : sy, sz === undefined ? a : sz);
    _m4.compose(_p, _q, _s); g.applyMatrix4(_m4); return g;
  }
  const box = (w, h, d, r) => { const g = X().rbox ? X().rbox(w, h, d, r === undefined ? Math.min(0.06, Math.min(w, h, d) * 0.2) : r) : null; return g ? g.clone() : new THREE.BoxGeometry(w, h, d); };
  const cyl = (rt, rb, h, seg, open, ts, tl) => new THREE.CylinderGeometry(rt, rb, h, seg || 16, 1, !!open, ts || 0, tl === undefined ? Math.PI * 2 : tl);
  const tor = (R, r, rs, ts, arc) => new THREE.TorusGeometry(R, r, rs || 6, ts || 24, arc === undefined ? Math.PI * 2 : arc);
  const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(p[0], 1e-4), p[1])), seg || 16);
  const _ra = new THREE.Vector3(), _rb = new THREE.Vector3();
  const rod = (a, b, r, seg, r2) => {
    _ra.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _ra.length(), g = new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, len, seg || 6, 1);
    g.translate(0, len / 2, 0); _q.setFromUnitVectors(_rb.set(0, 1, 0), _ra.normalize()); _m4.makeRotationFromQuaternion(_q); _m4.setPosition(a[0], a[1], a[2]); g.applyMatrix4(_m4); return g;
  };
  // texture by place, a box projection in the joint's own space (k: repeats a metre), so the surfaces keep one grain across the parts
  function boxUV(g, k) {
    const P = g.attributes.position, N = g.attributes.normal, n = P.count, uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i)), nz = Math.abs(N.getZ(i)), x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      if (nx >= ny && nx >= nz) { uv[i * 2] = z * k; uv[i * 2 + 1] = y * k; } else if (ny >= nz) { uv[i * 2] = x * k; uv[i * 2 + 1] = z * k; } else { uv[i * 2] = x * k; uv[i * 2 + 1] = y * k; }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }
  const UVK = { paint: 0.45, trim: 0.5, xf: 0.5, rust: 0.55, cast: 0.6, plate: 1.0, steel: 0.4, copper: 1.2, porc: 0.9, rub: 0.8 };
  const KEEP_UV = { stripe: 1, warn: 1, gauge: 1, glass: 1 };
  function kit() {
    const L = new Map();
    return {
      add(k, g) { let a = L.get(k); if (!a) L.set(k, (a = [])); a.push(g); return g; },
      flush(j, M, shadow) {
        for (const [k, list] of L) {
          let g = G.GFX && G.GFX.Geo ? G.GFX.Geo.merge(list) : list[0];
          if (!KEEP_UV[k]) boxUV(g, UVK[k] || 0.5);
          if (G.GFX && G.GFX.Geo && G.GFX.Geo.weld) g = G.GFX.Geo.weld(g);
          g.computeBoundingSphere();
          const m = new THREE.Mesh(g, M[k]); m.castShadow = shadow !== false; m.receiveShadow = true; j.add(m);
          for (const s of list) s.dispose();
        }
        L.clear();
      },
    };
  }
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
  const one = (parent, geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); m.castShadow = true; parent.add(m); return m; };

  // a ring of bolt heads about an axis (ax: 'x' | 'y' | 'z'), centre c, radius R
  function bolts(K, k, ax, c, R, n, r, h) {
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, s = Math.sin(a) * R, co = Math.cos(a) * R, g = cyl(r, r, h, 6);
      if (ax === 'z') K.add(k, put(g, c[0] + co, c[1] + s, c[2], Math.PI / 2, 0, 0));
      else if (ax === 'x') K.add(k, put(g, c[0], c[1] + s, c[2] + co, 0, 0, Math.PI / 2));
      else K.add(k, put(g, c[0] + co, c[1], c[2] + s));
    }
  }
  // a lattice girder down -y from the origin: four chords, lacing on each face, plates at the ends
  function girder(K, k, len, w0, w1, rc, bays) {
    const pts = (y, w) => [[-w / 2, y, -w / 2], [w / 2, y, -w / 2], [w / 2, y, w / 2], [-w / 2, y, w / 2]];
    const A = pts(0, w0), B = pts(-len, w1);
    for (let i = 0; i < 4; i++) K.add(k, rod(A[i], B[i], rc, 6));
    for (let b = 0; b < bays; b++) {
      const y0 = -len * b / bays, y1 = -len * (b + 1) / bays, wa = w0 + (w1 - w0) * b / bays, wb = w0 + (w1 - w0) * (b + 1) / bays;
      const P0 = pts(y0, wa), P1 = pts(y1, wb);
      for (let f = 0; f < 4; f++) { const f2 = (f + 1) % 4; K.add(k, b % 2 ? rod(P0[f], P1[f2], rc * 0.55, 5) : rod(P0[f2], P1[f], rc * 0.55, 5)); K.add(k, rod(P1[f], P1[f2], rc * 0.5, 5)); }
    }
  }

  // ================================================================ the body
  // Front is +z. Units are metres; the hips 4.6 m up, the cab's top about 10.4 m.
  const L1 = 2.7, L2 = 2.9, HIP_Y = 4.6, HIP_X = 1.75, ANK = 0.58;
  const UP_L = 4.0, JIB_L = 3.4, ARM_U = 3.1, ARM_F = 2.7, HOOK_H = 2.4, CABLE_N = 19; // (HOOK_H: from the hook block's top to the bottom of the hook)
  function buildBody(root) {
    const M = makeMats(), J = { M, root };
    J.body = joint(root, 0, HIP_Y, 0);
    // ---- the pelvis: a cast base, a pump's casing, the hips' bearings
    {
      const K = kit(), j = J.body;
      K.add('cast', put(box(2.7, 1.0, 2.2, 0.12), 0, 0.05, -0.05));
      K.add('paint', put(box(2.3, 0.7, 1.9, 0.1), 0, 0.72, -0.05));
      K.add('trim', put(box(2.9, 0.18, 2.35, 0.05), 0, 0.42, -0.05));
      for (const s of [-1, 1]) {
        K.add('cast', put(cyl(0.66, 0.66, 0.62, 20), s * 1.38, 0, 0, 0, 0, Math.PI / 2));
        K.add('rust', put(cyl(0.72, 0.72, 0.1, 20), s * 1.08, 0, 0, 0, 0, Math.PI / 2));
        bolts(K, 'steel', 'x', [s * 1.7, 0, 0], 0.5, 10, 0.05, 0.08);
        K.add('steel', put(cyl(0.22, 0.22, 0.12, 12), s * 1.72, 0, 0, 0, 0, Math.PI / 2));
        // hydraulic manifold and the hoses off it
        K.add('cast', put(box(0.5, 0.4, 0.7, 0.05), s * 0.75, -0.55, 0.55));
        K.add('rub', rod([s * 0.85, -0.65, 0.75], [s * 1.35, -0.75, 1.1], 0.07, 8));
        K.add('rub', rod([s * 0.62, -0.62, 0.8], [s * 1.25, -0.95, 0.6], 0.06, 8));
      }
      // pump volute on the front, its flange and outlet
      K.add('rust', put(cyl(0.55, 0.55, 0.5, 20), 0, -0.15, 1.12, Math.PI / 2, 0, 0));
      bolts(K, 'steel', 'z', [0, -0.15, 1.38], 0.48, 12, 0.04, 0.06);
      K.add('rust', rod([0, 0.2, 1.2], [0, 0.85, 1.25], 0.2, 12));
      K.add('stripe', put(box(2.32, 0.16, 0.04, 0.01), 0, 0.98, 0.9));
      for (const s of [-1, 1]) K.add('marker', put(box(0.14, 0.14, 0.14, 0.03), s * 1.2, 0.95, 0.85));
      K.flush(j, M);
      // the hatch at the back the inspection crawlers come out of
      J.hatch = joint(j, 0, 0.95, -1.03);
      const hk = kit(); hk.add('plate', put(box(1.1, 0.9, 0.08, 0.02), 0, -0.45, 0)); hk.add('stripe', put(box(1.12, 0.12, 0.09, 0.01), 0, -0.86, 0)); hk.add('steel', put(cyl(0.05, 0.05, 1.1, 8), 0, 0, 0, 0, 0, Math.PI / 2)); hk.flush(J.hatch, M);
    }
    // ---- the legs (reverse-jointed: the knee in front), a hydraulic ram along each thigh
    J.legs = [];
    for (const s of [-1, 1]) {
      const hip = joint(J.body, s * HIP_X, 0, 0); hip.rotation.order = 'ZXY';
      const knee = joint(hip, 0, -L1, 0); const ank = joint(knee, 0, -L2, 0);
      const K = kit();
      K.add('paint', put(box(1.0, L1 - 0.5, 1.15, 0.12), 0, -L1 / 2, 0));
      K.add('trim', put(box(1.06, 0.16, 1.2, 0.04), 0, -0.35, 0));
      K.add('stripe', put(box(1.08, 0.3, 1.22, 0.03), 0, -L1 + 0.5, 0));
      K.add('plate', put(box(0.12, 1.3, 0.8, 0.03), s * 0.55, -1.25, -0.05));
      K.add('marker', put(box(0.1, 0.14, 0.2, 0.02), s * 0.62, -0.75, 0.25));
      K.add('cast', put(cyl(0.5, 0.5, 0.95, 18), 0, 0, 0, 0, 0, Math.PI / 2));
      for (let i = 0; i < 5; i++) K.add('steel', put(cyl(0.035, 0.035, 0.05, 6), s * 0.41, -0.6 - i * 0.35, 0.3, 0, 0, Math.PI / 2));
      K.add('rub', rod([s * 0.42, -0.3, -0.3], [s * 0.44, -L1 + 0.4, -0.25], 0.06, 8));
      K.flush(hip, M);
      const K2 = kit();
      K2.add('cast', put(cyl(0.48, 0.48, 1.0, 18), 0, 0, 0, 0, 0, Math.PI / 2));
      K2.add('steel', put(cyl(0.2, 0.2, 1.08, 12), 0, 0, 0, 0, 0, Math.PI / 2));
      K2.add('rust', put(box(0.8, L2 - 0.6, 0.86, 0.1), 0, -L2 / 2 - 0.1, -0.05));
      K2.add('plate', put(box(0.9, 1.1, 0.14, 0.03), 0, -0.9, 0.44, 0.08));
      K2.add('paint', put(box(0.95, 0.7, 0.5, 0.08), 0, 0.15, 0.4, -0.3));
      K2.add('stripe', put(box(0.84, 0.22, 0.9, 0.02), 0, -L2 + 0.55, -0.05));
      K2.add('steel', rod([0, -0.5, -0.45], [0, -L2 + 0.4, -0.42], 0.09, 10));
      K2.add('cast', rod([0, -0.4, -0.45], [0, -1.4, -0.43], 0.16, 12));
      K2.flush(knee, M);
      const K3 = kit();
      K3.add('cast', put(box(1.45, 0.42, 2.3, 0.1), 0, -ANK + 0.21, 0.32));
      K3.add('rust', put(box(1.3, 0.25, 1.4, 0.06), 0, -ANK + 0.52, 0.1));
      K3.add('cast', put(cyl(0.32, 0.32, 0.8, 14), 0, 0, 0, 0, 0, Math.PI / 2));
      for (const t of [-0.5, 0, 0.5]) K3.add('plate', put(box(0.34, 0.34, 0.75, 0.05), t, -ANK + 0.18, 1.6, 0.35));
      K3.add('plate', put(box(0.6, 0.3, 0.5, 0.05), 0, -ANK + 0.2, -0.9, -0.3));
      bolts(K3, 'steel', 'y', [0, -ANK + 0.43, 0.32], 0.55, 8, 0.05, 0.05);
      K3.flush(ank, M);
      // the ram: a barrel on the thigh, a rod on the shin, each turned to the other every frame
      const barrel = joint(hip, 0, -0.55, 0.62), rodJ = joint(knee, 0, -0.95, 0.5);
      const kb = kit(); kb.add('cast', put(cyl(0.2, 0.2, 1.7, 14), 0, 0.85, 0)); kb.add('trim', put(cyl(0.25, 0.25, 0.2, 14), 0, 0.05, 0)); kb.add('rub', rod([0.15, 1.5, 0], [0.4, 1.9, -0.4], 0.05, 6)); kb.flush(barrel, M);
      const kr = kit(); kr.add('steel', put(cyl(0.1, 0.1, 1.8, 12), 0, 0.9, 0)); kr.add('cast', put(cyl(0.17, 0.17, 0.22, 12), 0, 0.08, 0)); kr.flush(rodJ, M);
      J.legs.push({ s, hip, knee, ank, barrel, rodJ, A: V(0, -0.55, 0.62), B: V(0, -0.95, 0.5) });
    }
    // ---- the torso: the turbine's casing (its axis along z), the intake in front, the drum behind
    J.spine = joint(J.body, 0, 0.75, -0.1);
    const sp = J.spine;
    {
      const K = kit();
      K.add('paint', put(cyl(1.85, 1.85, 2.9, 28), 0, 2.05, 0.05, Math.PI / 2, 0, 0));
      K.add('trim', put(cyl(1.98, 1.98, 0.24, 28, true), 0, 2.05, 1.45, Math.PI / 2, 0, 0)); // (open: the intake is seen through it)
      K.add('trim', put(cyl(1.98, 1.98, 0.22, 28), 0, 2.05, -1.35, Math.PI / 2, 0, 0));
      K.add('cast', put(cyl(1.92, 1.92, 0.16, 28), 0, 2.05, 0.05, Math.PI / 2, 0, 0));
      bolts(K, 'steel', 'z', [0, 2.05, 1.58], 1.9, 28, 0.05, 0.08);
      bolts(K, 'steel', 'z', [0, 2.05, -1.47], 1.9, 26, 0.05, 0.08);
      for (let i = 0; i < 6; i++) K.add('rust', put(cyl(1.94, 1.94, 0.05, 28), 0, 2.05, -1.15 + i * 0.17, Math.PI / 2, 0, 0));
      // the feet of the casing on the pelvis, the bearing pedestal
      K.add('cast', put(box(2.2, 0.6, 2.6, 0.08), 0, 0.22, 0.05));
      for (const s of [-1, 1]) { K.add('cast', put(box(0.4, 1.0, 2.3, 0.06), s * 1.25, 0.6, 0.05)); K.add('steel', put(cyl(0.06, 0.06, 0.2, 6), s * 1.25, 0.1, 0.8)); }
      // the intake's bell mouth and the stator vanes behind the rotor
      K.add('trim', put(lathe([[1.42, 0], [1.5, 0.06], [1.72, 0.2], [1.95, 0.42], [2.02, 0.56], [1.92, 0.6], [1.62, 0.42], [1.44, 0.18], [1.38, 0.02]], 32), 0, 2.05, 1.52, Math.PI / 2, 0, 0));
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; K.add('rust', put(box(0.06, 1.0, 0.14, 0.01), Math.cos(a) * 0.85, 2.05 + Math.sin(a) * 0.85, 1.52, 0, 0, a - Math.PI / 2 + 0.3)); }
      K.add('cast', put(cyl(1.42, 1.42, 0.2, 28, true), 0, 2.05, 1.45, Math.PI / 2, 0, 0));
      // two bars across the mouth, one bent
      // one guard bar left across the mouth, bent; the stubs of the others
      K.add('rust', rod([-1.25, 0.95, 1.9], [0.1, 2.3, 1.98], 0.06, 6)); K.add('rust', rod([0.1, 2.3, 1.98], [0.55, 3.35, 1.75], 0.06, 6));
      for (const a of [0.4, 1.9, 2.8, 4.3, 5.2]) K.add('rust', rod([Math.cos(a) * 1.62, 2.05 + Math.sin(a) * 1.62, 1.86], [Math.cos(a) * 1.3, 2.05 + Math.sin(a) * 1.3, 1.95], 0.05, 5));
      // the warning plate, stripes on the flange's foot
      K.add('warn', put(new THREE.PlaneGeometry(0.62, 0.62), 1.32, 0.85, 1.6, 0, 0.25, 0));
      K.add('stripe', put(box(2.25, 0.14, 0.05, 0.01), 0, 0.5, 1.36));
      // pipes and conduits along the casing
      K.add('rust', rod([-1.6, 3.3, -1.2], [-1.6, 3.3, 1.3], 0.13, 10)); K.add('rust', rod([1.7, 2.9, -1.2], [1.7, 2.9, 1.2], 0.1, 10));
      for (const z of [-0.8, 0.2, 1.0]) { K.add('cast', put(box(0.18, 0.3, 0.12, 0.02), -1.6, 3.12, z)); K.add('cast', put(box(0.16, 0.26, 0.1, 0.02), 1.7, 2.75, z)); }
      K.add('copper', rod([1.55, 1.1, -1.3], [1.55, 1.1, 1.1], 0.07, 8));
      // shoulders: bearing housings for the arms, and the exhaust stacks
      for (const s of [-1, 1]) {
        K.add('cast', put(cyl(0.72, 0.72, 0.9, 20), s * 2.05, 3.2, 0.1, 0, 0, Math.PI / 2));
        K.add('trim', put(box(0.9, 1.3, 1.5, 0.08), s * 1.6, 3.05, 0.1));
        bolts(K, 'steel', 'x', [s * 2.52, 3.2, 0.1], 0.56, 10, 0.05, 0.07);
        K.add('rust', put(cyl(0.26, 0.3, 1.4, 14), s * 0.95, 4.1, -1.05, -0.12, 0, s * 0.08));
        K.add('cast', put(cyl(0.4, 0.4, 0.06, 14), s * 1.0, 4.85, -1.15, -0.12, 0, s * 0.08));
        K.add('cast', put(box(0.7, 0.4, 0.8, 0.05), s * 0.95, 3.5, -1.0));
        K.add('marker', put(cyl(0.09, 0.09, 0.12, 10), s * 2.05, 3.98, 0.1));
      }
      K.flush(sp, M);
    }
    // the plates of the casing (blown off in the third form) and the windings under them
    {
      const kw = kit();
      for (let i = 0; i < 9; i++) kw.add('copper', put(tor(1.76, 0.07, 6, 30), 0, 2.05, -1.05 + i * 0.27));
      kw.add('cast', put(cyl(1.68, 1.68, 2.6, 24), 0, 2.05, 0.05, Math.PI / 2, 0, 0));
      kw.flush(sp, M);
      J.panels = [];
      const PAN = [[Math.PI * 0.12, 1.25], [Math.PI * 0.55, 1.1], [Math.PI * 0.98, 1.2], [Math.PI * 1.55, 0.9]];
      for (let i = 0; i < PAN.length; i++) {
        const [a0, al] = PAN[i], pj = joint(sp, 0, 2.05, 0.05), K = kit();
        K.add('paint', put(cyl(1.88, 1.88, 2.5, 18, true, a0, al), 0, 0, 0, Math.PI / 2, 0, 0));
        K.add('stripe', put(cyl(1.9, 1.9, 0.16, 18, true, a0, al), 0, 0, 1.2, Math.PI / 2, 0, 0));
        for (let k = 0; k < 4; k++) { const a = a0 + (k + 0.5) / 4 * al; K.add('steel', put(cyl(0.05, 0.05, 0.08, 6), Math.sin(a) * 1.91, Math.cos(a) * 1.91, -1.1, 0, 0, -a)); }
        K.flush(pj, M);
        pj.userData.a = a0 + al / 2;
        J.panels.push(pj);
      }
    }
    // the rotor in the intake (spins), a disc for its blur, the core's glow behind it
    J.rotor = joint(sp, 0, 2.05, 1.64);
    {
      const K = kit();
      K.add('steel', put(lathe([[0, 0.62], [0.12, 0.6], [0.3, 0.45], [0.4, 0.2], [0.44, 0], [0.36, -0.1]], 18), 0, 0, 0, Math.PI / 2, 0, 0));
      K.add('stripe', put(cyl(0.445, 0.445, 0.1, 18), 0, 0, 0.02, Math.PI / 2, 0, 0));
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; K.add('plate', put(box(0.95, 0.05, 0.26, 0.012), Math.cos(a) * 0.88, Math.sin(a) * 0.88, 0, 0.5, 0, a)); }
      K.flush(J.rotor, M);
      J.blur = one(J.rotor, new THREE.CircleGeometry(1.38, 32), M.blur, 0, 0, 0.12);
    }
    J.coreG = one(sp, new THREE.CircleGeometry(1.36, 28), M.core, 0, 2.05, 1.42); J.coreG.castShadow = false;
    J.heat = one(sp, new THREE.SphereGeometry(2.25, 18, 12), M.heat, 0, 2.05, 0.05); J.heat.scale.set(1, 1, 1.15); J.heat.castShadow = false;
    // ---- the cab: the head, its gauges for eyes, the beacon on top
    J.head = joint(sp, 0, 3.95, 0.95); J.head.scale.setScalar(1.2);
    {
      const K = kit(), h = J.head;
      K.add('paint', put(box(1.8, 1.1, 1.35, 0.1), 0, 0.55, 0));
      K.add('trim', put(box(1.95, 0.14, 1.5, 0.04), 0, 1.14, 0));
      K.add('trim', put(box(1.9, 0.2, 0.3, 0.04), 0, 0.95, 0.7, 0.2));
      K.add('glass', put(box(1.5, 0.36, 0.06, 0.01), 0, 0.78, 0.66, -0.25));
      K.add('cast', put(box(1.55, 0.5, 0.12, 0.03), 0, 0.3, 0.68));
      K.add('cast', put(box(1.7, 0.3, 1.1, 0.05), 0, -0.02, -0.05));
      for (const s of [-1, 1]) { K.add('rust', put(box(0.16, 0.9, 0.9, 0.03), s * 0.98, 0.55, -0.05)); for (let i = 0; i < 4; i++) K.add('cast', put(box(0.04, 0.6, 0.06, 0.01), s * 1.07, 0.55, -0.4 + i * 0.22)); }
      K.add('steel', rod([0.6, 1.2, -0.4], [0.75, 2.4, -0.55], 0.035, 5));
      K.add('steel', rod([0.75, 2.4, -0.55], [0.75, 2.7, -0.55], 0.015, 4));
      K.add('cast', put(cyl(0.22, 0.26, 0.16, 14), -0.4, 1.24, -0.2));
      K.flush(h, M);
      J.gauges = []; J.needles = [];
      for (const [gx, gy, gr] of [[0, 0.32, 0.27], [-0.5, 0.3, 0.19], [0.5, 0.3, 0.19]]) {
        const ring = one(h, tor(gr + 0.02, 0.035, 6, 24), M.steel, gx, gy, 0.76);
        const face = one(h, new THREE.CircleGeometry(gr, 24), M.gauge, gx, gy, 0.75); J.gauges.push(face);
        const nd = joint(h, gx, gy, 0.77); one(nd, put(box(0.022, gr * 0.85, 0.01, 0.004), 0, gr * 0.36, 0), M.needle);
        nd.rotation.z = 0.8; J.needles.push(nd); void ring;
      }
      J.beacon = joint(h, -0.4, 1.32, -0.2);
      one(J.beacon, cyl(0.17, 0.19, 0.3, 14), M.lamp, 0, 0.15, 0);
      one(J.beacon, cyl(0.2, 0.2, 0.04, 14), M.cast, 0, 0.32, 0);
      J.beaconSpin = joint(J.beacon, 0, 0.15, 0);
      const bm = new THREE.PlaneGeometry(3.6, 0.9); bm.translate(1.9, 0, 0);
      one(J.beaconSpin, bm, M.beam, 0, 0, 0).castShadow = false;
      one(J.beaconSpin, bm.clone(), M.beam, 0, 0, 0, Math.PI / 2, Math.PI, 0).castShadow = false;
    }
    // ---- the transformer on the back: the tank, the radiators, the conservator, the three bushings
    {
      const K = kit(), z0 = -2.15;
      K.add('xf', put(box(2.5, 2.1, 1.25, 0.08), 0, 2.15, z0));
      K.add('trim', put(box(2.6, 0.14, 1.35, 0.04), 0, 3.24, z0));
      K.add('cast', put(box(2.3, 0.5, 1.05, 0.05), 0, 0.95, z0 + 0.1));
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) K.add('xf', put(box(0.05, 1.6, 0.5, 0.01), s * (1.35 + 0.02), 2.15, z0 - 0.45 + i * 0.11));
      for (const s of [-1, 1]) { K.add('cast', put(box(0.3, 0.1, 1.1, 0.02), s * 1.4, 3.0, z0)); K.add('cast', put(box(0.3, 0.1, 1.1, 0.02), s * 1.4, 1.3, z0)); }
      K.add('xf', put(cyl(0.38, 0.38, 2.0, 18), 0, 3.85, z0 - 0.45, 0, 0, Math.PI / 2));
      for (const s of [-1, 1]) K.add('cast', put(cyl(0.4, 0.4, 0.06, 18), s * 1.0, 3.85, z0 - 0.45, 0, 0, Math.PI / 2));
      K.add('rust', rod([0.6, 3.85, z0 - 0.45], [0.6, 3.3, z0 - 0.2], 0.06, 6));
      K.add('warn', put(new THREE.PlaneGeometry(0.5, 0.5), 0.6, 2.1, z0 - 0.63, 0, Math.PI, 0));
      K.add('stripe', put(box(2.52, 0.12, 0.04, 0.01), 0, 1.25, z0 - 0.63));
      bolts(K, 'steel', 'y', [0, 3.3, z0], 0.0, 1, 0.01, 0.01);
      K.flush(sp, M);
      J.bush = [];
      for (let i = 0; i < 3; i++) {
        const bx = (i - 1) * 0.8, bj = joint(sp, bx, 3.3, z0 + 0.1); bj.rotation.set(-0.32, 0, (i - 1) * -0.22);
        const whole = joint(bj, 0, 0, 0), K2 = kit();
        const prof = [[0.2, 0]]; for (let k = 0; k < 7; k++) { const y = 0.15 + k * 0.2; prof.push([0.14, y], [0.3, y + 0.04], [0.32, y + 0.07], [0.14, y + 0.12]); } prof.push([0.12, 1.65], [0.0, 1.66]);
        K2.add('porc', lathe(prof, 18));
        K2.add('cast', put(cyl(0.26, 0.3, 0.14, 16), 0, 0.02, 0));
        K2.add('copper', put(cyl(0.09, 0.09, 0.4, 10), 0, 1.8, 0));
        K2.add('copper', put(tor(0.2, 0.025, 5, 16), 0, 1.92, 0, Math.PI / 2, 0, 0));
        K2.add('copper', rod([0, 1.95, 0], [0.35, 2.15, 0], 0.025, 5));
        K2.flush(whole, M);
        const broke = joint(bj, 0, 0, 0), K3 = kit();
        K3.add('porc', lathe([[0.2, 0], [0.14, 0.15], [0.3, 0.19], [0.32, 0.22], [0.14, 0.27], [0.14, 0.38], [0.26, 0.42], [0.18, 0.5], [0.1, 0.47], [0.05, 0.55], [0.0, 0.5]], 12));
        K3.add('cast', put(cyl(0.26, 0.3, 0.14, 16), 0, 0.02, 0));
        K3.add('copper', rod([0, 0.4, 0], [0.12, 0.85, 0.06], 0.04, 5));
        K3.flush(broke, M); broke.visible = false;
        J.bush.push({ j: bj, whole, broke, tip: joint(bj, 0, 1.95, 0) });
      }
    }
    // ---- the arms
    // left: the crane's jib (lattice, yellow), the sheave at its tip; the hook hangs from it on the falls (joints under the root)
    J.crane = { sh: joint(sp, -2.6, 3.2, 0.1) };
    {
      const c = J.crane; c.sh.rotation.order = 'YZX';
      const K = kit();
      K.add('cast', put(cyl(0.55, 0.55, 0.5, 18), 0, 0, 0, 0, 0, Math.PI / 2));
      K.add('trim', put(box(0.9, 0.7, 0.9, 0.06), -0.1, -0.2, 0));
      girder(K, 'paint', UP_L, 0.85, 0.7, 0.07, 6);
      K.add('stripe', put(box(0.95, 0.3, 0.95, 0.02), 0, -0.45, 0));
      K.add('rub', rod([-0.5, -0.3, 0.3], [-0.4, -UP_L + 0.4, 0.35], 0.05, 6));
      K.add('rust', rod([0.35, -0.2, 0.42], [0.3, -UP_L + 0.2, 0.36], 0.035, 5));
      K.flush(c.sh, M);
      c.el = joint(c.sh, 0, -UP_L, 0); c.el.rotation.order = 'YZX';
      const K2 = kit();
      K2.add('cast', put(cyl(0.38, 0.38, 0.95, 16), 0, 0, 0, 0, 0, Math.PI / 2));
      K2.add('steel', put(cyl(0.12, 0.12, 1.05, 10), 0, 0, 0, 0, 0, Math.PI / 2));
      girder(K2, 'paint', JIB_L, 0.66, 0.46, 0.06, 5);
      K2.add('stripe', put(box(0.6, 0.35, 0.6, 0.02), 0, -JIB_L + 0.2, 0));
      for (const s of [-1, 1]) K2.add('plate', put(box(0.06, 0.8, 0.8, 0.02), s * 0.3, -JIB_L, 0));
      K2.add('cast', put(cyl(0.34, 0.34, 0.16, 20), 0, -JIB_L, 0, 0, 0, Math.PI / 2));
      K2.add('steel', put(tor(0.34, 0.03, 5, 20), 0, -JIB_L, 0, 0, Math.PI / 2, 0));
      K2.add('red', put(cyl(0.08, 0.08, 0.16, 10), 0, -JIB_L + 0.15, 0.4, Math.PI / 2, 0, 0));
      K2.flush(c.el, M);
      c.tip = joint(c.el, 0, -JIB_L - 0.3, 0);
    }
    // right: the hydraulic arm, its ram, the wrist the grab sits on
    J.arm = { sh: joint(sp, 2.55, 3.2, 0.1) };
    {
      const a = J.arm; a.sh.rotation.order = 'YZX';
      const K = kit();
      K.add('cast', put(cyl(0.58, 0.58, 0.55, 18), 0, 0, 0, 0, 0, Math.PI / 2));
      K.add('paint', put(box(0.85, ARM_U - 0.2, 1.0, 0.1), 0.05, -ARM_U / 2, 0));
      K.add('trim', put(box(0.9, 0.2, 1.05, 0.04), 0.05, -0.55, 0));
      K.add('stripe', put(box(0.9, 0.3, 1.06, 0.02), 0.05, -ARM_U + 0.45, 0));
      K.add('rub', rod([0.5, -0.4, -0.3], [0.52, -ARM_U + 0.3, -0.35], 0.06, 8));
      K.add('rub', rod([0.48, -0.5, -0.1], [0.5, -ARM_U + 0.4, -0.15], 0.05, 8));
      K.flush(a.sh, M);
      a.el = joint(a.sh, 0.05, -ARM_U, 0); a.el.rotation.order = 'YZX';
      const K2 = kit();
      K2.add('cast', put(cyl(0.45, 0.45, 0.95, 16), 0, 0, 0, 0, 0, Math.PI / 2));
      K2.add('rust', put(box(0.72, ARM_F - 0.3, 0.8, 0.08), 0, -ARM_F / 2, 0));
      K2.add('plate', put(box(0.78, 0.8, 0.1, 0.02), 0, -0.8, 0.42));
      K2.add('cast', put(cyl(0.36, 0.36, 0.5, 16), 0, -ARM_F + 0.1, 0));
      K2.flush(a.el, M);
      a.wrist = joint(a.el, 0, -ARM_F - 0.15, 0);
      a.barrel = joint(a.sh, 0.05, -0.6, 0.6); a.rodJ = joint(a.el, 0, -0.6, 0.45);
      const kb = kit(); kb.add('cast', put(cyl(0.19, 0.19, 1.8, 14), 0, 0.9, 0)); kb.add('trim', put(cyl(0.23, 0.23, 0.18, 14), 0, 0.05, 0)); kb.flush(a.barrel, M);
      const kr = kit(); kr.add('steel', put(cyl(0.1, 0.1, 1.9, 12), 0, 0.95, 0)); kr.add('cast', put(cyl(0.16, 0.16, 0.2, 12), 0, 0.08, 0)); kr.flush(a.rodJ, M);
      a.A = V(0.05, -0.6, 0.6); a.B = V(0, -0.6, 0.45);
    }
    // ---- what hangs and flies, as joints of the root (placed every frame): the hook and its falls, the grab and its chain, the cable
    J.hook = joint(root, 0, 0, 0);
    {
      const K = kit();
      K.add('paint', put(box(0.95, 0.8, 0.45, 0.06), 0, -0.3, 0));
      K.add('stripe', put(box(0.97, 0.18, 0.47, 0.02), 0, -0.55, 0));
      for (const s of [-1, 1]) K.add('cast', put(cyl(0.3, 0.3, 0.08, 18), s * 0.2, -0.2, 0, 0, 0, Math.PI / 2));
      K.add('steel', put(cyl(0.12, 0.12, 0.45, 10), 0, -0.85, 0));
      K.add('cast', put(box(0.4, 0.22, 0.4, 0.04), 0, -1.05, 0));
      K.add('steel', put(tor(0.5, 0.15, 8, 20, Math.PI * 1.45), 0, -1.75, 0, 0, 0, Math.PI * 0.78));
      K.add('steel', put(cyl(0.15, 0.1, 0.3, 8), 0.45, -1.45, 0, 0, 0, -0.4));
      K.flush(J.hook, M);
    }
    J.falls = [];
    for (let i = 0; i < 6; i++) { const f = joint(root, 0, 0, 0), K = kit(); for (const s of [-1, 1]) K.add('steel', put(cyl(0.035, 0.035, 1.3, 5), s * 0.2, -0.65, 0)); K.flush(f, M, false); J.falls.push(f); }
    J.grab = joint(root, 0, 0, 0);
    {
      const g = J.grab, K = kit();
      K.add('cast', put(cyl(0.34, 0.34, 0.5, 16), 0, 0.2, 0));
      K.add('paint', put(box(1.1, 0.45, 0.7, 0.06), 0, -0.2, 0));
      K.add('stripe', put(box(1.12, 0.14, 0.72, 0.02), 0, -0.05, 0));
      for (const s of [-1, 1]) K.add('steel', rod([s * 0.35, -0.2, 0.25], [s * 0.6, -0.75, 0.3], 0.06, 6));
      K.flush(g, M);
      J.jaws = [];
      for (const s of [-1, 1]) {
        const jw = joint(g, 0, -0.35, s * 0.18), K2 = kit();
        K2.add('plate', put(cyl(0.7, 0.7, 1.0, 12, true, Math.PI * (s > 0 ? 0 : 1), Math.PI * 0.5), 0, -0.05, 0, 0, 0, Math.PI / 2));
        for (const t of [-0.35, -0.12, 0.12, 0.35]) K2.add('steel', put(new THREE.ConeGeometry(0.07, 0.3, 5), t, -0.78, s * 0.62, s * 0.5, 0, Math.PI));
        K2.add('rust', put(box(1.02, 0.08, 0.08, 0.02), 0, -0.72, s * 0.6));
        K2.flush(jw, M);
        J.jaws.push({ j: jw, s });
      }
    }
    J.links = [];
    for (let i = 0; i < 14; i++) { const l = joint(root, 0, 0, 0); one(l, tor(0.13, 0.045, 5, 10), M.cast, 0, 0, 0, 0, i % 2 ? Math.PI / 2 : 0, 0).castShadow = false; l.visible = false; J.links.push(l); }
    J.cable = [];
    for (let i = 0; i < CABLE_N; i++) {
      const c = joint(root, 0, 0, 0), K = kit();
      K.add('rub', put(cyl(0.2, 0.2, 1.3, 10), 0, 0, 0)); if (i % 3 === 0) K.add('cast', put(cyl(0.25, 0.25, 0.14, 10), 0, 0.45, 0));
      if (i === CABLE_N - 1) { K.add('copper', put(cyl(0.12, 0.2, 0.4, 10), 0, -0.65, 0)); K.add('copper', put(box(0.32, 0.4, 0.06, 0.02), 0, -0.95, 0)); }
      K.flush(c, M); J.cable.push(c);
    }
    // two loose leads from the shoulders down the casing (fixed)
    {
      const K = kit();
      for (const s of [-1, 1]) { const pts = [V(s * 1.6, 3.6, -0.7), V(s * 2.05, 2.6, -0.9), V(s * 2.0, 1.4, -0.6), V(s * 1.6, 0.6, -0.4)]; K.add('rub', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.09, 6)); }
      K.flush(sp, M);
    }
    // the signal joint: the looks a guest cannot see on the materials ride on its place (heat, gauges, core / beacon, arcs, wake)
    J.sig = joint(root, 0, 0, 0); J.sig2 = joint(root, 0, 0, 0);
    return J;
  }

  // ---- the look of one variant on a body's materials
  function applyVariant(J, k) {
    const v = VARS[k] || VARS[0], M = J.M;
    M.paint.color.set(v.paint); M.trim.color.set(v.trim); M.xf.color.set(v.xf); M.stripe.color.set(v.stripe); M.stripe.emissive.set(v.stripe);
    M.rust.color.setScalar(0.85 * v.rust); M.cast.color.set(k === 2 ? '#3a3634' : '#5a5854');
    M.gauge.emissive.setHex(v.eye); M.glass.emissive.setHex(v.glow); M.lamp.emissive.setHex(v.glow); M.beam.color.setHex(v.glow);
    M.coreC.setHex(v.glow); M.needle.emissive.setHex(v.glow); M.marker.emissive.setHex(v.glow); M.porc.emissive.setHex(v.arc);
    J.v = v; J.k = k;
  }

  // ================================================================ the dormant copy in the hall (and the warm-up of its surfaces)
  const DORMANT = { crouch: 1.55, lean: 0.38, craneP: 0.25, craneE: -1.9, craneY: -0.2, armP: 0.35, armE: -1.7, armY: 0.2 };
  function poseDormant(J) {
    J.body.position.y = HIP_Y - DORMANT.crouch;
    J.spine.rotation.x = DORMANT.lean;
    J.crane.sh.rotation.set(DORMANT.craneP, DORMANT.craneY, 0.15); J.crane.el.rotation.set(DORMANT.craneE, 0, 0);
    J.arm.sh.rotation.set(DORMANT.armP, DORMANT.armY, -0.15); J.arm.el.rotation.set(DORMANT.armE, 0, 0);
    J.head.rotation.x = 0.3;
  }

  function setup() {
    const BS = G.bosses, U = G.U; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    const Pl = () => G.player, C = () => G.combat, FX = () => G.fx, VX = () => G.vfx;
    const sfx = (fn, ...a) => { try { if (G.sfx[fn]) G.sfx[fn](...a); } catch (e) { /* no sound */ } };
    // (its shapes are made anew for every body: let go of with it. Its surfaces are kept, as the backroom's guardian's are)
    const shapesOff = (g) => g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    const T0 = V(), T1 = V(), T2 = V(), T3 = V(), T4 = V(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), YV = V(0, 1, 0);
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
    const ease = (x) => { x = U.clamp(x, 0, 1); return x * x * (3 - 2 * x); };
    const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    function segDist(px, pz, a, b) { const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-6, t = U.clamp(((px - a.x) * dx + (pz - a.z) * dz) / l2, 0, 1); return Math.hypot(px - (a.x + dx * t), pz - (a.z + dz * t)); }
    // a two-bone reach in a plane: the forward angles (from straight down, toward +z) of the upper and the lower bone
    function ik2(z, y, la, lb, bendFwd) {
      let d = Math.hypot(z, y); d = U.clamp(d, Math.abs(la - lb) + 0.05, la + lb - 0.02);
      const th = Math.atan2(z, -y), a = Math.acos(U.clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1)), b = Math.acos(U.clamp((lb * lb + d * d - la * la) / (2 * lb * d), -1, 1));
      return bendFwd ? [th + a, th - b] : [th - a, th + b];
    }

    class PlantBoss extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = [NUM.p2, NUM.p3];
        this.bloodColor = 0x1a1612;
        this.S = { radius: NUM.radius, speed: NUM.speed, stride: 3, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root));
        J.height = 10.4;
        J.anim = (b, dt) => b.animate(dt, true);
        this.variant = 0; applyVariant(J, 0);
        // where it wakes: the dormant copy's place (the north of the hall), and the copies taken away
        const w = world;
        this.pos.set(w.arenaCenter.x, 0, w.arenaCenter.z - 8); this.yaw = 0;
        if (w.fbPlantProps) { for (const pr of w.fbPlantProps) { if (pr.parent) pr.parent.remove(pr); shapesOff(pr); } w.fbPlantProps = null; }
        // what a shot hits: the casing, the core in the intake, the cab, the transformer, the pelvis, the legs
        const H = [
          { n: J.spine, r: 2.05, part: 'body', o: V(0, 2.05, 0.1) },
          { n: J.spine, r: 1.3, part: 'core', o: V(0, 2.05, 1.6) },
          { n: J.head, r: 0.85, part: 'head', o: V(0, 0.55, 0.1) },
          { n: J.spine, r: 1.25, part: 'xfmr', o: V(0, 2.2, -2.15) },
          { n: J.body, r: 1.45, part: 'body', o: V(0, 0.2, 0) },
        ];
        for (const L of J.legs) { H.push({ n: L.hip, r: 0.72, part: 'leg', o: V(0, -1.35, 0) }); H.push({ n: L.knee, r: 0.62, part: 'leg', o: V(0, -1.4, -0.05) }); }
        H.push({ n: J.crane.sh, r: 0.75, part: 'body', o: V(0, 0, 0) }, { n: J.arm.sh, r: 0.8, part: 'body', o: V(0, -0.6, 0) });
        this.main = this.part({ name: def.name, hitW: H, blood: this.bloodColor, radius: NUM.radius, height: 10 });
        this.main.dmgMul = (info) => this.dmgMulOf(info);
        // the three bushings: parts of their own
        this.insul = J.bush.map((bu, i) => {
          const hpI = Math.round(this.maxHp * NUM.insulHp);
          const p = this.part({ name: '碍子', shared: false, hp: hpI, maxHp: hpI, hitW: [{ n: bu.j, r: 0.42, part: 'body', o: V(0, 0.85, 0) }, { n: bu.j, r: 0.36, part: 'body', o: V(0, 1.45, 0) }], radius: 0.45, height: 1.8 });
          let own = hpI;
          Object.defineProperty(p, 'hp', { configurable: true, get: () => own, set: (v) => { const d = own - v; own = v; if (d > 0 && !this.dead && this.hp > 1) this.hp = this.toGate(Math.max(1, this.hp - d * NUM.insulLeak)); } });
          p.die = () => { if (!p.alive) return false; p.alive = false; this.insulBroken(i); return true; };
          return p;
        });
        // state
        this.state = 'intro'; this.introT = 0; this.cd = 2.2; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1;
        this.minions = []; this.owned = []; this.puddles = []; this.band = null; this.lastK = null; this.lastAt = {};
        this.mv = 0; this.walk = 0; this.jumpY = 0;
        // the pose: what each part wants (T) and where it is (A)
        this.T = { crouch: DORMANT.crouch, lean: DORMANT.lean, twist: 0, roll: 0, cY: DORMANT.craneY, cP: DORMANT.craneP, cE: DORMANT.craneE, aY: DORMANT.armY, aP: DORMANT.armP, aE: DORMANT.armE, wrist: 0, jaw: 0, hookL: 2.6, rotor: 0, headY: 0, headP: 0.3, hatch: 0 };
        this.A = Object.assign({}, this.T);
        this.look = { heat: 0, eyes: 0, core: 0, beacon: 0, arc: 0, wake: 0 };
        this.rotA = 0; this.beaconA = 0; this.needleT = 0;
        // feet (world), the hook and the cable (world), the grab
        this.feet = J.legs.map((L) => ({ L, p: V(), from: V(), to: V(), t: 1, sw: false, lift: 0 }));
        this.hookP = V(); this.hookV = V(); this.hookMode = 'hang'; this.hookPin = V();
        this.grab = { mode: 'dock', p: V(), v: V(), dir: V(), held: null };
        this.rope = []; for (let i = 0; i <= CABLE_N; i++) this.rope.push({ p: V(), o: V() });
        this.cableHold = null;
        this.placeAll(true);
        // (a model only - the codex, an echo - stands awake: it has no hall to wake in)
        if (typeof world.query !== 'function') { this.idlePose(); Object.assign(this.A, this.T); Object.assign(this.look, { eyes: 1, wake: 1 }); this.state = 'fight'; this.animate(0, false); for (let i = 0; i < 40; i++) this.updCable(0.05); }
        this.animate(0, false);
        this.updateHits();
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant); }
      own(o) { G.scene.add(o); this.owned.push(o); return o; }
      phaseText() {
        if (this.state === 'stun') return '💫 碍子が砕けた — 総攻撃！';
        if (this.state === 'cool') return '🔥 冷却中 — 正面の炉心が弱点（被ダメージ+150%）';
        if (this.act && this.act.k === 'turbine' && this.act.suck) return '🌀 吸い込み中 — 正面の羽根車が弱点（被ダメージ+60%）';
        // (what to do about the move being wound up: the bar is the line a guest's page reads too)
        const k = this.act && this.act.k, HINT = { swipe: '⚠ 薙ぎ払い — 跳べ', hook: '⚠ 鉤が落ちる — 円から出て衝撃は跳べ', stomp: '⚠ 踏みつけ — 離れろ', leap: '⚠ 跳躍 — 円から出ろ', overload: '⚡ 過負荷 — 輪を跳べ', claw: '⚠ 掴み爪 — 線から横へ', cable: '⚠ ケーブル — 線から出ろ', discharge: '⚡ 落雷 — 印と水たまりから出ろ' };
        if (k === 'turbine') return '💨 排気 — 柱の陰へ';
        if (k && HINT[k]) return HINT[k];
        return this.phase >= 3 ? '巻き線がむき出し（被ダメージ+15%）　|　背中の変圧器が弱点' : '背の碍子を砕くと怯む　|　背中の変圧器が弱点';
      }
      dmgMulOf(info) {
        const p = info && info.part, N = NUM.mul;
        let m = p === 'core' ? (this.state === 'cool' ? N.core : this.act && this.act.k === 'turbine' && this.act.suck ? N.coreSuck : 1) : p === 'xfmr' ? N.xfmr : p === 'leg' ? N.leg : 1;
        if (this.phase >= 3 && p !== 'leg') m *= N.bare;
        if (this.state === 'stun') m *= N.stun;
        return m;
      }
      dispose() { super.dispose(); shapesOff(this.root); }
      extraDispose() {
        for (const o of this.owned) { if (o.parent) o.parent.remove(o); shapesOff(o); }
        this.owned = []; this.puddles = [];
        if (this.band) { this.band = null; }
        sfx('elecHumStop', 'fbp' + (this.mbI | 0), 0.3);
      }
      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt; this._dt = dt;
        if (!this._placed) { this._placed = 1; this.placeAll(true); } // (a group's guardian is moved aside after it is made: multiboss.js)
        const P = Pl(), frac = this.hp / this.maxHp;
        if (this.state !== 'intro' && this.state !== 'shift') {
          if (this.phase === 1 && frac <= NUM.p2) this.beginShift(2);
          else if (this.phase === 2 && frac <= NUM.p3) this.beginShift(3);
        }
        this.minions = this.minions.filter((e) => e.alive);
        if (this.graceT > 0) this.graceT -= dt;
        const T = this.T;
        this.mv = 0;
        // (an attack set from outside - tests/bosstest.js - is run at once, whatever it was doing)
        if (this.act && this.state !== 'fight') { this.state = 'fight'; Object.assign(this.look, { eyes: 1, wake: 1, core: 0 }); }
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'stun') this.updStun(dt);
        else if (this.state === 'cool') this.updCool(dt);
        else if (this.act) this.runAct(dt);
        else {
          this.idlePose();
          const dh = this.playerDistH();
          this.face(P.pos, dt, NUM.turn * this.speedK);
          if (dh > NUM.range) { this.stepMove((P.pos.x - this.pos.x) / dh, (P.pos.z - this.pos.z) / dh, NUM.speed * this.speedK, dt); }
          else if (dh < 4.5) { this.stepMove(-(P.pos.x - this.pos.x) / (dh || 1), -(P.pos.z - this.pos.z) / (dh || 1), NUM.speed * 0.6, dt); }
          this.cd -= dt * this.speedK * this.tempo;
          if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
        }
        // a heavy hit jolts the frame back (a burst of damage over a short time: shotgun, explosive)
        const lost = (this._hp0 ?? this.hp) - this.hp; this._hp0 = this.hp;
        this._jolt = Math.max(0, (this._jolt || 0) - dt * 3) + Math.max(0, lost / this.maxHp - 0.002) * 12;
        if (this._jolt > 0.02 && !this._jk) { this._jk = 1; this.A.lean -= Math.min(0.08, this._jolt * 0.5); this.A.twist += (Math.random() - 0.5) * Math.min(0.1, this._jolt); }
        if (this._jolt <= 0.01) this._jk = 0;
        this.updBand(dt); this.updPuddles(dt);
        this.animate(dt, false);
        this.updateHits();
        this.bar();
        void T;
      }
      stepMove(dx, dz, sp, dt) {
        const ox = this.pos.x, oz = this.pos.z;
        this.groundMove(dx, dz, sp, dt, NUM.radius);
        const moved = Math.hypot(this.pos.x - ox, this.pos.z - oz);
        this.mv = moved / Math.max(dt, 1e-4) / NUM.speed;
      }
      idlePose() {
        const T = this.T, br = Math.sin(this.t * 1.1);
        T.crouch = 0.12 + br * 0.05; T.lean = 0.05 + this.mv * 0.08; T.twist = Math.sin(this.t * 0.4) * 0.05; T.roll = 0;
        T.cY = -0.3; T.cP = -0.8; T.cE = -0.5 + br * 0.03; T.aY = 0.25; T.headP = 0; T.aP = -0.35; T.aE = -0.95; T.wrist = 0; T.jaw = 0.15 + br * 0.05; T.hookL = 1.6;
        T.rotor = this.phase >= 3 ? 3.2 : 1.6; T.hatch = 0;
        const lk = this.look; lk.heat = Math.max(0, lk.heat - (this._dt || 0.016) * 0.5); lk.eyes = 1; lk.core = 0; lk.beacon = this.phase >= 2 ? 0.35 : 0; lk.arc = this.phase >= 3 ? 0.6 : this.insul.some((p) => p.alive) ? 0.2 : 0;
      }
      // ---------------------------------------------------------------- the states
      updIntro(dt) {
        const k = (this.introT += dt), T = this.T, lk = this.look;
        // the gauges come on one after another, the alarm, then it gets up
        lk.wake = U.clamp(k / 2.2, 0, 1); lk.eyes = k < 0.6 ? 0 : k < 1.0 ? (Math.random() < 0.5 ? 1 : 0) : 1;
        if (k > 1.0) lk.beacon = 1;
        if (!this._s1 && k > 0.2) { this._s1 = 1; sfx('mech', 'boltBack', 0, 1.6); sfx('plantFoeNet', this.pos.clone().setY(6), 'mWind'); }
        if (!this._s2 && k > 1.0) { this._s2 = 1; sfx('rumble', 1.4, 1.0); Pl().addShake(0.25); FX().smoke(this.pos.clone().setY(6), 18, 2.4, 0xd8d8d0, 2.5, 2.2); }
        if (k > 1.4) { const e = ease((k - 1.4) / 2.2); T.crouch = DORMANT.crouch + (0.12 - DORMANT.crouch) * e; T.lean = DORMANT.lean * (1 - e); T.cP = DORMANT.craneP + (-0.8 - DORMANT.craneP) * e; T.cE = DORMANT.craneE + (-0.5 - DORMANT.craneE) * e; T.hookL = 1.6; T.aP = DORMANT.armP + (-0.35 - DORMANT.armP) * e; T.aE = DORMANT.armE + (-0.95 - DORMANT.armE) * e; T.headP = 0.3 * (1 - e); T.rotor = 1.6 * e; }
        if (!this._s3 && k > 3.4) { this._s3 = 1; sfx('monster', this.pos.clone().setY(8), 'roar', 0.32, 1.4); sfx('plantFoeNet', this.pos.clone().setY(6), 'mRing'); Pl().addShake(0.6); FX().smoke(this.pos.clone().add(V(0, 9, -1.2)), 14, 1.6, 0x2a2622, 3, 2); G.ui.banner && G.ui.banner(this.def.name, '— 止まっていた発電機が動き出した —', true); }
        if (k > 4.6) { this.state = 'fight'; this.cd = 1.0; lk.beacon = 0; }
      }
      beginShift(n) {
        this.phase = n; this.state = 'shift'; this.shiftT = 0; this.endAct(true);
        this.speedK = n >= 3 ? 1.22 : 1.08;
        sfx('monster', this.pos.clone().setY(8), 'roar', 0.3, 1.3); Pl().addShake(0.5);
        if (n === 2) G.ui.toast('⚠ 冷却水があふれた — 水たまりは雷を通す', 'warn');
        else G.ui.toast('💥 外殻が吹き飛んだ — 巻き線がむき出しだ', 'warn');
      }
      updShift(dt) {
        const k = (this.shiftT += dt), T = this.T, lk = this.look;
        T.crouch = 0.9; T.lean = 0.3 + Math.sin(k * 9) * 0.03; T.twist = Math.sin(k * 7) * 0.05; T.cP = -0.2; T.cE = -1.4; T.aP = -0.1; T.aE = -1.3; T.jaw = 0.8; T.rotor = 5;
        lk.beacon = 1; lk.eyes = Math.random() < 0.3 ? 0.2 : 1.4; lk.heat = Math.min(1, k * 0.6);
        if (Math.random() < dt * 6) FX().sparks(this.partW(this.J.spine, 0, 2.05 + U.rand(-1.5, 1.5), U.rand(-1.5, 1.5)), null, 6, 0xffd8a8, 7);
        if (this.phase === 2 && !this._p2 && k > 0.9) {
          this._p2 = 1;
          for (const s of [-1, 1]) FX().smoke(this.partW(this.J.spine, s * 1.9, 1.2, 0), 20, 1.8, 0xe0e4e8, 3, 2.4);
          sfx('plantFoeNet', this.pos.clone().setY(3), 'mDie');
          this.spawnPuddles(4);
        }
        if (this.phase === 3 && !this._p3 && k > 1.2) {
          this._p3 = 1;
          for (const pj of this.J.panels) { pj.visible = false; const p = this.partW(this.J.spine, Math.sin(pj.userData.a) * 2, 2.05 + Math.cos(pj.userData.a) * 2, 0); FX().explosion(p, 2.2, 0xffa050, { decal: false }); FX().debris(p, this.J.M.paint, 10, 0.5, 12); }
          sfx('explosion', this.pos, 1.6); Pl().addShake(0.9); FX().flash(this.pos.clone().setY(7), 0xffc080, 120, 0.3, 30);
        }
        if (k > 2.8) { this.state = 'fight'; this.cd = 0.6; this.recover(0.6); }
      }
      insulBroken(i) {
        const bu = this.J.bush[i], tip = bu.tip.getWorldPosition(V());
        bu.whole.visible = false; bu.broke.visible = true;
        FX().explosion(tip, 1.6, 0x9ac0ff, { decal: false }); FX().sparks(tip, null, 20, 0xcfe0ff, 9); FX().lightning(tip, tip.clone().add(V(U.rand(-2, 2), 3, U.rand(-2, 2))), COL.elec);
        sfx('shieldBreak', tip); sfx('zap', tip);
        if (this.dead || this.state === 'intro') return;
        this.endAct(true);
        this.state = 'stun'; this.stunT = NUM.stun;
        G.ui.toast(`💫 ${this.def.name}の碍子が砕けた！ 好機だ`, 'good');
      }
      updStun(dt) {
        const T = this.T, lk = this.look;
        this.stunT -= dt;
        T.crouch = 1.5; T.lean = 0.42; T.twist = 0.12; T.roll = 0.08; T.cP = 0.15; T.cE = -1.0; T.aP = 0.2; T.aE = -0.6; T.jaw = 0.9; T.rotor = 0.3; T.headP = 0.4;
        lk.eyes = Math.random() < 0.4 ? 0.1 : 0.7; lk.arc = 0;
        if (Math.random() < dt * 5) { const bu = U.pick(this.J.bush); FX().sparks(bu.j.getWorldPosition(V()).add(V(0, 0.4, 0)), null, 5, 0xcfe0ff, 6); }
        if (this.stunT <= 0) { this.state = 'fight'; this.recover(1.2); T.headP = 0; }
      }
      updCool(dt) {
        const T = this.T, lk = this.look, a = this.coolT -= dt;
        T.crouch = 1.0; T.lean = 0.3; T.twist = 0; T.cP = 0.05; T.cE = -1.1; T.aP = 0.1; T.aE = -0.9; T.jaw = 0.6; T.rotor = 0.2; T.headP = 0.35;
        lk.heat = Math.max(0, lk.heat - dt * 0.25); lk.core = 1; lk.eyes = 0.35; lk.beacon = 0.6;
        if (Math.random() < dt * 7) FX().smoke(this.partW(this.J.spine, U.rand(-1.5, 1.5), 3.9, U.rand(-1.2, 1.2)), 2, 1.2, 0xe8ecef, 3, 1.6);
        if (Math.random() < dt * 3) FX().sparks(this.partW(this.J.spine, U.rand(-0.8, 0.8), 2.05 + U.rand(-0.8, 0.8), 1.5), null, 3, 0xffb060, 4);
        if (a <= 0) { this.state = 'fight'; lk.core = 0; this.recover(0.5); T.headP = 0; }
      }
      // ---------------------------------------------------------------- choosing
      choose(dh) {
        const rank = BS.diffRank ? BS.diffRank() : 1, free = !BS.bigFree || BS.bigFree(this);
        const list = BS.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || a.k === 'swipe')
          && !(a.k === 'dispatch' && (this.minions.length >= (a.cap || 2) || this.t - (this.lastAt.dispatch || -99) < 28))
          && !(a.k === 'overload' && this.t - (this.lastAt.overload || -99) < 16) && !(a.diff && a.diff > rank)), dh);
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.k === this.lastK ? 0.25 : 1) * (a.heavy && BS.heavyMul ? BS.heavyMul() : 1);
        let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0];
        for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.startAct(pick);
      }
      startAct(spec) {
        this.act = Object.assign({ t: 0, step: 0 }, spec); this.lastK = spec.k; this.lastAt[spec.k] = this.t;
      }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      endAct(quiet) {
        const a = this.act; this.act = null;
        // (cut short: its own warnings still filling go too, and the cable it had taken up falls out of the grab)
        if (a && quiet) { BS.callOff(this); if (this.cableHold && this.cableHold.mode === 'carry') this.cableHold = null; }
        if (this.grab.mode !== 'dock' && this.grab.mode !== 'reel') this.grab.mode = 'reel';
        if (this.grab.held) this.grab.held = null;
        if (this.hookMode !== 'hang') this.hookMode = 'hang';
        this.hookAim = null;
        this.jumpY = 0;
        // (called off in the air: its feet on the floor again, or they never step after it)
        if (this.feet.some((f) => f.lift)) { for (const f of this.feet) f.lift = 0; this.placeAll(true); }
        this.look.core = this.state === 'cool' ? 1 : 0;
        if (!quiet) this.cd = NUM.cd[Math.min(2, this.phase - 1)];
      }
      // `end` as the other guardians have it (multiboss.js calls it on a group's guardian that must wait)
      end(cd) { this.endAct(true); this.cd = cd ?? NUM.cd[Math.min(2, this.phase - 1)]; }
      runAct(dt) {
        const a = this.act, rate = this.atkRate();
        G.fx.teleK = rate;
        let done = false;
        try { a.t += dt * rate; done = this['a_' + a.k] ? this['a_' + a.k](a, dt * rate, dt) : true; } finally { G.fx.teleK = 1; }
        if (done && this.act === a) this.endAct(false);
      }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src || 'melee', pos, elem); }
      fwd(o) { return (o || T0).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      partW(j, x, y, z) { j.updateWorldMatrix(true, false); return V(x, y, z).applyMatrix4(j.matrixWorld); }

      // ---------------------------------------------------------------- the attacks
      // sweep: the jib swung low across the front, the hook flung out on its falls (jump it, or be out of its reach)
      a_swipe(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, fy = this.swingY(a, W); // (fy: the floor the hook goes over, theirs: the falls taken in by it; bosses.js)
        if (a.t < W) {
          this.face(P.pos, rdt, 2.4);
          const e = ease(a.t / W);
          T.twist = -0.45 * e; T.lean = -0.08 * e; T.cY = -0.3 + (-1.25 + 0.3) * e; T.cP = -0.8 - 0.2 * e; T.cE = -0.5; T.hookL = 1.6 + (1.4 - fy) * e; T.crouch = 0.35 * e;
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, (W - a.t), COL.phys, [this.yaw, 1.4]); sfx('plantFoeNet', this.pos.clone().setY(5), 'mWind'); sfx('whoosh', 0.6, 0.4); } else G.fx.teleMove(a.tc, this.pos.clone().setY(0), this.yaw); // (the sector the hook goes through, turning with it)
          return false;
        }
        const s = (a.t - W) / 0.55;
        if (s <= 1) {
          const e = ease(s);
          this.hookLow = fy; T.twist = -0.45 + 0.95 * e; T.cY = -1.25 + 2.25 * e; T.cP = -1.0; T.cE = -0.5; T.hookL = 3.0 - fy; T.crouch = 0.35 - 0.2 * e; T.lean = 0.1;
          if (!a.sw) { a.sw = 1; sfx('whoosh', 0.9, 1.0); sfx('chain', 0.5, 0.6); }
          // the hook is what hits: near it and low enough
          const h = this.hookP.clone(), lo = h.clone().setY(h.y - (this.hookDn || 0) - HOOK_H * 0.88); // (where it is drawn: updHook)
          this.each(a, a.n || 1, { hitP: false, _sw: null }, () => { if (!a.hitP && this.swung(a, lo, lo, 1.9) && this.swept(a, Math.min(h.y - HOOK_H + 0.3 - fy, 0.7))) {   // (jumped, however high the falls have swung it)
            a.hitP = true; this.hit(a.dmg, 'melee', h.clone(), null);
            const tg = T1.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize(); const side = T2.set(tg.z, 0, -tg.x).multiplyScalar(a.dir || 1);
            P.vel.addScaledVector(side, 9).addScaledVector(tg, 6); P.vel.y = Math.max(P.vel.y, 4); FX().sparks(T4.copy(h).setY(fy + 0.5).clone(), null, 10, 0xffd8a8, 8); sfx('impact', h.clone(), 'metal');
          } });
          if (Math.random() < 0.5) FX().dust(V(h.x, fy + 0.1, h.z), YV, 0x6a5a48, 2);
          return false;
        }
        if (a.combo > 1 && (a.n || 1) < a.combo) { a.n = (a.n || 1) + 1; a.t = W * 0.45; a.tc = null; a.hitP = false; a.sw = 0; a._sw = null; return false; }
        T.twist = damp(T.twist, 0, 4, rdt);
        return a.t > W + 0.55 + a.rec;
      }
      // hook drop: the jib swung over you, the hook let fall onto the circle, a shock along the floor from it
      // (it is let go at W + 0.15 and falls in real time, about 0.31 s: the circle is full as it lands)
      a_hook(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind;
        if (!a.c) { a.c = this.clampReach(P.pos.clone().setY(0)); a.c.y = this.landY(a.c); this.hookAim = a.c; a.tc = this.mark(a.c.clone(), a.r, W + 0.15 + 0.31 * this.atkRate(), COL.phys, 2.6); sfx('chain', 0.8, 0.7); sfx('plantFoeNet', this.pos.clone().setY(6), 'mMove'); }
        if (a.t < W + 0.15) {
          this.faceOff(a.c, rdt, 3, 0.35); this.aimCrane(a.c, 7.6); T.hookL = 1.0; T.crouch = 0.2; T.lean = -0.05;
          return false;
        }
        if (!a.drop) { a.drop = 1; this.hookMode = 'free'; this.hookV.set(0, -8, 0); a.S = {}; sfx('chain', 0.6, 1.0); }
        if (this.hookMode === 'free') {
          this.aimCrane(a.c, 7.6);
          const on = () => { this.hit(a.dmg, 'aoe', a.c.clone(), null); const kd = T1.copy(P.pos).sub(a.c).setY(0).normalize(); P.vel.addScaledVector(kd, 10); P.vel.y = Math.max(P.vel.y, 5); };
          if (this.hookP.y > a.c.y + HOOK_H + 0.05) this.downOn(a.S, a.c, 1.8, this.hookP.y - HOOK_H, { up: 2.6, arc: true }, on); // (and whoever it comes down by)
          else {
            this.hookMode = 'pin'; this.hookPin.copy(this.hookP).setY(a.c.y + HOOK_H + 0.05); a.hitT = a.t;
            const c = a.c; FX().explosion(V(c.x, c.y + 0.4, c.z), 2.4, 0xffa060, { decal: false, noRing: true }); VX().nova(c.clone().setY(0), 9, 0.55 / this.atkRate(), { style: 'shock', dome: false, ground: 0xffc080, lin: true, hw: 0.8 });
            FX().dust(c, YV, 0x7a6a50, 18); FX().sparks(V(c.x, c.y + 0.5, c.z), null, 16, 0xffd8a8, 9); sfx('impact', c.clone(), 'metal'); sfx('stoneGrind', c.clone(), 0.6); Pl().addShake(Math.max(0.15, 0.7 - hd(P.pos, c) * 0.03));
            this.area(() => { if (!a.S.air && hd(P.pos, c) < a.r && this.felt(c, a.r, 2.6)) { on(); a.hitP = true; } }, a, 0, { hitP: false, ring: 0 }, undefined, a.S, { air: false });
            if (this.phase >= 3) { const [q, r] = BS.poolAt(c, 2.6); C().zone(q, r, 2.6, 'shock', NUM.dmg.puddle * this.dmgScale, { enemy: true, elem: 'volt', interval: 0.4, flat: true }); }
          }
          return a.t > W + 2.5;
        }
        // the ring of the blow along the floor (jump it)
        const s = a.t - a.hitT, rf = 9 * Math.min(1, s / 0.55);
        if (s < 0.6) this.area(() => { const d = hd(P.pos, a.c); if (!a.ring && !a.hitP && d > a.r && Math.abs(d - rf) < 0.8 && this.over() < 0.6) { a.ring = 1; this.hit(NUM.dmg.hookRing, 'aoe', a.c.clone(), null); P.vel.y = Math.max(P.vel.y, 3); } }, a, 0, { hitP: false, ring: 0 }, 0.6);
        if (s > 1.0) { this.hookMode = 'hang'; T.hookL = 2.4; }
        if (Math.random() < 0.3 && s < 1.0) FX().sparks(this.hookP.clone(), null, 2, 0xffd8a8, 4);
        return s > 1.8;
      }
      // the grab on its chain: shot along the line, a catch drags you in (then a stomp); a miss sticks where it hits and is wound back
      a_claw(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, g = this.grab, J = this.J;
        const wr = J.arm.wrist.getWorldPosition(T3);
        if (a.t < W) {
          // (it follows you until the last 0.7 s, then the line is drawn and the aim holds; the hoist strains against its chain as it does)
          if (!a.tl || !a.aim) a.aim = P.chestPos().add(T0.copy(P.vel).setY(0).multiplyScalar(0.25));
          this.face(a.aim, rdt, 3.5);
          const q = a.tl ? ease(Math.min(1, (a.t - W + 0.7) / 0.7)) : 0;
          this.aimArm(a.aim); T.jaw = 1; T.crouch = 0.25 + 0.3 * q; T.lean = 0.05 - 0.13 * q; T.twist = -0.15 - 0.2 * q;
          const o = this.pos.clone().setY(0.05), e = o.clone().add(T1.copy(a.aim).sub(o).setY(0).normalize().multiplyScalar(28));
          if (!a.tl && a.t >= W - 0.7) { a.tl = G.fx.teleLine(o, e, 2.8, (W - a.t), COL.phys); a.tele = [a.tl]; sfx('plantFoeNet', wr.clone(), 'mCharge'); }
          return false;
        }
        if (!a.shot) { a.shot = 1; g.mode = 'fly'; g.p.copy(wr); g.dir.copy(a.aim).sub(wr).normalize(); g.v.copy(g.dir).multiplyScalar(44); g.flown = 0; sfx('chain', 0.6, 1.1); sfx('whoosh', 0.5, 0.8); T.jaw = 1; }
        if (g.mode === 'fly') {
          const step = 44 * rdt, hit = G.world.raycast(g.p, g.dir, step + 0.6);
          g.p.addScaledVector(g.dir, step); g.flown += step;
          if (!g.held && P.chestPos().distanceTo(g.p) < 1.6 && !P.dead) {
            g.held = true; g.mode = 'grab'; this.hit(a.dmg, 'melee', g.p.clone(), null); sfx('chain', 0.6, 0.9); Pl().addShake(0.35); P.dragT = 0.3; G.ui.toastSmall('⛓ 掴まれた！'); a.reelT = 2.2;
          } else if (hit || g.flown > 30 || g.p.y < 0.4) {
            g.mode = 'pin'; a.pinT = 0.7; if (hit) g.p.addScaledVector(g.dir, -(step + 0.6 - hit.t)); g.p.y = Math.max(g.p.y, 0.4);
            FX().sparks(g.p.clone(), null, 12, 0xffd8a8, 8); FX().dust(g.p.clone(), YV, 0x6a5a48, 6); sfx('impact', g.p.clone(), 'metal');
          }
          T.jaw = 1; return false;
        }
        if (g.mode === 'grab') {
          T.jaw = 0.05; a.reelT -= rdt;
          const to = T1.copy(this.pos).sub(P.pos).setY(0), l = to.length();
          if (l > NUM.radius + 2.6 && a.reelT > 0) { P.vel.x = to.x / l * 24; P.vel.z = to.z / l * 24; P.vel.y = Math.max(P.vel.y, 2); P.dragT = 0.15; g.p.copy(P.chestPos()); return false; }
          P.vel.x *= 0.2; P.vel.z *= 0.2; g.held = false; g.mode = 'reel';
          const nx = ATTACKS.find((x) => x.k === 'stomp'); this.act = null; this.startAct(Object.assign({}, nx, { followup: true })); return false;
        }
        if (g.mode === 'pin') { a.pinT -= rdt; T.jaw = 0.4; if (a.pinT <= 0) { g.mode = 'reel'; sfx('chain', 1.0, 0.7); } return false; }
        // wound back: the arm is busy until it docks
        T.jaw = 0.3;
        return g.mode === 'dock' && a.t > W + 0.3;
      }
      // discharge: the bushings flare and bolts come down onto circles about you (one into a puddle, if there is one near)
      a_discharge(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, lk = this.look;
        if (!a.pts) {
          const alive = this.insul.filter((p) => p.alive).length, n = Math.min(6, 2 + alive + (this.phase >= 3 ? 1 : 0));
          a.pts = []; a.n = n; sfx('plantFoeNet', this.pos.clone().setY(8), 'mRingW');
        }
        lk.arc = 1; T.lean = -0.18; T.crouch = 0.35; T.cP = -0.9; T.cY = -0.6; T.aP = -0.9; T.aY = 0.5; T.headP = -0.25; T.jaw = 1;
        if (Math.random() < rdt * 10) { const bu = this.liveBush(); if (bu) FX().sparks(bu.tip.getWorldPosition(V()), null, 3, 0xcfe0ff, 5); }
        if (a.t < W) { this.face(P.pos, rdt, 2); return false; }
        const gap = 0.42, warn = 1.05;
        while (a.pts.length < a.n && a.t >= W + a.pts.length * gap) {
          const i = a.pts.length; let c;
          const pd = i === 1 ? this.puddleNear(P.pos, 16) : null;
          if (i === 0) c = P.pos.clone(); else if (pd) c = pd.c.clone(); else if (i === 2) c = P.pos.clone().addScaledVector(T0.copy(P.vel).setY(0), 0.9); else c = P.pos.clone().add(V(U.rand(-6, 6), 0, U.rand(-6, 6)));
          this.arenaClamp(c); c.y = 0; c.y = this.landY(c);
          a.pts.push({ c, at: W + i * gap + warn, done: false, pd, tc: this.mark(c.clone(), 3, warn, COL.elec, 3) });
          sfx('elecSnap', c.clone().setY(c.y + 0.3), 'warn');
        }
        for (const p of a.pts) if (!p.done && a.t >= p.at) {
          p.done = true;
          const bu = this.liveBush(), from = bu ? bu.tip.getWorldPosition(V()) : this.J.head.localToWorld(V(0.75, 2.6, -0.55));
          FX().lightning(from, p.c.clone().setY(p.c.y + 0.15), this.J.v.arc); FX().ring(p.c.clone(), 3, COL.elec, 0.3); VX().nova(p.c.clone(), 3, 0.12, { style: 'shock', dome: false, ground: COL.elec, clip: p.c.y > 0.2 ? BS.topBox(p.c.x, p.c.y, p.c.z) : null });
          sfx('zap', p.c.clone()); if (Math.random() < 0.4) sfx('thunder', 0);
          this.area(() => { if (hd(P.pos, p.c) < 3 && this.felt(p.c, 3, 3)) this.hit(a.dmg, 'aoe', p.c.clone(), 'volt'); });
          const pd = this.puddleAt(p.c); if (pd) this.liveP(pd, 3.0);
        }
        return a.pts.length >= a.n && a.pts.every((p) => p.done) && a.t > a.pts[a.pts.length - 1].at + 0.5;
      }
      // the cable: the grab takes the trailing cable's end and lays it down along a line in front; it stays live for a while
      a_cable(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind;
        if (!a.tl) {
          const f = T1.copy(P.pos).sub(this.pos).setY(0).normalize(), o = this.pos.clone().addScaledVector(f, 3.2).setY(0), e = this.pos.clone().addScaledVector(f, 3.2 + a.len).setY(0);
          a.l0 = o; a.l1 = e; a.tl = G.fx.teleLine(o, e, a.wid, W, COL.elec); a.tele = [a.tl]; sfx('plantFoeNet', this.pos.clone().setY(4), 'mWind');
        }
        if (a.t < W) this.face(a.l1, rdt, 2.6);
        const k = U.clamp(a.t / W, 0, 1);
        if (a.t < W) {
          // the arm swings back and down to the cable's end, then up and over
          if (k < 0.45) { T.aY = 0.9; T.aP = 0.7; T.aE = -0.3; T.twist = 0.35; T.lean = -0.1; T.jaw = 1 - k * 2; }
          else { const e = ease((k - 0.45) / 0.55); T.aY = 0.9 - 0.9 * e; T.aP = 0.7 - 2.9 * e; T.aE = -0.3 - 0.4 * e; T.twist = 0.35 - 0.5 * e; T.lean = -0.1 - 0.1 * e; T.jaw = 0.05; }
          if (k > 0.4) this.cableHold = { mode: 'carry', w: Math.min(1, (k - 0.4) * 3) };
          return false;
        }
        if (!a.done) {
          a.done = 1; T.aP = -1.0; T.aE = -1.2; T.twist = -0.1; T.lean = 0.22; T.crouch = 0.4;
          this.cableHold = { mode: 'lay', a: a.l0.clone(), b: a.l1.clone(), w: 1 };
          this.area(() => { const dd = segDist(P.pos.x, P.pos.z, a.l0, a.l1);
          if (dd < a.wid / 2 + 0.4 && this.over() < 1.4) { this.hit(a.dmg, 'aoe', a.l0.clone().lerp(a.l1, 0.5), 'volt'); const n = T2.set(a.l1.z - a.l0.z, 0, a.l0.x - a.l1.x).normalize(); const sd = (P.pos.x - a.l0.x) * n.x + (P.pos.z - a.l0.z) * n.z > 0 ? 1 : -1; P.vel.addScaledVector(n, 9 * sd); P.vel.y = Math.max(P.vel.y, 4); } });
          for (let i = 1; i <= 5; i++) { const p = a.l0.clone().lerp(a.l1, i / 5.5); FX().dust(p, YV, 0x6a5a48, 5); FX().sparks(p.clone().setY(0.3), null, 5, 0xcfe0ff, 6); }
          FX().lightning(a.l0.clone().setY(0.3), a.l1.clone().setY(0.3), this.J.v.arc);
          sfx('impact', a.l0.clone().lerp(a.l1, 0.5), 'metal'); sfx('zap', a.l0.clone().lerp(a.l1, 0.5)); Pl().addShake(0.4);
          this.band = { a: a.l0.clone(), b: a.l1.clone(), t: a.live, zones: [] };
          const n = Math.max(2, Math.round(a.len / 2.2));
          for (let i = 0; i <= n; i++) this.band.zones.push(C().zone(a.l0.clone().lerp(a.l1, i / n).setY(0), 1.35, a.live, 'shock', NUM.dmg.band * this.dmgScale, { enemy: true, elem: 'volt', interval: 0.35, flat: true }));
        }
        T.jaw = a.t > W + 0.5 ? 0.6 : 0.05;
        return a.t > W + 1.0;
      }
      // stomp: down on its haunches, up, and both feet onto the floor; the shock runs out over the floor (jump it)
      a_stomp(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind + (a.followup ? 0.3 : 0);
        if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, (W + 0.3), COL.phys); sfx('plantFoeNet', this.pos.clone().setY(3), 'mCharge'); }
        if (a.t < W) { const e = ease(a.t / W); T.crouch = 0.3 + 1.2 * e; T.lean = 0.1 + 0.15 * e; T.cP = -0.9 * e - 0.4; T.aP = -0.9 * e - 0.3; T.cE = -0.3; T.aE = -0.4; this.face(P.pos, rdt, 1.5); return false; }
        const s = a.t - W;
        if (a.arc === undefined) a.arc = BS.arcOf(this, this.pos, this.pos, 1.6);
        if (s < 0.3) { this.jumpY = Math.sin(s / 0.3 * Math.PI) * a.arc; T.crouch = 0.1; T.lean = -0.05; return false; }
        if (!a.land) {
          a.land = 1; this.jumpY = 0; T.crouch = 1.3; T.lean = 0.28; a.lt = a.t;
          const c = this.pos.clone().setY(0); VX().nova(c, a.r, 0.4 / this.atkRate(), { style: 'shock', dome: false, ground: 0xffc080, lin: true, hw: 1.2 }); VX().quake && VX().quake(c, a.r, this.fwd(T1).clone());
          FX().dust(c, YV, 0x7a6a50, 22); sfx('impact', c.clone(), 'metal'); sfx('stoneGrind', c.clone(), 0.8); sfx('rumble', 0.8, 1.0); Pl().addShake(Math.max(0.2, 0.9 - this.playerDistH() * 0.05));
          for (const f of this.feet) FX().sparks(f.p.clone().setY(0.2), null, 6, 0xffd8a8, 6);
        }
        const rf = a.r * Math.min(1, (a.t - a.lt) / 0.4);
        if (a.t - a.lt < 0.45) this.area(() => { const d = this.playerDistH(); if (!a.hitP && d < a.r && Math.abs(d - rf) < 1.2 && this.over() < 0.6) { a.hitP = true; this.hit(a.dmg, 'aoe', this.pos.clone(), null); const kd = T1.copy(P.pos).sub(this.pos).setY(0).normalize(); P.vel.addScaledVector(kd, 10); P.vel.y = Math.max(P.vel.y, 5); } }, a, 0, { hitP: false }, 0.6);
        if (a.t - a.lt > 0.35) { T.crouch = 0.4; T.lean = 0.1; }
        return a.t - a.lt > 0.4 + a.rec;
      }
      // the jump: the rams loaded, the whole machine thrown onto where you stood
      a_leap(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind;
        if (a.t < W) {
          this.face(P.pos, rdt, 3); const e = ease(a.t / W); T.crouch = 0.2 + 1.5 * e; T.lean = 0.25 * e; T.cP = 0.2; T.cE = -1.3; T.aP = 0.2; T.aE = -1.2;
          if (!a.sw) { a.sw = 1; sfx('plantFoeNet', this.pos.clone().setY(3), 'mCharge'); sfx('mech', 'boltBack', 0, 1.4); }
          return false;
        }
        if (!a.c) { a.c = this.solid(this.arenaClamp(P.pos.clone().setY(0)), this.S.radius); a.from = this.pos.clone(); a.arc = BS.arcOf(this, a.from, a.c, a.height); a.tc = G.fx.telegraph(a.c.clone(), a.r, a.air + 0.05, COL.phys); FX().dust(this.pos.clone(), YV, 0x7a6a50, 14); sfx('whoosh', 1.0, 1.0); }
        const f = Math.min(1, (a.t - W) / a.air);
        if (f < 1) {
          this.pos.lerpVectors(a.from, a.c, ease(f)); this.pos.y = 0; this.jumpY = Math.sin(f * Math.PI) * a.arc; T.crouch = 0.1 + Math.abs(f - 0.5) * 0.8; T.lean = -0.1 + f * 0.3;
          for (const ft of this.feet) { ft.sw = false; ft.lift = 1; }
          return false;
        }
        if (!a.land) {
          a.land = 1; this.jumpY = 0; T.crouch = 1.6; T.lean = 0.35; a.lt = a.t; for (const ft of this.feet) ft.lift = 0; this.placeAll(true);
          const c = a.c; FX().explosion(V(c.x, 0.4, c.z), 3.2, 0xffa060, { decal: false, noRing: true }); VX().nova(c.clone(), a.r, 0.18, { style: 'shock', dome: false, ground: 0xffc080 }); FX().debris(V(c.x, 0.4, c.z), this.J.M.cast, 10, 0.3, 9);
          sfx('explosion', c, 1.6); sfx('impact', c.clone(), 'metal'); Pl().addShake(0.9);
          this.area(() => { if (this.playerDistH() < a.r && P.pos.y < 2.3) { this.hit(a.dmg, 'aoe', c.clone(), null); const kd = T1.copy(P.pos).sub(c).setY(0).normalize(); P.vel.addScaledVector(kd, 12); P.vel.y = Math.max(P.vel.y, 6); } });
        }
        if (a.t - a.lt > 0.5) T.crouch = 0.6;
        return a.t - a.lt > a.rec;
      }
      // the turbine: the rotor spun up draws you in by gusts (the rotor takes more), then the exhaust is let go in a cone in front
      a_turbine(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, lk = this.look, SU = 2.4, PRE = 1.3, FAN = 0.4;
        T.lean = 0.12; T.crouch = 0.45; T.cY = -0.6; T.cP = -0.2; T.aY = 0.6; T.aP = -0.2; T.headP = 0.1;
        const mouth = this.partW(this.J.spine, 0, 2.05, 2.2);
        if (a.t < W) { this.face(P.pos, rdt, 2.5); T.rotor = 6; if (!a.sw) { a.sw = 1; sfx('plantFoeNet', mouth.clone(), 'mRun'); } return false; }
        const s = a.t - W;
        if (s < SU) {
          a.suck = true; T.rotor = 14; this.face(P.pos, rdt, 0.7);
          const to = T1.copy(this.pos).sub(P.pos).setY(0), d = to.length(); to.normalize();
          const inFront = -to.x * Math.sin(this.yaw) - to.z * Math.cos(this.yaw) > 0.15;
          a.gust = (a.gust || 0) - rdt;
          if (a.gust <= 0) {
            a.gust = 0.22;
            if (inFront && d < 26 && d > NUM.radius + 1.5 && G.world.los(mouth, P.chestPos())) { const k = 1.4 + 2.6 * (1 - d / 26); P.vel.addScaledVector(to, k); P.vel.y = Math.max(P.vel.y, 0.6); }
            for (let i = 0; i < 2; i++) { const p = mouth.clone().add(V(U.rand(-6, 6), U.rand(-2, 2), 0)).addScaledVector(this.fwd(T2), U.rand(5, 14)); p.y = Math.max(0.3, p.y - 1.5); FX().dust(p, T3.copy(mouth).sub(p).normalize(), 0x8a7a68, 3); }
          }
          return false;
        }
        a.suck = false;
        if (s < SU + PRE) {
          const q = ease((s - SU) / PRE); T.rotor = 6 + 16 * q; T.crouch = 0.45 + 0.35 * q; T.lean = 0.12 - 0.14 * q; lk.heat = Math.max(lk.heat, 0.35 + 0.5 * q);   // (the fan turned round and run up, the mouth glowing hotter, till it lets go)
          if (!a.h2 && s > SU + PRE * 0.5) { a.h2 = 1; sfx('hiss', mouth.clone(), 1.0); sfx('plantFoeNet', mouth.clone(), 'mCharge'); }
          if (!a.tele) { const f = this.fwd(T2); a.tele = [G.fx.telegraph(this.pos.clone().setY(0), a.r, PRE, COL.heat, [Math.atan2(f.x, f.z), FAN])]; sfx('hiss', mouth.clone(), 0.8); }
          return false;
        }
        if (!a.blast) {
          a.blast = 1; T.rotor = 2; lk.heat = 0.2;
          const f = this.fwd(T2).clone(), c = this.pos.clone().addScaledVector(f, 2.2).setY(0);
          VX().fan(c, f, a.r, FAN, 0.3, { col: 0xffb070 });
          for (let i = 0; i < 6; i++) FX().smoke(mouth.clone().addScaledVector(f, 2 + i * 2.2).add(V(U.rand(-1, 1) * i * 0.4, U.rand(-0.5, 0.5), 0)), 4, 1.6 + i * 0.3, 0xc8c4bc, 1.2, 1.4);
          sfx('explosion', mouth, 0.9); sfx('whoosh', 1.2, 1.2); Pl().addShake(0.4);
          this.area(() => { const to = T1.copy(P.pos).sub(this.pos).setY(0), d = to.length(); to.normalize();
          if (d < a.r && to.dot(f) > Math.cos(FAN) && P.pos.y < 4.8 && G.world.los(mouth, P.chestPos())) { this.hit(a.dmg, 'aoe', mouth.clone(), 'fire'); P.vel.addScaledVector(to, 16); P.vel.y = Math.max(P.vel.y, 5); } });
        }
        return s > SU + PRE + a.rec;
      }
      // overload: the casing heats white, rings of current run out over the floor (jump them; the puddles take it), then it must cool
      a_overload(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, lk = this.look;
        T.crouch = 0.5; T.lean = -0.12; T.cY = -0.9; T.cP = -0.6; T.cE = -0.4; T.aY = 0.9; T.aP = -0.6; T.aE = -0.4; T.jaw = 1; T.rotor = 8; T.headP = -0.2;
        lk.beacon = 1; lk.arc = 1; lk.eyes = 1.5; lk.heat = Math.min(1, a.t / W);
        if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, W, COL.elec); sfx('plantFoeNet', this.pos.clone().setY(6), 'mRingW'); sfx('monster', this.pos.clone().setY(8), 'roar', 0.3, 1.0); }
        if (Math.random() < rdt * 8) FX().sparks(this.partW(this.J.spine, U.rand(-1.8, 1.8), 2.05 + U.rand(-1.8, 1.8), U.rand(-1.4, 1.4)), null, 3, 0xffe0b0, 6);
        if (a.t < W) return false;
        const gap = 0.95, n = this.phase >= 3 ? 4 : 3;
        a.rings = a.rings || [];
        while (a.rings.length < n && a.t >= W + a.rings.length * gap) {
          const c = this.pos.clone().setY(0); a.rings.push({ c, t0: a.t, hit: false });
          VX().nova(c, a.r, 0.7 / this.atkRate(), { style: 'shock', dome: false, ground: COL.elec, lin: true, hw: 0.9 }); FX().ring(c, 5, COL.elec, 0.3); sfx('zap', this.pos.clone().setY(2)); sfx('plantFoeNet', this.pos.clone().setY(3), 'mRing'); Pl().addShake(0.25);
          for (const pd of this.puddles) if (pd.m.visible) this.liveP(pd, 2.4);
          if (a.rings.length < n) G.fx.telegraph(c.clone(), 3.5, gap, COL.elec);
        }
        for (const r of a.rings) {
          const s = a.t - r.t0, rf = a.r * Math.min(1, s / 0.7);
          if (s < 0.75) this.area(() => { const d = hd(P.pos, r.c); if (!r.hit && Math.abs(d - rf) < 0.9 && d < a.r && this.over() < 0.6) { r.hit = true; this.hit(a.dmg, 'aoe', r.c.clone(), 'volt'); P.vel.y = Math.max(P.vel.y, 3); } }, r, 0, { hit: false }, 0.6);
        }
        if (a.t > W + (n - 1) * gap + 0.9) {
          this.act = null; this.state = 'cool'; this.coolT = a.cool; lk.arc = 0;
          FX().smoke(this.partW(this.J.spine, 0, 4.2, 0), 26, 2.2, 0xeef0f2, 3.5, 2.4); sfx('hiss', this.pos.clone().setY(5), 2.0); sfx('plantFoeNet', this.pos.clone().setY(4), 'mDie');
          G.ui.toastSmall('🔥 冷却中 — 正面の炉心を狙え');
          this.cd = NUM.cd[Math.min(2, this.phase - 1)];
          return false;
        }
        return false;
      }
      // the crawlers: the hatch in the back opens and two inspection crawlers run out
      a_dispatch(a, dt, rdt) {
        const T = this.T, W = a.wind;
        T.crouch = 0.9; T.lean = 0.2; T.hatch = 1;
        if (a.t < W) { if (!a.sw) { a.sw = 1; sfx('mech', 'boltBack', 0, 1.2); sfx('plantFoeNet', this.pos.clone().setY(4), 'mMove'); } return false; }
        if (!a.done) {
          a.done = 1;
          const room = Math.max(0, (a.cap || 2) - this.minions.length), def = G.ENEMY_BY_ID[a.foe];
          for (let i = 0; i < Math.min(a.n || 2, room) && def; i++) {
            const b = this.fwd(T1).clone().multiplyScalar(-1).applyAxisAngle(YV, (i - 0.5) * 1.1), p = this.pos.clone().addScaledVector(b, 4.5); this.arenaClamp(p); p.y = 0;
            const e = G.enemies.spawn(def, Math.max(1, this.level - 1), p, { hpMul: G.Run.bossHpMul(G.game.area || 1), noLoot: true });
            if (!e) continue; e.noLoot = true; e.state = 'chase'; this.minions.push(e);
            FX().smoke(p.clone().setY(0.6), 8, 1.2, 0x3a3632, 0.6, 1.2); FX().sparks(p.clone().setY(0.5), null, 6, 0xffd8a8, 5);
          }
          G.ui.toastSmall(`${this.def.name}が点検機を出した`);
        }
        return a.t > W + 0.9;
      }
      // ---------------------------------------------------------------- the helpers of the attacks
      faceOff(target, dt, rate, off) { const want = Math.atan2(target.x - this.pos.x, target.z - this.pos.z) + off; this.yaw += U.wrapAngle(want - this.yaw) * Math.min(1, dt * rate); }
      arenaClamp(p) { const w = this.world; p.x = U.clamp(p.x, 4, w.W - 4); p.z = U.clamp(p.z, 4, (w.arenaD || w.D) - 4); return p; }
      // p moved onto whole floor (extra's last hall: the nearest spot whose floor stands, out from p in rings)
      solid(p, r) {
        if (this.floorUnder(p.x, p.z, r)) return p;
        for (let d = 2; d <= 30; d += 2) for (let i = 0; i < 12; i++) {
          const a = i / 12 * Math.PI * 2, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
          if (this.floorUnder(x, z, r)) { p.x = x; p.z = z; return p; }
        }
        p.x = this.pos.x; p.z = this.pos.z; return p;
      }
      clampReach(p) { const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz) || 1, R = U.clamp(d, 4.5, 8.2); p.x = this.pos.x + dx / d * R; p.z = this.pos.z + dz / d * R; return this.arenaClamp(p); }
      liveBush() { const L = this.J.bush.filter((b, i) => this.insul[i].alive); return L.length ? L[(this._bi = ((this._bi || 0) + 1)) % L.length] : null; }
      // the crane jib turned and reached so its tip stands over c at height h (in the spine's frame, yaw first)
      aimCrane(c, h) {
        const T = this.T, sp = this.J.spine, sh = this.J.crane.sh; sp.updateWorldMatrix(true, false);
        const loc = sp.worldToLocal(T2.copy(c).setY(h)); loc.x -= sh.position.x; loc.y -= sh.position.y; loc.z -= sh.position.z;
        T.cY = Math.atan2(loc.x, loc.z); const fz = Math.hypot(loc.x, loc.z);
        const [u, l] = ik2(fz, loc.y, UP_L, JIB_L + 0.3, true); T.cP = -u; T.cE = -(l - u); T.twist = U.clamp(T.cY * 0.3, -0.4, 0.4);
      }
      // the arm pointed so the grab looks at p
      aimArm(p) {
        const T = this.T, sp = this.J.spine, sh = this.J.arm.sh; sp.updateWorldMatrix(true, false);
        const loc = sp.worldToLocal(T2.copy(p)); loc.x -= sh.position.x; loc.y -= sh.position.y; loc.z -= sh.position.z;
        T.aY = Math.atan2(loc.x, loc.z); const fz = Math.hypot(loc.x, loc.z), pitch = Math.atan2(fz, -loc.y);
        T.aP = -(pitch - 0.25); T.aE = -0.5; T.wrist = 0;
      }
      puddleNear(p, r) { let best = null, bd = r; for (const pd of this.puddles) { if (!pd.m.visible) continue; const d = hd(p, pd.c); if (d < bd) { bd = d; best = pd; } } return best; }
      puddleAt(p) { for (const pd of this.puddles) if (pd.m.visible && hd(p, pd.c) < pd.r + 1.5) return pd; return null; }
      // ---------------------------------------------------------------- the coolant on the floor and the live band
      spawnPuddles(n) {
        const w = this.world;
        for (let i = 0; i < n && this.puddles.length < 6; i++) {
          let c = null;
          for (let tr = 0; tr < 14; tr++) {
            const an = i / n * Math.PI * 2 + U.rand(-0.5, 0.5), R = U.rand(7, 15), x = U.clamp(this.pos.x + Math.cos(an) * R, 6, w.W - 6), z = U.clamp(this.pos.z + Math.sin(an) * R, 6, (w.arenaD || w.D) - 8);
            if (w.boxFree(x - 2.2, 0.2, z - 2.2, x + 2.2, 2, z + 2.2) && this.floorUnder(x, z, 2.2) && !this.puddles.some((q) => Math.hypot(q.c.x - x, q.c.z - z) < 6)) { c = V(x, 0, z); break; }
          }
          if (!c) continue;
          const r = U.rand(2.2, 3.0);
          const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshStandardMaterial({ color: 0x3a4a50, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.55, depthWrite: false }));
          m.rotation.x = -Math.PI / 2; m.position.set(c.x, 0.03, c.z); m.renderOrder = 2; m.receiveShadow = true;
          const gl = new THREE.Mesh(new THREE.CircleGeometry(r * 1.04, 28), new THREE.MeshBasicMaterial({ color: this.J.v.arc, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
          gl.position.z = 0.01; gl.visible = false; m.add(gl);
          this.own(m);
          FX().smoke(c.clone().setY(0.4), 6, 1.4, 0xe0e4e8, 1, 1.4); FX().dust(c.clone(), YV, 0x8aa0a8, 6);
          this.puddles.push({ c, r, m, gl, live: 0 });
        }
      }
      liveP(pd, t) {
        if (pd.live <= 0) { FX().lightning(pd.c.clone().add(V(-pd.r * 0.7, 0.1, 0)), pd.c.clone().add(V(pd.r * 0.7, 0.1, 0)), this.J.v.arc); sfx('zap', pd.c.clone()); C().zone(pd.c.clone(), pd.r, t, 'shock', NUM.dmg.puddle * this.dmgScale, { enemy: true, elem: 'volt', interval: 0.35 }); }
        pd.live = Math.max(pd.live, t);
      }
      // whole floor under a circle (extra's last hall has holes: bossabyss.js; elsewhere the floor is everywhere)
      floorUnder(x, z, r) {
        const w = this.world; if (!w.tiles || !w.floorBelow) return true;
        for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!(w.floorBelow(x + dx, 3, z + dz) > -1)) return false;
        return true;
      }
      updPuddles(dt) {
        // (one whose floor has fallen away goes with it)
        if (this.world.tiles && (this._pdT = (this._pdT || 0) - dt) <= 0) { this._pdT = 0.4; for (const pd of this.puddles) if (pd.m.visible && !this.floorUnder(pd.c.x, pd.c.z, pd.r * 0.6)) { pd.m.visible = false; pd.live = 0; } }
        for (const pd of this.puddles) {
          if (!pd.m.visible) continue;
          if (pd.live > 0) { pd.live -= dt; pd.gl.visible = pd.live > 0 && (Math.random() < 0.8); if (Math.random() < dt * 8) FX().sparks(pd.c.clone().add(V(U.rand(-pd.r, pd.r) * 0.7, 0.1, U.rand(-pd.r, pd.r) * 0.7)), null, 2, 0xcfe0ff, 4); }
          else pd.gl.visible = false;
        }
      }
      updBand(dt) {
        const b = this.band; if (!b) return;
        b.t -= dt;
        if (b.t <= 0) { this.band = null; if (this.cableHold && this.cableHold.mode === 'lay') this.cableHold = null; return; }
        if (Math.random() < dt * 6) FX().sparks(b.a.clone().lerp(b.b, Math.random()).setY(0.25), null, 2, 0xcfe0ff, 4);
      }
      // ---------------------------------------------------------------- the body in motion
      // the feet: each stays where it was set down; one that falls too far behind steps (the other planted), its sole flat
      placeAll(now) {
        this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true);
        for (const f of this.feet) { f.p.set(f.L.s * HIP_X, 0, 0.35).applyMatrix4(this.root.matrixWorld); f.p.y = 0; f.sw = false; f.t = 1; if (now) f.from.copy(f.p); }
        this.hookP.copy(this.pos).add(V(-4, 1.5, 4)); this.hookV.set(0, 0, 0);
        const back = V(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        this.rope.forEach((r, i) => { r.p.copy(this.pos).addScaledVector(back, 2.5 + i * 0.95); r.p.y = Math.max(0.2, 2.2 - i * 0.6); r.o.copy(r.p); });
      }
      stepFeet(dt) {
        const sp = Math.max(0.6, this.speedK), want = T0;
        for (let i = 0; i < 2; i++) {
          const f = this.feet[i], o = this.feet[1 - i];
          want.set(f.L.s * HIP_X, 0, 0.35).applyMatrix4(this.root.matrixWorld); want.y = 0;
          if (f.sw) {
            f.t += dt * 2.0 * sp; const e = ease(f.t);
            f.p.lerpVectors(f.from, f.to, e); f.p.y = Math.sin(Math.min(1, f.t) * Math.PI) * 0.75;
            if (f.t >= 1) { f.sw = false; f.p.copy(f.to); f.p.y = 0; this.footfall(f); }
          } else if (!o.sw && f.lift === 0) {
            const d = hd(f.p, want);
            if (d > (this.mv > 0.05 ? 1.0 : 0.45) && (d > 2.4 || !this._stepLock || this.t > this._stepLock)) {
              f.sw = true; f.t = 0; f.from.copy(f.p); f.to.copy(want);
              if (this.mv > 0.05) { const dir = T1.copy(want).sub(f.p).setY(0); if (dir.lengthSq() > 1e-4) f.to.addScaledVector(dir.normalize(), 0.7); }
              this._stepLock = this.t + 0.18;
            }
          }
        }
      }
      footfall(f) {
        const P = Pl(), d = hd(P.pos, f.p);
        FX().dust(f.p.clone(), YV, 0x6a5a48, 5);
        if (d < 30) { sfx('impact', f.p.clone(), 'metal'); if (Math.random() < 0.5) sfx('plantFoeNet', f.p.clone(), 'mMove'); P.addShake(Math.max(0, 0.22 - d * 0.008)); }
      }
      animate(dt, held) {
        const T = this.T, A = this.A, J = this.J;
        // the pose eased toward what is wanted (a heavy machine: slow joints, the jib faster when it swings)
        const k1 = 5, k2 = 7;
        A.crouch = damp(A.crouch, T.crouch, k1, dt); A.lean = damp(A.lean, T.lean, k1, dt); A.twist = damp(A.twist, T.twist, k2, dt); A.roll = damp(A.roll, T.roll, k1, dt);
        for (const n of ['cY', 'cP', 'cE']) A[n] = damp(A[n], T[n], this.act && this.act.k === 'swipe' && this.act.t > this.act.wind ? 14 : 6, dt);
        for (const n of ['aY', 'aP', 'aE', 'wrist']) A[n] = damp(A[n], T[n], this.act && this.act.k === 'cable' ? 9 : 6, dt);
        A.jaw = damp(A.jaw, T.jaw, 9, dt); A.hookL = damp(A.hookL, T.hookL, 3, dt); A.rotor = damp(A.rotor, T.rotor, 1.4, dt); A.hatch = damp(A.hatch, T.hatch, 4, dt);
        // the head looks at you
        const P = Pl();
        if (this.state !== 'intro' && !this.dead) { const want = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw - A.twist; T.headY = U.clamp(U.wrapAngle(want), -0.6, 0.6); }
        A.headY = damp(A.headY, T.headY, 4, dt); A.headP = damp(A.headP, T.headP, 4, dt);
        // root and body
        this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.yaw;
        const swing = this.feet.some((f) => f.sw) ? 1 : 0;
        this.bob = damp(this.bob || 0, swing * 0.12, 6, dt);
        J.body.position.y = HIP_Y - A.crouch - this.bob + this.jumpY + Math.sin(this.t * 1.1) * 0.03;
        J.body.rotation.set(A.lean * 0.35, 0, A.roll + (this.feet[0].sw ? -0.03 : this.feet[1].sw ? 0.03 : 0));
        J.spine.rotation.set(A.lean * 0.65, A.twist, 0);
        J.head.rotation.set(A.headP, A.headY, 0);
        J.hatch.rotation.x = -A.hatch * 1.3;
        this.root.updateMatrixWorld(true);
        // the feet, the legs reaching for them
        if (!this.dead && this.state !== 'intro') this.stepFeet(dt);
        for (const f of this.feet) { if (f.lift > 0) { f.p.set(f.L.s * HIP_X, 0, 0.6).applyMatrix4(this.root.matrixWorld); f.p.y = this.jumpY * 0.3 + 0.2; } }
        this.legIK();
        // the arms
        J.crane.sh.rotation.set(A.cP, A.cY, 0.12); J.crane.el.rotation.set(A.cE, 0, 0);
        J.arm.sh.rotation.set(A.aP, A.aY, -0.12); J.arm.el.rotation.set(A.aE, 0, 0); J.arm.wrist.rotation.set(A.wrist, 0, 0);
        this.root.updateMatrixWorld(true);
        this.ram(J.arm.barrel, J.arm.rodJ, J.arm.A, J.arm.B, J.arm.sh, J.arm.el);
        // the rotor (the guests' slerp keeps up with up to ~0.25 of a turn a frame: past that a disc of blur)
        this.rotA += Math.min(A.rotor, 9) * dt; J.rotor.rotation.z = this.rotA % (Math.PI * 2);
        J.blur.visible = A.rotor > 5; J.blur.scale.setScalar(1);
        // the beacon turns while it is on
        this.beaconA += dt * 5 * (this.look.beacon > 0.5 ? 1 : 0); J.beaconSpin.rotation.y = this.beaconA % (Math.PI * 2);
        // the needles jump about
        this.needleT -= dt; if (this.needleT <= 0) { this.needleT = 0.25 + Math.random() * 0.5; for (const n of J.needles) n.userData.w = -0.9 + Math.random() * (1.4 + this.look.heat * 2); }
        for (const n of J.needles) n.rotation.z = damp(n.rotation.z, (n.userData.w || 0) * (this.look.wake > 0 ? 1 : 0) - (this.look.wake > 0 ? 0 : 2.3), 6, dt);
        this.updHook(dt); this.updGrab(dt); this.updCable(dt);
        // the looks on the signal joints
        const lk = this.look;
        J.sig.position.set(U.clamp(lk.heat, 0, 1), U.clamp(lk.eyes, 0, 2), U.clamp(lk.core, 0, 1));
        J.sig2.position.set(lk.beacon, lk.arc, lk.wake);
        void held;
      }
      legIK() {
        const J = this.J;
        J.body.updateWorldMatrix(true, false);
        for (let i = 0; i < 2; i++) {
          const L = J.legs[i], f = this.feet[i];
          const v = J.body.worldToLocal(T1.copy(f.p).setY(f.p.y + ANK)).sub(L.hip.position);
          const roll = Math.atan2(v.x, -v.y), yy = -Math.hypot(v.x, v.y);
          const [p1, p2] = ik2(v.z, yy, L1, L2, true);
          L.hip.rotation.set(-p1, 0, roll); L.knee.rotation.x = p1 - p2;
          L.ank.rotation.set(p2 - J.body.rotation.x + (f.sw ? -0.25 * Math.sin(f.t * Math.PI) : 0), 0, -roll - J.body.rotation.z);
          this.ram(L.barrel, L.rodJ, L.A, L.B, L.hip, L.knee);
        }
      }
      // a ram's two halves turned to each other: the barrel (on joint ja at a) toward the rod's foot (on joint jb at b), and back
      ram(barrel, rodJ, a, b, ja, jb) {
        ja.updateWorldMatrix(true, false); jb.updateWorldMatrix(true, false);
        const bw = jb.localToWorld(T2.copy(b)), aw = ja.localToWorld(T3.copy(a));
        const dA = ja.worldToLocal(bw.clone()).sub(a).normalize();
        barrel.quaternion.setFromUnitVectors(YV, dA);
        const dB = jb.worldToLocal(aw.clone()).sub(b).normalize();
        rodJ.quaternion.setFromUnitVectors(YV, dB);
      }
      // world -> a joint of the root (the hook, the grab, the links, the cable are placed there)
      setRootNode(n, p, q) { n.position.copy(this.root.worldToLocal(T0.copy(p))); if (q) { Q1.copy(this.root.quaternion).invert().multiply(q); n.quaternion.copy(Q1); } }
      updHook(dt) {
        const J = this.J, tip = J.crane.tip.getWorldPosition(T1);
        if (this.hookMode === 'pin') this.hookP.copy(this.hookPin);
        else if (this.hookMode === 'free') { const aim = this.hookAim || tip; this.hookV.y -= 32 * dt; this.hookP.addScaledVector(this.hookV, dt); this.hookP.x = damp(this.hookP.x, aim.x, 10, dt); this.hookP.z = damp(this.hookP.z, aim.z, 10, dt); }
        else {
          // a pendulum on its falls
          const L = Math.max(0.8, this.A.hookL);
          this.hookV.y -= 22 * dt; this.hookV.multiplyScalar(Math.exp(-1.2 * dt));
          this.hookP.addScaledVector(this.hookV, dt);
          const d = T2.copy(this.hookP).sub(tip), l = d.length() || 1;
          if (l > L) { const np = T3.copy(tip).addScaledVector(d, L / l); this.hookV.addScaledVector(T2.copy(np).sub(this.hookP), 1 / Math.max(dt, 1e-3) * 0.9); this.hookP.copy(np); }
          if (this.hookP.y < HOOK_H + 0.05) { this.hookP.y = HOOK_H + 0.05; if (this.hookV.y < 0) this.hookV.y = 0; this.hookV.x *= 0.9; this.hookV.z *= 0.9; }
        }
        if (!Number.isFinite(this.hookP.x)) this.hookP.copy(tip).setY(tip.y - 2);
        // the hook hangs below the point it is drawn to (its top is 0 here, its bottom about 2 m down)
        // (swung across to be jumped it flies out high on its falls: more of them is let out, drawn only, till it runs along the floor it strikes over)
        const low = this.hookLow; this.hookLow = undefined;
        this.hookDn = damp(this.hookDn || 0, low === undefined || this.hookMode !== 'hang' ? 0 : Math.max(0, this.hookP.y - low - HOOK_H * 0.88 - 0.12), low === undefined ? 5 : 16, dt); if (this.hookMode !== 'hang') this.hookDn = 0;
        const hp = T4.copy(this.hookP); hp.y -= this.hookDn;
        const dir = T2.copy(tip).sub(hp); const len = dir.length();
        Q0.setFromUnitVectors(YV, len > 0.01 ? dir.normalize() : YV);
        this.setRootNode(J.hook, hp, Q0);
        // the falls: six lengths sliding over each other between the tip and the block
        for (let i = 0; i < J.falls.length; i++) {
          const f = J.falls[i];
          this.setRootNode(f, T3.copy(tip).lerp(hp, i / J.falls.length), Q0);
          f.visible = len > 0.3 && (i === 0 || i / J.falls.length * len < len - 0.4);
        }
      }
      updGrab(dt) {
        const J = this.J, g = this.grab, wr = J.arm.wrist;
        wr.updateWorldMatrix(true, false);
        const wp = wr.getWorldPosition(T1), wq = wr.getWorldQuaternion(Q0);
        if (g.mode === 'dock') { g.p.copy(wp); this.setRootNode(J.grab, wp, wq); }
        else {
          if (g.mode === 'reel') { const to = T2.copy(wp).sub(g.p), l = to.length(); if (l < 1.2) { g.mode = 'dock'; g.p.copy(wp); } else g.p.addScaledVector(to, Math.min(1, 30 * dt / l)); }
          const d = T2.copy(g.p).sub(wp); Q1.setFromUnitVectors(V(0, -1, 0), d.lengthSq() > 1e-4 ? d.normalize() : V(0, -1, 0));
          this.setRootNode(J.grab, g.p, Q1);
        }
        for (const jw of J.jaws) jw.j.rotation.x = jw.s * (0.1 + this.A.jaw * 0.75);
        // the chain between the wrist and the grab
        const out = g.mode !== 'dock', len = hd(g.p, wp) + Math.abs(g.p.y - wp.y);
        for (let i = 0; i < J.links.length; i++) {
          const l = J.links[i]; l.visible = out && len > 1.5;
          if (!l.visible) continue;
          const k = (i + 0.5) / J.links.length, p = T3.copy(wp).lerp(g.p, k); p.y -= Math.sin(k * Math.PI) * Math.min(1.5, len * 0.05) * (g.mode === 'grab' ? 0.2 : 1);
          const d = T2.copy(g.p).sub(wp); Q1.setFromUnitVectors(YV, d.lengthSq() > 1e-4 ? d.normalize() : YV);
          this.setRootNode(l, p, Q1);
        }
      }
      // the cable from the transformer: a rope of 14 points on the floor, its first held at the tank; while the grab carries it or it is
      // laid down along a line the points are drawn to that shape
      updCable(dt) {
        const J = this.J, R = this.rope, seg = 0.98, anc = this.partW(J.spine, 0, 0.9, -2.75);
        const h = this.cableHold;
        R[0].p.copy(anc); R[0].o.copy(anc);
        for (let i = 1; i < R.length; i++) {
          const r = R[i], vx = (r.p.x - r.o.x) * 0.94, vy = (r.p.y - r.o.y) * 0.94, vz = (r.p.z - r.o.z) * 0.94;
          r.o.copy(r.p); r.p.x += vx; r.p.y += vy - 18 * dt * dt; r.p.z += vz;
          if (r.p.y < 0.2) { r.p.y = 0.2; r.o.x = r.p.x - vx * 0.4; r.o.z = r.p.z - vz * 0.4; }
        }
        if (h) {
          const n = R.length - 1;
          if (h.mode === 'carry') { const gp = this.grab.p; for (let i = 1; i <= n; i++) { const k = i / n, tgt = T1.copy(anc).lerp(gp, k); tgt.y += Math.sin(k * Math.PI) * 1.2; R[i].p.lerp(tgt, h.w * 0.35); } }
          else if (h.mode === 'lay') { const m = 8; for (let i = 1; i <= n; i++) { let tgt; if (i <= m) { const k = i / m; tgt = T1.copy(anc).lerp(h.a, k); tgt.y = anc.y * (1 - k) + Math.sin(k * Math.PI) * 2.5 + 0.2; } else tgt = T1.copy(h.a).lerp(h.b, (i - m) / (n - m)).setY(0.2); R[i].p.lerp(tgt, 0.5); } }
        }
        for (let it = 0; it < 6; it++) {
          R[0].p.copy(anc);
          for (let i = 0; i < R.length - 1; i++) {
            const a = R[i].p, b = R[i + 1].p, d = T2.copy(b).sub(a), l = d.length() || 1e-4, e = (l - (h && h.mode === 'lay' ? seg * 1.1 : seg)) / l;
            if (e <= 0 && !(h && h.mode === 'lay')) continue;
            if (i === 0) b.addScaledVector(d, -e); else { a.addScaledVector(d, e * 0.5); b.addScaledVector(d, -e * 0.5); }
          }
        }
        for (let i = 0; i < J.cable.length; i++) {
          const a = R[i].p, b = R[i + 1].p, d = T2.copy(b).sub(a), l = d.length();
          Q0.setFromUnitVectors(YV, l > 1e-4 ? d.normalize() : YV);
          this.setRootNode(J.cable[i], T3.copy(a).lerp(b, 0.5), Q0);
        }
      }
      // ---------------------------------------------------------------- the looks, read from the signal joints (here and on a guest's page)
      updateHits() {
        this.readLooks();
        super.updateHits();
      }
      readLooks() {
        // one of a group wears the look of its place in it (here and on a guest's page alike: BS.place gives both the place), unless told otherwise
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && G.bosses.list && G.bosses.list.filter(Boolean).length > 1) { this._vI = this.mbI; this.variant = this.mbI % VARS.length; applyVariant(this.J, this.variant); }
        const J = this.J, M = J.M, now = performance.now() / 1000, dt = Math.min(0.1, now - (this._lt || now)); this._lt = now;
        const heat = J.sig.position.x, eyes = J.sig.position.y, core = J.sig.position.z, beacon = J.sig2.position.x, arc = J.sig2.position.y, wake = J.sig2.position.z;
        const fl = 0.85 + 0.15 * Math.sin(now * 23) * Math.sin(now * 7.1);
        M.paint.emissiveIntensity = heat * heat * 0.05; M.trim.emissiveIntensity = heat * heat * 0.1; M.xf.emissiveIntensity = 0;
        M.heat.opacity = heat * 0.16 * fl;
        M.gauge.emissiveIntensity = eyes * 2.1 * fl * (0.4 + 0.6 * wake); M.glass.emissiveIntensity = eyes * 0.2 * fl; M.stripe.emissiveIntensity = 0.03 + wake * 0.1; M.porc.emissiveIntensity = wake * (0.12 + arc * 0.5) * fl;
        M.marker.emissiveIntensity = Math.min(1, eyes) * wake * 2.2; M.red.emissiveIntensity = wake * (Math.sin(now * 3.1) > 0 ? 2.2 : 0.15);
        M.needle.emissiveIntensity = eyes * 0.6;
        M.core.color.copy(M.coreC).multiplyScalar(0.06 + wake * 1.35 + core * 1.6 * fl + heat * 0.8);
        // (bare windings in the third form: hot copper that flickers and spits sparks - each page its own)
        const bare = J.panels.length && !J.panels[0].visible;
        M.copper.emissiveIntensity = (bare ? 0.55 + heat * 1.5 + (Math.random() < 0.08 ? 0.8 : 0) : heat * 0.6) * fl;
        if (bare && !this.dead && dt > 0 && Math.random() < dt * 5) { const a = Math.random() * Math.PI * 2; G.fx.sparks(this.partW(J.spine, Math.cos(a) * 1.8, 2.05 + Math.sin(a) * 1.8, U.rand(-1, 1.1)), null, 5, Math.random() < 0.5 ? 0xffb040 : J.v.arc, 5); }
        M.lamp.emissiveIntensity = beacon > 0.05 ? 0.6 + beacon * 2.4 : 0.05; M.beam.opacity = beacon > 0.5 ? 0.16 * beacon : 0;
        M.blur.opacity = J.blur.visible ? 0.28 : 0;
        // arcs between the bushings' tips and the casing (each page draws its own)
        if (arc > 0 && dt > 0 && Math.random() < dt * 9 * arc) {
          const L = J.bush.filter((b) => b.whole.visible); if (L.length) {
            const a = U.pick(L).tip.getWorldPosition(V()), b = Math.random() < 0.5 && L.length > 1 ? U.pick(L).tip.getWorldPosition(V()) : this.partW(J.spine, U.rand(-1.2, 1.2), 3.25, -2.15 + U.rand(-0.5, 0.5));
            if (G.fx.arcBolt && a.distanceTo(b) > 0.3) G.fx.arcBolt(a, b, { col: J.v.arc, w: 0.05, life: 0.09 });
          }
        }
        if (this._bcn !== (beacon > 0.9)) { this._bcn = beacon > 0.9; if (this._bcn) sfx('alarm'); }
        if (wake > 0 && !this._hum) { this._hum = true; }
        if (this._hum && !this.dead) sfx('elecHum', 'fbp' + (this.mbI | 0), 'zone', this.partW(J.spine, 0, 2.2, -2.2), 0.5 + arc * 0.5);
      }
      // ---------------------------------------------------------------- the fall
      // the pose taken back from the joints as they stand (a guest's copy is posed by the host's snapshots and falls on its own from here)
      adoptPose() {
        const J = this.J, A = this.A; this.root.updateMatrixWorld(true);
        this.pos.set(this.root.position.x, 0, this.root.position.z); this.yaw = this.root.rotation.y;
        A.crouch = HIP_Y - J.body.position.y; A.lean = J.spine.rotation.x / 0.65; A.twist = J.spine.rotation.y; A.roll = J.body.rotation.z;
        A.cP = J.crane.sh.rotation.x; A.cY = J.crane.sh.rotation.y; A.cE = J.crane.el.rotation.x; A.aP = J.arm.sh.rotation.x; A.aY = J.arm.sh.rotation.y; A.aE = J.arm.el.rotation.x;
        A.headP = J.head.rotation.x; A.headY = J.head.rotation.y; A.jaw = Math.max(0, (J.jaws[1].j.rotation.x - 0.1) / 0.75);
        Object.assign(this.T, A);
        Object.assign(this.look, { heat: J.sig.position.x, eyes: J.sig.position.y, core: J.sig.position.z, beacon: J.sig2.position.x, arc: J.sig2.position.y, wake: J.sig2.position.z });
        for (const f of this.feet) { f.L.ank.getWorldPosition(f.p); f.p.y = 0; f.sw = false; f.lift = 0; }
        J.hook.getWorldPosition(this.hookP); this.hookV.set(0, 0, 0); this.hookMode = 'hang';
        J.grab.getWorldPosition(this.grab.p); if (this.grab.mode !== 'dock') this.grab.mode = 'reel';
        for (let i = 0; i < this.rope.length; i++) { J.cable[Math.min(i, J.cable.length - 1)].getWorldPosition(this.rope[i].p); this.rope[i].o.copy(this.rope[i].p); }
        this._placed = 1;
      }
      kill() {
        super.kill();
        this.adoptPose();
        this.endAct(true); this.state = 'dead';
        sfx('plantFoeNet', this.pos.clone().setY(5), 'mDie');
        sfx('elecHumStop', 'fbp' + (this.mbI | 0), 2.5);
        this._dT0 = this.A.crouch;
      }
      updateDeath(dt) {
        this.deathT += dt;
        const k = this.deathT, J = this.J, T = this.T, lk = this.look, P = Pl();
        // the power goes: the rotor runs down, the gauges go out one by one, the beacon stops; the jib falls, the knees go, it settles forward
        T.rotor = 0; lk.beacon = 0; lk.arc = 0; lk.core = Math.max(0, 0.6 - k * 0.2); lk.heat = Math.max(0, (lk.heat || 0) - dt * 0.3);
        lk.eyes = k < 0.8 ? (Math.random() < 0.5 ? 1 : 0.2) : 0;
        for (let i = 0; i < J.gauges.length; i++) J.gauges[i].visible = k < 1.0 + i * 0.5 || Math.random() < 0.05;
        if (k < 1.2) { T.crouch = 0.6; T.lean = 0.1; T.twist = 0.15; if (Math.random() < dt * 10) FX().sparks(this.partW(J.spine, U.rand(-1.8, 1.8), 2 + U.rand(-1.5, 1.5), U.rand(-1.5, 1.5)), null, 5, 0xffd8a8, 7); }
        else if (k < 2.6) { T.cP = 0.4; T.cE = -0.1; T.cY = 0.2; T.aP = 0.4; T.aE = -0.2; T.jaw = 1; T.hookL = 4; if (!this._d1) { this._d1 = 1; sfx('chain', 1.0, 0.9); sfx('mech', 'boltBack', 0, 1.0); } }
        else { const e = ease((k - 2.6) / 2.0); T.crouch = 0.6 + 2.0 * e; T.lean = 0.1 + 0.55 * e; T.roll = 0.12 * e; if (!this._d2 && k > 3.5) { this._d2 = 1; const c = this.pos.clone().setY(0); FX().dust(c, YV, 0x7a6a50, 30); sfx('impact', c.clone(), 'metal'); sfx('stoneGrind', c.clone(), 1.2); sfx('rumble', 1.6, 1.0); P.addShake(Math.max(0.2, 0.8 - this.playerDistH() * 0.02)); FX().smoke(c.clone().setY(1.5), 20, 3, 0x6a645a, 1.2, 2.5); } }
        if (k > 2.2 && Math.random() < dt * 2) FX().smoke(this.partW(J.spine, U.rand(-1.5, 1.5), 4, U.rand(-1.5, 1.5)), 3, 1.4, 0x2a2622, 2, 2);
        this.mv = 0; for (const f of this.feet) { f.sw = false; f.lift = 0; }
        this.animate(dt, false);
        this.readLooks();
        if (k > 5.6) {
          const c = this.partW(J.spine, 0, 2, 0);
          FX().explosion(c, 5, 0xffb060); sfx('explosion', c, 2.2); sfx('bell'); P.addShake(0.6);
          this.dispose(); BS.active = null; BS.defeated(this);
          return true;
        }
        return false;
      }
    }
    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn; onto: how high
    // a floor it gets to, ontoLow: its shock or its line there: bosses.js)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'swipe', wind: 1.0, r: 11, dmg: D.sweep, max: 10.5, w: 2.5, rec: 0.55, combo: 1, onto: 2.4 },
      { k: 'hook', wind: 1.25, r: 3.2, dmg: D.hook, min: 4, max: 15, w: 2.0, onto: 3.2, ontoLow: 1.6 },
      { k: 'claw', wind: 0.95, dmg: D.claw, min: 6, max: 30, w: 2.0, onto: 99, ontoLow: 20 },
      { k: 'discharge', wind: 1.2, dmg: D.strike, w: 1.6, onto: 99 },
      { k: 'cable', wind: 1.4, dmg: D.cable, len: 12, wid: 2.4, live: 3.5, min: 4, max: 22, w: 1.5, onto: 0.3 },
      { k: 'stomp', wind: 0.9, r: 10, dmg: D.stomp, max: 11, w: 2.2, rec: 0.7, onto: 1.6 },
      { k: 'leap', wind: 1.0, air: 1.7, r: 7.5, dmg: D.leap, height: 7, min: 9, max: 32, w: 1.5, rec: 1.1, phase: 2, onto: 2.2 },
      { k: 'turbine', wind: 0.7, r: 18, dmg: D.blast, min: 5, max: 24, w: 1.5, rec: 0.8, phase: 2, onto: 4.7 },
      { k: 'overload', wind: 1.6, r: 16, dmg: D.pulse, cool: 5.0, w: 1.0, phase: 2, onto: 1.6 },
      { k: 'dispatch', wind: 1.0, foe: 'ff_rover', n: 2, cap: 2, w: 0.7, phase: 2, onto: 99 },
    ];
    // the third form: the sweep comes back the other way
    PlantBoss.prototype.choose0 = PlantBoss.prototype.choose;
    PlantBoss.prototype.choose = function (dh) { const r = this.choose0(dh); if (this.act && this.act.k === 'swipe' && this.phase >= 3) this.act.combo = 2; return r; };

    BS.CLS[ID] = PlantBoss;
    if (G.Run && G.Run.BOSS_HOME && !G.Run.BOSS_HOME[ID]) G.Run.BOSS_HOME[ID] = 'ruin'; // (its numbers are the deep tier's: met in another tier it takes that tier's strength, runplan.js bossTierK)

    // ---------------------------------------------------------------- the hall: the dormant machine where it will get up
    const LG = G.LevelGen, lb = LG && LG.boss;
    if (lb && !lb._fbPlant) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try {
          const ids = Array.isArray(bossId) ? bossId : [bossId];
          if (w && ids.includes(ID) && w.arenaCenter && !w.final && !w.abyssIds) { // (not in extra's last hall of falling tiles: bossabyss.js)
            const n = ids.length, sp = SPREAD[n] || [0];
            w.fbPlantProps = [];
            ids.forEach((id, i) => {
              if (id !== ID) return;
              const g = new THREE.Group(), J = buildBody(g); applyVariant(J, n > 1 ? i % VARS.length : 0); poseDormant(J);
              J.heat.visible = true; J.blur.visible = true; // (drawn once in the warm-up: their shaders made with the rest)
              g.position.set(w.arenaCenter.x + (sp[i] || 0), 0, w.arenaCenter.z - 8);
              // the trailing cable and the hook lying where they would
              J.hook.position.set(-3.2, 2.0, 3.6); J.falls.forEach((f, k) => { f.position.set(-3.2 - k * 0.05, 2.0 + 0.5 * k, 3.6 - k * 0.1); });
              J.grab.position.set(2.9, 1.0, 2.4); J.grab.rotation.set(0.3, 0.2, 0);
              J.cable.forEach((c, k) => { c.position.set(0.3 * Math.sin(k), 0.25, -3.2 - k * 0.95); c.rotation.x = Math.PI / 2; });
              w.group.add(g); w.fbPlantProps.push(g);
            });
          }
        } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbPlant = true;
    }
  }
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
