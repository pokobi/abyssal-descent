'use strict';
// The guardian of the space station (station): 当直長, the machine that kept the station's watch and goes on keeping it. It hangs from the
// roof of its hall on a telescoping mast: a control module wrapped in gold foil, an observation window of seven panes for an eye with six
// shutters round it, two folding radiators at its back, a rack of pressure bottles under it, and four long working arms.
//  - it needs no roof: where nothing hangs over it (extra's last hall, bossabyss.js) there is no mast, and it holds itself up on its jets;
//  - the arms are two-bone reaches worked out in the world (reach()), their bones set down on the root: only places and turns go to the
//    guests. Its beams, its sheets of light and its bottles are nodes of its body too, so a guest sees each where it is;
//  - what a guest must know of its looks (how lit, how hot, how torn) rides on the places of two hidden joints (sig, sig2: readLooks).
// The hall: a sleeping copy hangs under the roof where it will wake (LG.boss is wrapped below), so the area's warm-up makes its surfaces.
(function () {
  const ID = 'fb_station', FIELD = 'station';
  // ---- the entry (the codex, the boss bar)
  const DEF = {
    id: ID, name: '当直長', title: 'THE WATCH OFFICER', icon: '🛰️', field: true,
    desc: '無人の宇宙ステーションで当直を続ける管制装置。天井から下りた観測窓が侵入者を見張り、作業腕と切断用の光線で片付ける。',
    mech: ['開いた観測窓が弱点（+50%）', '背の放熱板を壊すと怯み', '過熱中は観測窓の被ダメージ+150%', 'レーザーの格子は升目の中へ', '床を走る光線はジャンプで回避', '照射は横へ避けるか物陰へ', '第3形態は鎧戸が外れる（+15%）'],
  };
  if (G.BOSSES && !G.BOSSES.some((b) => b.id === ID)) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
  if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['volt', 'fire'];
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {})[FIELD] = ID; } // (its field's guardian, every time: runplan.js R.fixedBoss)

  // ---- the numbers, in one place (base health and blows at the deep tier's measure: R.TIER_POW.ruin = 6500 / 30)
  const NUM = {
    hp: 6500,
    radHp: 0.06,           // each radiator's own health, a share of the guardian's
    radLeak: 0.5,          // what a shot on one also takes from the guardian
    stun: 2.8,             // a radiator broken: it hangs slack for this long
    dmg: { sweep: 37, stab: 34, grid: 30, gaze: 40, hurl: 36, wire: 34, drop: 45, dropRing: 18, cross: 26 },
    mul: { eye: 1.5, hot: 2.5, arm: 0.75, bare: 1.15, stun: 1.3 },
    speed: 3.6, turn: 1.7, range: 9, radius: 2.4,
    cd: [1.5, 1.2, 1.0],
    p2: 2 / 3, p3: 1 / 3,
  };
  // ---- the three looks (a group of two or three in the extra wears them: setVariant): the plates / the foil / the bands / its light
  const VARS = [
    { hull: '#c9ccc8', foil: '#d79a3c', band: '#d2601c', eye: 0x9affd4, beam: 0x6affb4 },   // aged white, gold foil, a pale green light
    { hull: '#46566e', foil: '#c4ccd6', band: '#d8b23a', eye: 0xffc46a, beam: 0xffa63c },   // navy blue, silver foil, amber
    { hull: '#4a3632', foil: '#a4532e', band: '#c8c4bc', eye: 0x86b4ff, beam: 0x5a92ff },   // scorched, copper foil, blue
  ];
  const COL = { phys: 0xff5030, laser: 0xff7020 };
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] }; // (where a group stands, multiboss.js: the sleeping copies hang there too)

  // ================================================================ surfaces and shapes
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), PI = Math.PI;
  const X = () => G.GFX || {};
  let TEX = null;
  const texOf = (n, fb) => { let t = null; try { t = X().tex ? X().tex(n) : null; } catch (e) { t = null; } return t || fb || null; };
  let SEEDN = 7; const rnd = () => { SEEDN = (SEEDN * 16807) % 2147483647; return SEEDN / 2147483647; };
  function canvasTex(size, draw, srgb) {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); draw(g, size, c);
    const t = new THREE.CanvasTexture(c); if (srgb !== false) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  }
  function surfaces() {
    if (TEX) return TEX;
    const T = (G.Tex && G.Tex.tex) || {}; SEEDN = 7;
    TEX = { steel: texOf('steel', T.metal), cast: texOf('castIron', T.metal), rub: texOf('polymer', T.smooth) };
    // the hull's plates: seams, fasteners, soot run down from them, plates of a slightly other age; and the same drawn as heights
    const plates = []; for (let y = 0; y < 8;) { const h = 1 + (rnd() * 2 | 0); for (let x = 0; x < 8;) { const w = 1 + (rnd() * 3 | 0); plates.push([x, y, Math.min(w, 8 - x), Math.min(h, 8 - y), rnd()]); x += w; } y += h; }
    TEX.hull = canvasTex(512, (g, s) => {
      const u = s / 8;
      for (const [x, y, w, h, r] of plates) {
        const k = 205 + r * 45 | 0; g.fillStyle = `rgb(${k},${k},${k - 6})`; g.fillRect(x * u, y * u, w * u, h * u);
        g.strokeStyle = 'rgba(40,42,44,0.85)'; g.lineWidth = 3; g.strokeRect(x * u, y * u, w * u, h * u);
        g.fillStyle = 'rgba(60,60,62,0.8)'; for (const [a, b] of [[9, 9], [w * u - 9, 9], [9, h * u - 9], [w * u - 9, h * u - 9]]) { g.beginPath(); g.arc(x * u + a, y * u + b, 2.4, 0, 7); g.fill(); }
        if (r > 0.6) { g.fillStyle = 'rgba(90,94,98,0.5)'; for (let i = 0; i < 4; i++) g.fillRect(x * u + 16, y * u + 18 + i * 9, w * u - 32, 3); }
        if (r < 0.16) { g.fillStyle = 'rgba(30,34,40,0.8)'; g.fillRect(x * u + 12, y * u + 14, 34, 5); g.fillRect(x * u + 12, y * u + 23, 22, 4); }
      }
      for (let i = 0; i < 60; i++) { const x = rnd() * s, y = rnd() * s, l = 20 + rnd() * 90, q = g.createLinearGradient(0, y, 0, y + l), a = 0.1 + rnd() * 0.28; q.addColorStop(0, `rgba(48,42,36,${a})`); q.addColorStop(1, 'rgba(48,42,36,0)'); g.fillStyle = q; g.fillRect(x, y, 2 + rnd() * 12, l); }
      for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(50,48,46,${rnd() * 0.22})`; g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 3, 1 + rnd() * 2); }
    });
    TEX.hullB = canvasTex(512, (g, s) => {
      const u = s / 8; g.fillStyle = '#808080'; g.fillRect(0, 0, s, s);
      for (const [x, y, w, h, r] of plates) { const k = 118 + r * 34 | 0; g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect(x * u, y * u, w * u, h * u); g.strokeStyle = '#1c1c1c'; g.lineWidth = 4; g.strokeRect(x * u, y * u, w * u, h * u); g.fillStyle = '#e8e8e8'; for (const [a, b] of [[9, 9], [w * u - 9, 9], [9, h * u - 9], [w * u - 9, h * u - 9]]) { g.beginPath(); g.arc(x * u + a, y * u + b, 3, 0, 7); g.fill(); } }
    }, false);
    // the foil: crumpled facets, each turned its own way
    const N = 130, P = []; for (let i = 0; i < N; i++) P.push([rnd(), rnd(), rnd() * 2 - 1, rnd() * 2 - 1, rnd()]);
    const S = 192, own = new Uint8Array(S * S), edge = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let b = 9, b2 = 9, k = 0; for (let i = 0; i < N; i++) { let dx = Math.abs(P[i][0] - x / S), dy = Math.abs(P[i][1] - y / S); if (dx > 0.5) dx = 1 - dx; if (dy > 0.5) dy = 1 - dy; const d = dx * dx + dy * dy * 1.7; if (d < b) { b2 = b; b = d; k = i; } else if (d < b2) b2 = d; } own[y * S + x] = k; edge[y * S + x] = Math.min(1, (Math.sqrt(b2) - Math.sqrt(b)) * 22); }
    const paintPx = (fn) => canvasTex(S, (g) => { const im = g.createImageData(S, S); for (let i = 0; i < S * S; i++) { const c = fn(P[own[i]], edge[i], i); im.data[i * 4] = c[0]; im.data[i * 4 + 1] = c[1]; im.data[i * 4 + 2] = c[2]; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); }, fn.srgb);
    TEX.foil = paintPx((p, e) => { const k = (195 + p[4] * 60) * (0.8 + 0.2 * e); return [k, k, k]; });
    { const f = (p, e) => [128 + p[2] * 48, 128 + p[3] * 48, 225 + e * 25]; f.srgb = false; TEX.foilN = paintPx(f); }
    // a radiator's face: tubes side by side, a header at each end
    TEX.rad = canvasTex(256, (g, s) => {
      g.fillStyle = '#d8dadc'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 16; i++) { const x = i * 16, q = g.createLinearGradient(x, 0, x + 16, 0); q.addColorStop(0, '#6c7074'); q.addColorStop(0.35, '#f4f6f6'); q.addColorStop(1, '#8c9094'); g.fillStyle = q; g.fillRect(x + 1, 0, 14, s); }
      g.fillStyle = '#5a5e62'; g.fillRect(0, 0, s, 10); g.fillRect(0, s - 10, s, 10); g.fillRect(0, s / 2 - 5, s, 10);
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(50,44,38,${rnd() * 0.35})`; g.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 10, 1 + rnd() * 3); }
    });
    TEX.radG = canvasTex(128, (g, s) => { g.fillStyle = '#000'; g.fillRect(0, 0, s, s); for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(255,255,255,${0.55 + (i % 3) * 0.2})`; g.fillRect(i * 8 + 2, 0, 4, s); } });
    // the optics behind the panes: fine rings and ticks, the aperture's blades
    TEX.optic = canvasTex(512, (g, s) => {
      const c = s / 2; g.fillStyle = '#020303'; g.fillRect(0, 0, s, s); g.translate(c, c);
      g.strokeStyle = '#ffffff';
      for (const [r, w, a] of [[0.96, 2, 0.35], [0.9, 7, 0.9], [0.8, 1.5, 0.5], [0.62, 2, 0.45], [0.58, 5, 0.75], [0.44, 1.5, 0.5]]) { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r * c, 0, 7); g.stroke(); }
      for (let i = 0; i < 72; i++) { const a = i / 72 * PI * 2, l = i % 6 ? 0.035 : 0.09; g.globalAlpha = i % 6 ? 0.45 : 0.9; g.lineWidth = i % 6 ? 2 : 4; g.beginPath(); g.moveTo(Math.cos(a) * 0.86 * c, Math.sin(a) * 0.86 * c); g.lineTo(Math.cos(a) * (0.86 - l) * c, Math.sin(a) * (0.86 - l) * c); g.stroke(); }
      g.globalAlpha = 0.5; g.lineWidth = 2; for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 0.58 * c, Math.sin(a) * 0.58 * c); g.lineTo(Math.cos(a + 0.9) * 0.3 * c, Math.sin(a + 0.9) * 0.3 * c); g.stroke(); }
    });
    // a sheet of light: bright at its foot and along threads running down it (u across the length, v up)
    TEX.sheet = canvasTex(256, (g, s) => {
      const im = g.createImageData(s, s); const th = []; for (let i = 0; i < s; i++) th.push(0.35 + 0.65 * Math.pow(rnd(), 3));
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const v = 1 - y / s, k = Math.min(1, Math.pow(1 - v, 7) + 0.42 * th[x] * Math.pow(1 - v, 0.8) + (v > 0.985 ? 0.2 : 0)) * 215, i = (y * s + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = k; im.data[i + 3] = 255; }
      g.putImageData(im, 0, 0);
    });
    TEX.label = canvasTex(256, (g, s) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); g.fillStyle = '#16181a'; if (G.Odd) { G.Odd.mark(g, 'ring', s / 2, 66, 96, '#16181a'); G.Odd.text(g, 'watch', s / 2, 158, 58, { n: 4, col: '#16181a', max: s - 48 }); } g.fillRect(20, 202, s - 40, 12); g.fillRect(20, 222, 90, 10);
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(80,70,60,${rnd() * 0.4})`; g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 6, 1 + rnd() * 3); }
    });
    return TEX;
  }
  const stdMat = (tx, color, rough, metal, o) => {
    const m = new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(color), roughness: rough, metalness: metal }, tx && tx.map ? { map: tx.map, normalMap: tx.normalMap || null } : {}, tx && tx.orm ? { roughnessMap: tx.orm, aoMap: tx.orm, metalnessMap: tx.orm } : {}, o || {}));
    m.envMapIntensity = 0.55; m.userData.regrained = true; return m;
  };
  function makeMats() {
    const T = surfaces(), glow = (o) => new THREE.MeshBasicMaterial(Object.assign({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }, o));
    const lamp = (c, e) => new THREE.MeshStandardMaterial({ color: c, emissive: new THREE.Color(e), emissiveIntensity: 0, roughness: 0.3 });
    const M = {
      hull: new THREE.MeshStandardMaterial({ map: T.hull, bumpMap: T.hullB, bumpScale: 0.6, roughness: 0.62, metalness: 0.15, color: 0xffffff }),
      foil: new THREE.MeshStandardMaterial({ map: T.foil, normalMap: T.foilN, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.34, metalness: 0.62, side: THREE.DoubleSide, color: 0xffffff }),
      steel: stdMat(T.steel, '#8e9094', 0.5, 1), dark: stdMat(T.cast, '#3c4046', 1, 1), rub: stdMat(T.rub, '#26282a', 0.85, 0),
      band: new THREE.MeshStandardMaterial({ map: T.hull, roughness: 0.6, metalness: 0.1, color: 0xffffff }),
      copper: new THREE.MeshStandardMaterial({ color: 0xa8623a, roughness: 0.45, metalness: 0.85, emissive: new THREE.Color(0xff6a20), emissiveIntensity: 0 }),
      label: new THREE.MeshStandardMaterial({ map: T.label, roughness: 0.6 }),
      rad: new THREE.MeshStandardMaterial({ map: T.rad, emissiveMap: T.radG, emissive: new THREE.Color(0xff4a14), emissiveIntensity: 0, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }),
      glass: new THREE.MeshStandardMaterial({ color: 0x0a1012, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }),
      optic: new THREE.MeshBasicMaterial({ map: T.optic, color: 0x000000 }), lens: new THREE.MeshBasicMaterial({ color: 0x050808 }), pupil: new THREE.MeshBasicMaterial({ color: 0x050808 }),
      bottle: new THREE.MeshStandardMaterial({ map: T.hull, roughness: 0.45, metalness: 0.4, color: 0xb84a24 }),
      strip: lamp(0x10181a, 0xffffff), red: lamp(0x3a0806, 0xff2010), head: lamp(0x20262a, 0xffffff),
      halo: glow({ map: G.Tex && G.Tex.spr ? G.Tex.spr.soft : null, opacity: 0 }),
      jet: glow({ map: G.Tex && G.Tex.spr ? G.Tex.spr.soft : null, color: 0xbfd8e8, opacity: 0.22 }),
      beamC: glow({ blending: THREE.AdditiveBlending }), beamG: glow({ opacity: 0.4 }), sheet: glow({ map: T.sheet, opacity: 0.5 }),
      eyeC: new THREE.Color(), beamCol: new THREE.Color(),
    };
    for (const k of ['hull', 'foil', 'band']) { M[k].envMapIntensity = 0.6; M[k].userData.regrained = true; }
    return M;
  }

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
  const UVK = { hull: 0.32, band: 0.4, foil: 1.25, steel: 0.4, dark: 0.6, rub: 0.8, copper: 1, bottle: 0.5 };
  const KEEP_UV = { label: 1, rad: 1, optic: 1, halo: 1 };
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
  // Front is +z, metres. The core (the module) hangs H0 up; the eye looks out of its front; the arms' shoulders are under its corners.
  const H0 = 4.7, L1 = 4.3, L2 = 4.2, TL = 1.35, LINES = 5, MAST_N = 7, MAST_L = 3.2, REACH = 9.2;
  const EYE = V(0, -0.1, 0.75), SOCK = V(0, 1.95, -0.7);
  const SHO = [V(-1.95, -0.35, 0.45), V(1.95, -0.35, 0.45), V(-1.85, 0.15, -1.75), V(1.85, 0.15, -1.75)]; // (left and right in front, left and right behind)
  const RACK = [V(-0.75, -1.72, -0.7), V(-0.25, -1.8, -0.7), V(0.25, -1.8, -0.7), V(0.75, -1.72, -0.7)];
  // a plate w0 wide at its foot (y = 0), w1 at its head (y = h), t thick
  const slab = (w0, w1, h, t) => { const g = new THREE.BoxGeometry(1, h, t, 1, 1, 1); g.translate(0, h / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (w0 + (w1 - w0) * p.getY(i) / h)); g.computeVertexNormals(); return g; };
  function armBones(J, M, root, i) {
    const a = { i, s: i % 2 ? 1 : -1, sho: SHO[i], tool: i === 0 || i === 3 ? 'grip' : 'lance' };
    // the upper arm: a sleeve between two motor housings, a cable clipped along it
    a.up = joint(root, 0, 0, 0);
    { const K = kit();
      K.add('dark', put(new THREE.SphereGeometry(0.42, 16, 12), 0, 0, 0)); K.add('band', put(cyl(0.36, 0.36, 0.2, 18), 0, -0.42, 0));
      K.add('dark', put(cyl(0.3, 0.3, 0.3, 16), 0, -0.62, 0)); bolts(K, 'steel', 'y', [0, -0.5, 0], 0.33, 10, 0.03, 0.28);
      K.add('hull', put(cyl(0.21, 0.25, L1 - 1.55, 14), 0, -L1 / 2 - 0.05, 0)); for (const y of [-1.35, -2.3, -3.2]) K.add('steel', put(cyl(0.275, 0.275, 0.09, 14), 0, y, 0));
      K.add('foil', put(cyl(0.262, 0.262, 0.55, 14), 0, -1.75, 0)); K.add('dark', put(cyl(0.3, 0.3, 0.34, 16), 0, -L1 + 0.6, 0));
      const c = new THREE.CatmullRomCurve3([V(0, -0.55, -0.38), V(0, -1.1, -0.36), V(0.03, -1.9, -0.31), V(-0.03, -2.7, -0.31), V(0, -3.5, -0.4), V(0, -4.0, -0.34)]); K.add('rub', new THREE.TubeGeometry(c, 18, 0.055, 6));
      K.add('rub', put(new THREE.TubeGeometry(c, 18, 0.035, 5), 0.13, 0, 0.04)); K.add('label', put(box(0.02, 0.5, 0.26, 0.004), 0.235, -2.75, 0));
      K.flush(a.up, M); }
    // the elbow and the forearm: a hydraulic ram beside a thinner boom
    a.fo = joint(root, 0, 0, 0);
    { const K = kit();
      K.add('dark', put(cyl(0.38, 0.38, 0.62, 18), 0, 0, 0, 0, 0, PI / 2)); for (const s of [-1, 1]) { K.add('band', put(cyl(0.3, 0.3, 0.08, 18), s * 0.34, 0, 0, 0, 0, PI / 2)); bolts(K, 'steel', 'x', [s * 0.39, 0, 0], 0.2, 6, 0.03, 0.05); }
      K.add('dark', put(cyl(0.24, 0.29, 0.45, 14), 0, -0.45, 0)); K.add('hull', put(cyl(0.16, 0.21, L2 - 1.35, 14), 0, -L2 / 2 - 0.05, 0));
      K.add('band', put(cyl(0.2, 0.205, 0.3, 14), 0, -L2 + 1.25, 0)); K.add('steel', put(cyl(0.245, 0.245, 0.07, 14), 0, -1.2, 0));
      K.add('dark', put(cyl(0.1, 0.1, 1.5, 10), 0, -1.35, 0.33)); K.add('steel', put(cyl(0.05, 0.05, 1.5, 8), 0, -2.7, 0.3)); K.add('dark', put(box(0.2, 0.16, 0.3, 0.03), 0, -0.55, 0.26)); K.add('dark', put(box(0.18, 0.16, 0.3, 0.03), 0, -3.4, 0.22));
      K.add('rub', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.12, 0.2, -0.3), V(0.14, -0.6, -0.36), V(0.08, -1.7, -0.25), V(0, -2.9, -0.24), V(0, -L2 + 0.25, -0.3)]), 18, 0.05, 6));
      K.add('dark', put(cyl(0.25, 0.22, 0.4, 16), 0, -L2 + 0.35, 0)); K.add('strip', put(cyl(0.23, 0.23, 0.05, 16), 0, -L2 + 0.72, 0));
      K.flush(a.fo, M); }
    // the tool: a wrist, and three fingers or a cutting lance; both carry the ring its light comes out of
    a.to = joint(root, 0, 0, 0);
    { const K = kit();
      K.add('dark', put(new THREE.SphereGeometry(0.27, 14, 10), 0, 0, 0)); K.add('steel', put(cyl(0.24, 0.28, 0.22, 16), 0, -0.27, 0)); K.add('band', put(cyl(0.285, 0.285, 0.1, 16), 0, -0.42, 0)); K.add('dark', put(cyl(0.3, 0.24, 0.24, 16), 0, -0.58, 0));
      K.add('strip', put(tor(0.2, 0.035, 6, 18), 0, -0.71, 0, PI / 2, 0, 0));
      if (a.tool === 'lance') { for (let k = 0; k < 3; k++) { const an = k / 3 * PI * 2; K.add('steel', rod([Math.cos(an) * 0.24, -0.6, Math.sin(an) * 0.24], [Math.cos(an) * 0.1, -1.1, Math.sin(an) * 0.1], 0.035, 6)); } }
      K.flush(a.to, M);
      a.spin = joint(a.to, 0, -0.7, 0); a.jaw = [];
      if (a.tool === 'lance') { const Q = kit(); Q.add('steel', put(cyl(0.11, 0.02, 0.68, 8), 0, -0.31, 0)); for (let k = 0; k < 7; k++) { const an = k * 0.9, y = -0.06 - k * 0.075, r = 0.115 - k * 0.012; Q.add('steel', put(box(r * 2.5, 0.03, 0.045, 0.005), 0, y, 0, 0, an, 0.25)); } Q.flush(a.spin, M); }
      else for (let k = 0; k < 3; k++) { const h = joint(a.to, 0, -0.62, 0); h.rotation.y = k / 3 * PI * 2; const j = joint(h, 0, 0, 0.22), Q = kit(); Q.add('dark', put(cyl(0.07, 0.07, 0.24, 10), 0, 0, 0, 0, 0, PI / 2)); Q.add('steel', rod([0, 0, 0], [0, -0.34, 0.12], 0.06, 8)); Q.add('dark', put(cyl(0.055, 0.055, 0.2, 10), 0, -0.34, 0.12, 0, 0, PI / 2)); Q.add('steel', put(slab(0.17, 0.07, 0.4, 0.06), 0, -0.34, 0.12, PI - 0.36, 0, 0)); Q.add('rub', put(box(0.12, 0.22, 0.03, 0.01), 0, -0.5, 0.05, -0.36, 0, 0)); Q.flush(j, M); a.jaw.push(j); }
    }
    a.lit = joint(root, 0, 0, 0); one(a.lit, new THREE.PlaneGeometry(1.5, 1.5), M.halo, 0, 0, 0).castShadow = false; one(a.lit, new THREE.PlaneGeometry(1.5, 1.5), M.halo, 0, 0, 0, 0, PI / 2, 0).castShadow = false; a.lit.visible = false;
    return a;
  }
  function buildBody(root) {
    const M = makeMats(), J = { M, root };
    J.core = joint(root, 0, H0, 0);
    // ---- the module: a pressure hull in foil and plates, its frames, the collars at both ends
    {
      const K = kit(), j = J.core, Z = (rt, rb, h, z, k, seg) => K.add(k, put(cyl(rt, rb, h, seg || 24), 0, 0, z, PI / 2, 0, 0));
      Z(1.32, 1.32, 1.15, -0.55, 'foil'); Z(1.36, 1.36, 1.05, -1.75, 'hull'); Z(1.02, 1.34, 0.4, -2.47, 'hull'); Z(1.38, 1.3, 0.35, 0.18, 'hull');
      for (const z of [0.02, -1.16, -2.28]) { K.add('dark', put(tor(1.37, 0.085, 8, 28), 0, 0, z)); bolts(K, 'steel', 'z', [0, 0, z + 0.07], 1.37, 24, 0.03, 0.06); }
      Z(0.7, 0.78, 0.3, -2.8, 'dark', 20); K.add('steel', put(tor(0.68, 0.07, 8, 24), 0, 0, -2.97)); Z(0.55, 0.55, 0.06, -2.9, 'band', 20);
      for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; K.add('steel', put(box(0.16, 0.12, 0.34, 0.02), Math.cos(a) * 0.86, Math.sin(a) * 0.86, -2.92, 0, 0, a)); }
      // the collar the eye turns in
      Z(1.5, 1.42, 0.28, 0.4, 'dark'); K.add('band', put(tor(1.5, 0.07, 8, 32), 0, 0, 0.53)); K.add('strip', put(tor(1.44, 0.035, 6, 40), 0, 0, 0.57));
      // the frame over it: two beams along, three across, struts down to the hull
      for (const s of [-1, 1]) {
        for (const y of [1.32, 1.72]) K.add('steel', rod([s * 1.15, y, 0.7], [s * 1.15, y, -2.5], 0.06, 8));
        for (let i = 0; i < 8; i++) { const z0 = 0.7 - i * 0.4; K.add('steel', rod([s * 1.15, i % 2 ? 1.72 : 1.32, z0], [s * 1.15, i % 2 ? 1.32 : 1.72, z0 - 0.4], 0.035, 6)); }
        for (const z of [0.4, -0.9, -2.2]) { K.add('steel', rod([s * 1.15, 1.35, z], [s * 0.75, 1.02, z], 0.05, 6)); K.add('steel', rod([s * 1.15, 1.35, z], [s * 1.25, 0.5, z], 0.05, 6)); }
        // handrails along its flanks, boxes of gear, a dish
        K.add('band', rod([s * 1.5, 0.55, -0.1], [s * 1.5, 0.55, -2.1], 0.032, 6)); for (const z of [-0.15, -1.1, -2.05]) K.add('band', rod([s * 1.5, 0.55, z], [s * 1.28, 0.42, z], 0.03, 6));
        K.add('hull', put(box(0.34, 0.6, 0.8, 0.04), s * 1.42, -0.12, -1.0)); K.add('dark', put(box(0.05, 0.4, 0.6, 0.01), s * 1.6, -0.12, -1.0)); K.add('label', put(box(0.02, 0.32, 0.32, 0.004), s * 1.63, -0.12, -1.0, s > 0 ? -PI / 2 : PI / 2, 0, 0));
        // the shoulders' brackets: in front and behind
        for (const f of [0, 2]) { const S = SHO[f + (s > 0 ? 1 : 0)], z = S.z; K.add('dark', put(box(0.75, 0.42, 0.52, 0.05), S.x - s * 0.5, S.y + 0.14, z)); K.add('steel', put(cyl(0.36, 0.36, 0.24, 16), S.x, S.y + 0.3, z)); K.add('band', put(cyl(0.38, 0.38, 0.08, 16), S.x, S.y + 0.38, z)); K.add('steel', rod([S.x, S.y + 0.4, z], [s * 1.12, 1.35, z], 0.055, 6)); }
        // the lamps to either side of the eye
        K.add('dark', put(cyl(0.2, 0.15, 0.26, 14), s * 1.45, 0.95, 0.72, PI / 2, 0, 0)); K.add('steel', rod([s * 1.45, 0.95, 0.6], [s * 1.12, 1.3, 0.55], 0.045, 6)); K.add('head', put(cyl(0.13, 0.13, 0.03, 14), s * 1.45, 0.95, 0.86, PI / 2, 0, 0));
        // the thruster quads at the back corners
        K.add('hull', put(box(0.32, 0.32, 0.32, 0.03), s * 1.15, 1.95, -2.35)); for (const d of [[0, 1, 0], [s, 0, 0], [0, 0, -1]]) K.add('dark', rod([s * 1.15 + d[0] * 0.14, 1.95 + d[1] * 0.14, -2.35 + d[2] * 0.14], [s * 1.15 + d[0] * 0.34, 1.95 + d[1] * 0.34, -2.35 + d[2] * 0.34], 0.05, 10, 0.11));
        K.add('red', put(new THREE.SphereGeometry(0.075, 10, 8), s * 1.15, 1.86, 0.74));
      }
      for (const z of [0.7, -0.9, -2.5]) for (const y of [1.32, 1.72]) K.add('steel', rod([-1.15, y, z], [1.15, y, z], 0.055, 6));
      K.add('dark', put(box(1.2, 0.34, 0.9, 0.05), 0, 1.5, 0.1)); K.add('hull', put(box(0.9, 0.3, 0.7, 0.04), -0.35, 1.52, -1.75));
      // the socket the mast goes into
      K.add('dark', put(lathe([[0.001, 0], [0.62, 0], [0.62, 0.14], [0.5, 0.2], [0.5, 0.5], [0.58, 0.56], [0.58, 0.72], [0.4, 0.74], [0.4, 0.3], [0.001, 0.3]], 24), SOCK.x, SOCK.y - 0.4, SOCK.z)); bolts(K, 'steel', 'y', [SOCK.x, SOCK.y - 0.24, SOCK.z], 0.55, 12, 0.035, 0.08);
      // a dish on a short boom, two whips
      K.add('steel', rod([0.7, 1.72, -2.3], [1.0, 2.75, -2.6], 0.045, 6)); K.add('hull', put(new THREE.SphereGeometry(0.55, 18, 8, 0, PI * 2, 0, 1.0), 1.02, 2.62, -2.2, -1.15, 0, 0.15)); K.add('steel', rod([1.0, 2.75, -2.6], [1.0, 3.02, -2.9], 0.025, 5));
      K.add('steel', rod([-0.8, 1.7, -2.4], [-1.15, 3.5, -2.7], 0.018, 5, 0.008)); K.add('steel', rod([-0.55, 1.7, -2.4], [-0.6, 3.1, -2.8], 0.018, 5, 0.008));
      // harness: cables over the hull from the frame to the collar
      for (let i = 0; i < 7; i++) { const a = -0.3 + i * 0.52, r = 1.44, z0 = -2.1 + rnd() * 0.4, z1 = 0.1 - rnd() * 0.3, w = 0.12 * (rnd() - 0.5); K.add(i % 3 ? 'rub' : 'copper', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(Math.cos(a) * r, Math.sin(a) * r, z0), V(Math.cos(a + w) * (r + 0.02), Math.sin(a + w) * (r + 0.02), (z0 * 2 + z1) / 3), V(Math.cos(a - w) * (r + 0.05), Math.sin(a - w) * (r + 0.05), (z0 + z1 * 2) / 3), V(Math.cos(a) * r, Math.sin(a) * r, z1)]), 14, 0.032 + rnd() * 0.02, 5)); }
      // the rack for its bottles, under it
      for (const z of [-0.35, -1.05]) { K.add('steel', rod([-1.05, -1.35, z], [1.05, -1.35, z], 0.05, 6)); for (const s of [-1, 1]) K.add('steel', rod([s * 1.05, -1.35, z], [s * 0.95, -0.85, z], 0.05, 6)); for (const r of RACK) K.add('dark', put(tor(0.25, 0.03, 5, 14, PI), r.x, r.y + 0.02, z)); }
      K.flush(j, M);
    }
    // ---- the plates of its back half that blow off for the third form, and the coils they hide
    J.panels = [];
    for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, p = joint(J.core, 0, 0, -1.75), K = kit(); p.userData.a = a; K.add('hull', put(cyl(1.47, 1.47, 1.0, 10, true, a - 0.6 + PI / 2, 1.2), 0, 0, 0, PI / 2, 0, 0)); K.add('band', put(cyl(1.485, 1.485, 0.14, 10, true, a - 0.6 + PI / 2, 1.2), 0, 0, 0.3, PI / 2, 0, 0)); M.hull.side = M.band.side = THREE.DoubleSide; K.flush(p, M); J.panels.push(p); }
    J.bare = joint(J.core, 0, 0, -1.75); { const K = kit(); for (let i = 0; i < 6; i++) K.add('copper', put(tor(1.4, 0.055, 6, 30), 0, 0, -0.42 + i * 0.17)); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; K.add('dark', rod([Math.cos(a) * 1.46, Math.sin(a) * 1.46, -0.5], [Math.cos(a) * 1.46, Math.sin(a) * 1.46, 0.5], 0.04, 6)); } K.flush(J.bare, M); } J.bare.visible = false;
    // ---- the eye: a ball in the collar, the window's frame and panes, the optics behind them
    J.eye = joint(J.core, EYE.x, EYE.y, EYE.z);
    {
      const K = kit(), rb = 1.32, rt = 0.74, d = 0.78, ap = Math.cos(PI / 6);
      K.add('dark', put(new THREE.SphereGeometry(1.3, 28, 18), 0, 0, -0.1, 0, 0, 0, 1, 1, 0.8)); K.add('hull', put(cyl(1.4, 1.34, 0.3, 6), 0, 0, 0.42, PI / 2, 0, 0));
      const bv = [], tv = []; for (let i = 0; i < 6; i++) { const a = i * PI / 3; bv.push([Math.cos(a) * rb, Math.sin(a) * rb, 0.58]); tv.push([Math.cos(a) * rt, Math.sin(a) * rt, 0.58 + d]); }
      const len = Math.hypot((rb - rt) * ap, d), phi = Math.atan2(d, -(rb - rt) * ap), Q = kit();
      for (let i = 0; i < 6; i++) { const n = (i + 1) % 6; K.add('hull', rod(bv[i], tv[i], 0.085, 8)); K.add('dark', rod(bv[i], bv[n], 0.09, 8)); K.add('hull', rod(tv[i], tv[n], 0.075, 8)); K.add('dark', put(new THREE.SphereGeometry(0.095, 10, 8), tv[i][0], tv[i][1], tv[i][2])); const g = put(slab(rb, rt, len, 0.04), 0, rb * ap, 0.58, phi, 0, 0); Q.add('glass', put(g, 0, 0, 0, 0, 0, PI / 6 + i * PI / 3 - PI / 2)); }
      K.add('dark', put(tor(0.6, 0.06, 8, 28), 0, 0, 0.58 + d)); Q.add('glass', put(cyl(0.6, 0.6, 0.04, 24), 0, 0, 0.58 + d, PI / 2, 0, 0)); bolts(K, 'steel', 'z', [0, 0, 0.6 + d], 0.67, 12, 0.022, 0.05);
      K.flush(J.eye, M); Q.flush(J.eye, M, false);
      one(J.eye, new THREE.CircleGeometry(1.22, 40), M.optic, 0, 0, 0.585).castShadow = false;
      // three lenses on a turning plate: it has no one pupil
      J.iris = joint(J.eye, 0, 0, 0.62); const P = kit();
      P.add('dark', put(cyl(0.56, 0.62, 0.14, 30), 0, 0, 0.05, PI / 2, 0, 0));
      for (let i = 0; i < 3; i++) { const a = PI / 2 + i * PI * 2 / 3, x = Math.cos(a) * 0.29, y = Math.sin(a) * 0.29; P.add('steel', put(cyl(0.2, 0.23, 0.26, 20), x, y, 0.2, PI / 2, 0, 0)); P.add('lens', put(new THREE.SphereGeometry(0.165, 16, 10), x, y, 0.3, 0, 0, 0, 1, 1, 0.5)); P.add('steel', put(tor(0.155, 0.022, 6, 20), x, y, 0.345)); P.add('pupil', put(new THREE.SphereGeometry(0.065, 12, 8), x, y, 0.37, 0, 0, 0, 1, 1, 0.5)); }
      P.flush(J.iris, M);
      J.halo = joint(J.eye, 0, 0, 0.75 + d); one(J.halo, new THREE.PlaneGeometry(5, 5), M.halo, 0, 0, 0).castShadow = false;
      // the shutters: six leaves hinged about the window
      J.leaf = [];
      for (let i = 0; i < 6; i++) { const h = joint(J.eye, 0, 0, 0.56); h.rotation.z = PI / 6 + i * PI / 3 - PI / 2; const l = joint(h, 0, rb * ap + 0.13, 0), L = kit(), w0 = rb * 0.97, w1 = 0.62;
        L.add('hull', put(slab(w0, w1, 1.16, 0.06), 0, 0, -0.03)); L.add('foil', put(slab(w0 * 0.93, w1 * 0.9, 1.1, 0.02), 0, 0.03, 0.02)); L.add('band', put(slab(w1 * 1.12, w1 * 0.98, 0.14, 0.08), 0, 1.0, -0.035)); L.add('steel', put(cyl(0.055, 0.055, w0 * 0.8, 8), 0, 0, 0, 0, 0, PI / 2)); L.add('dark', put(box(0.12, 0.9, 0.09, 0.02), 0, 0.5, -0.09)); for (const s of [-1, 1]) L.add('steel', rod([s * 0.4, 0.12, -0.08], [s * 0.2, 0.92, -0.08], 0.028, 6));
        L.flush(l, M); J.leaf.push(l); }
    }
    // ---- the radiators: two leaves each, folded out like a pair of ears
    J.rads = [];
    for (const s of [-1, 1]) {
      const r = { s, j: joint(J.core, s * 1.15, 1.75, -1.5) }, K = kit(), face = (j, k, y) => { K.add(k, put(box(1.7, 1.75, 0.07, 0.015), 0, y, 0)); };
      K.add('steel', put(cyl(0.1, 0.1, 0.9, 10), 0, 0, 0, 0, 0, PI / 2)); K.add('dark', put(box(0.4, 0.3, 0.3, 0.03), 0, 0.08, 0)); K.flush(r.j, M);
      r.a = joint(r.j, 0, 0.2, 0); r.b = joint(r.a, 0, 1.85, 0); r.whole = [];
      for (const j of [r.a, r.b]) { const w = joint(j, 0, 0, 0); face(w, 'rad', 0.95); for (const x of [-0.88, 0.88]) K.add('steel', put(cyl(0.045, 0.045, 1.85, 8), x, 0.95, 0)); for (const y of [0.05, 1.84]) K.add('steel', put(cyl(0.055, 0.055, 1.78, 8), 0, y, 0, 0, 0, PI / 2)); K.flush(w, M); r.whole.push(w); }
      r.tip = joint(r.b, 0, 1.0, 0);
      r.broke = joint(r.a, 0, 0, 0); for (const x of [-0.88, 0.88]) K.add('steel', rod([x, 0, 0], [x * 0.95, x > 0 ? 1.5 : 0.8, 0.12], 0.045, 8)); for (let i = 0; i < 5; i++) K.add('dark', put(slab(0.24, 0.05, 0.35 + rnd() * 0.8, 0.05), -0.66 + i * 0.33, 0.03, 0, rnd() * 0.4 - 0.2, 0, rnd() * 0.3 - 0.15)); K.flush(r.broke, M); r.broke.visible = false;
      J.rads.push(r);
    }
    J.arms = SHO.map((s, i) => armBones(J, M, root, i));
    // ---- the bottles in the rack (a thrown one flies as the same node), the mast's sections and its carriage, the jets
    J.cans = RACK.map(() => { const c = joint(root, 0, 0, 0), K = kit(); K.add('bottle', put(cyl(0.23, 0.23, 0.95, 16), 0, 0, 0)); for (const s of [-1, 1]) K.add('bottle', put(new THREE.SphereGeometry(0.23, 16, 8, 0, PI * 2, 0, PI / 2), 0, s * 0.475, 0, s > 0 ? 0 : PI, 0, 0)); K.add('steel', put(cyl(0.05, 0.07, 0.2, 8), 0, 0.76, 0)); K.add('steel', put(tor(0.09, 0.02, 5, 12), 0, 0.84, 0, PI / 2, 0, 0)); K.add('hull', put(cyl(0.236, 0.236, 0.2, 16), 0, 0.12, 0)); K.flush(c, M); return c; });
    J.mast = [];
    for (let i = 0; i < MAST_N; i++) { const m = joint(root, 0, 0, 0), r = 0.36 - i * 0.022, K = kit(); K.add(i % 2 ? 'steel' : 'hull', put(cyl(r, r, MAST_L, 16), 0, 0, 0)); for (const y of [-1, 1]) K.add('dark', put(cyl(r + 0.05, r + 0.05, 0.16, 16), 0, y * (MAST_L / 2 - 0.08), 0)); for (let k = 0; k < 3; k++) { const a = k / 3 * PI * 2; K.add('dark', put(box(0.05, MAST_L - 0.3, 0.05, 0.01), Math.cos(a) * r, 0, Math.sin(a) * r)); } K.flush(m, M); J.mast.push(m); }
    J.car = joint(root, 0, 0, 0); { const K = kit(); K.add('dark', put(box(2.6, 0.3, 1.7, 0.05), 0, -0.2, 0)); K.add('hull', put(box(2.1, 0.22, 1.3, 0.05), 0, -0.44, 0)); K.add('steel', put(cyl(0.55, 0.42, 0.35, 20), 0, -0.68, 0)); for (const s of [-1, 1]) for (const z of [-0.6, 0.6]) K.add('steel', put(cyl(0.2, 0.2, 0.16, 14), s * 1.05, -0.08, z, 0, 0, PI / 2)); for (const s of [-1, 1]) K.add('red', put(box(0.12, 0.08, 0.3, 0.02), s * 1.1, -0.4, 0)); K.flush(J.car, M); }
    J.jets = joint(J.core, 0, 0, 0); for (const [x, z] of [[-1.15, 0.5], [1.15, 0.5], [-1.15, -2.35], [1.15, -2.35]]) for (const r of [0, PI / 2]) one(J.jets, new THREE.PlaneGeometry(0.55, 2.6), M.jet, x, -1.55, z, 0, r, 0).castShadow = false; J.jets.visible = false;
    // ---- its light: six beams (four along the floor, one between two hands, one from the eye), ten sheets
    const bg = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), sg = new THREE.PlaneGeometry(1, 1); sg.translate(0, 0.5, 0);
    J.beams = []; for (let i = 0; i < 6; i++) { const b = joint(root, 0, 0, 0); for (const [m, k] of [[M.beamC, 0.26], [M.beamG, 0.5], [M.beamG, 0.8], [M.beamG, 1.15]]) { const q = one(b, bg, m, 0, 0, 0); q.scale.set(k, 1, k); q.castShadow = false; q.renderOrder = 8; } b.visible = false; J.beams.push(b); }
    J.sheets = []; for (let i = 0; i < LINES * 2; i++) { const b = joint(root, 0, 0, 0); for (const x of [-0.5, 0, 0.5]) { const q = one(b, sg, M.sheet, x, 0, 0, 0, PI / 2, 0); q.castShadow = false; q.renderOrder = 7; } b.visible = false; J.sheets.push(b); }
    J.sig = joint(root, 0, 0, 0); J.sig2 = joint(root, 0, 0, 0);
    J.height = 8.4;
    return J;
  }
  function applyVariant(J, k) {
    const v = VARS[(k | 0) % VARS.length], M = J.M; J.v = v;
    M.hull.color.set(v.hull); M.foil.color.set(v.foil); M.band.color.set(v.band); M.strip.emissive.setHex(v.eye); M.head.emissive.setHex(v.eye); M.eyeC.setHex(v.eye); M.beamCol.setHex(v.beam);
    M.halo.color.setHex(v.eye); M.sheet.color.setHex(v.beam); M.beamG.color.setHex(v.beam); M.beamC.color.copy(M.beamCol).lerp(new THREE.Color(1, 1, 1), 0.7).multiplyScalar(1.5);
  }
  // in extra's last hall all of them are sunk to one dark hue (bossabyss.js): there its bands, its foil's edges and its jets burn in the light of
  // its own look, so that one of a group is known from the next
  const _dc = new THREE.Color();
  function deepLook(J, k) {
    const M = J.M; _dc.setHex(J.v.beam); M.band.emissive.copy(_dc); M.band.emissiveIntensity = 1.5 * k; M.foil.emissive.copy(_dc); M.foil.emissiveIntensity = 0.5 * k; M.hull.emissive.copy(_dc); M.hull.emissiveIntensity = 0.1 * k; M.jet.color.copy(_dc);
  }
  // ---- a bone set down in the root's space: from a to b (world), its x kept to n
  const _x = V(), _y = V(), _z = V(), _bm = new THREE.Matrix4(), _wq = new THREE.Quaternion(), _iq = new THREE.Quaternion(), _t = V();
  function bone(root, n, a, dir, nx) {
    _y.copy(dir).negate().normalize(); _x.copy(nx).addScaledVector(_y, -nx.dot(_y)); if (_x.lengthSq() < 1e-5) _x.set(1, 0, 0).addScaledVector(_y, -_y.x); _x.normalize(); _z.crossVectors(_x, _y);
    _wq.setFromRotationMatrix(_bm.makeBasis(_x, _y, _z)); n.quaternion.copy(_iq.copy(root.quaternion).invert().multiply(_wq)); n.position.copy(root.worldToLocal(_t.copy(a)));
  }
  // an arm reached so its tool's end is at tip, the tool lying along dir, the elbow out toward pole and never under the floor (fy)
  const _S = V(), _W = V(), _D = V(), _P = V(), _E = V(), _N = V(), _F = V(), _side = V();
  function reach(J, a, tip, dir, pole, fy) {
    _S.copy(a.sho).applyMatrix4(J.core.matrixWorld); _W.copy(tip).addScaledVector(dir, -TL); _D.subVectors(_W, _S);
    let d = _D.length() || 1e-3; const mx = L1 + L2 - 0.03; _D.multiplyScalar(1 / d); if (d > mx) { d = mx; } d = Math.max(d, 0.6); _W.copy(_S).addScaledVector(_D, d);
    const u = (L1 * L1 + d * d - L2 * L2) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - u * u));
    _P.copy(pole); _side.set(0, 1, 0);
    for (let i = 0; i < 7; i++) { _P.addScaledVector(_D, -_P.dot(_D)); if (_P.lengthSq() < 1e-5) _P.set(0.01, 1, 0).addScaledVector(_D, -_D.y); _P.normalize(); _E.copy(_S).addScaledVector(_D, u).addScaledVector(_P, h); if (_E.y > fy + 0.42) break; _P.addScaledVector(_side, 0.35); }
    _N.crossVectors(_D, _P).normalize();
    bone(J.root, a.up, _S, _F.subVectors(_E, _S), _N); bone(J.root, a.fo, _E, _F.subVectors(_W, _E), _N); bone(J.root, a.to, _W, dir, _N);
    (a.elW || (a.elW = V())).copy(_E); (a.wrW || (a.wrW = V())).copy(_W); (a.tipW || (a.tipW = V())).copy(_W).addScaledVector(dir, TL);
    a.lit.position.copy(a.to.position); a.lit.quaternion.copy(a.to.quaternion); _t.set(0, -0.95, 0).applyQuaternion(a.to.quaternion); a.lit.position.add(_t);
  }
  function leaves(J, k) { for (const l of J.leaf) l.rotation.x = 2.24 - 1.72 * k; }
  function poseRads(J, k, sway) { for (const r of J.rads) { r.j.rotation.set(-0.12 + 0.25 * (1 - k), 0, -r.s * (0.3 + 0.32 * k)); r.a.rotation.x = -(1 - k) * 1.25 + (sway || 0); r.b.rotation.x = (1 - k) * 2.7 - 0.12 * k; } }
  // asleep under the roof (roof: how high it is): shut, folded, its arms drawn up
  const NAP = [[V(-1.5, -2.5, 1.3), V(-1, -0.2, 0.4)], [V(1.5, -2.5, 1.3), V(1, -0.2, 0.4)], [V(-1.3, -1.9, -2.3), V(-1, 0.3, -0.5)], [V(1.3, -1.9, -2.3), V(1, 0.3, -0.5)]];
  function mastAt(J, top) {
    // the sections slid over each other between the socket and the carriage (top: the roof's height in the world, 0: no roof)
    const on = top > 0, s = _S.copy(SOCK).applyMatrix4(J.core.matrixWorld); J.car.visible = on; J.root.updateMatrixWorld(true);
    if (on) { J.car.position.copy(J.root.worldToLocal(_t.set(J.root.position.x, top, J.root.position.z))); J.car.quaternion.identity(); }
    const b = _E.copy(s), t = _W.set(J.root.position.x, top - 0.7, J.root.position.z), D = _D.subVectors(t, b), len = D.length(), n = Math.min(MAST_N, Math.max(1, Math.ceil((len - 0.4) / (MAST_L - 0.35))));
    for (let i = 0; i < MAST_N; i++) { const m = J.mast[i]; m.visible = on && i < n && D.y > 0.5; if (!m.visible) continue; const y = n === 1 ? len / 2 : MAST_L / 2 - 0.15 + (len - MAST_L + 0.3) * i / (n - 1); bone(J.root, m, _P.copy(b).addScaledVector(D, y / len), _F.copy(D).negate(), _N.set(1, 0, 0)); }
  }
  function poseNap(J, roof) {
    J.core.position.y = roof > 0 ? Math.max(H0, roof - 3.4) : H0 + 4; J.core.rotation.set(0.1, 0, 0); J.eye.rotation.set(0.5, 0, 0); leaves(J, 0); poseRads(J, 0); J.root.updateMatrixWorld(true);
    J.arms.forEach((a, i) => { const t = NAP[i][0].clone().applyMatrix4(J.core.matrixWorld), p = NAP[i][1].clone().transformDirection(J.core.matrixWorld); reach(J, a, t, V(0, -1, 0), p, 0); });
    J.cans.forEach((c, i) => rackCan(J, c, i)); mastAt(J, roof);
  }
  function rackCan(J, c, i) { c.position.copy(J.root.worldToLocal(_t.copy(RACK[i]).applyMatrix4(J.core.matrixWorld))); c.quaternion.copy(J.core.quaternion).multiply(_wq.setFromAxisAngle(_x.set(1, 0, 0), PI / 2)); c.scale.setScalar(1); c.visible = true; }

  function roofOver(w, x, z, y0) { if (!w || !w.raycast) return 0; const h = w.raycast(V(x, y0 || 6, z), V(0, 1, 0), 40); return h && h.point.y > 7 ? h.point.y : 0; }

  function setup() {
    const BS = G.bosses, U = G.U; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    const Pl = () => G.player, C = () => G.combat, FX = () => G.fx, VX = () => G.vfx;
    const sfx = (fn, ...a) => { try { if (G.sfx[fn]) G.sfx[fn](...a); } catch (e) { /* no sound */ } };
    const shapesOff = (g) => g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    const T0 = V(), T1 = V(), T2 = V(), T3 = V(), Q0 = new THREE.Quaternion(), YV = V(0, 1, 0), DOWN = V(0, -1, 0);
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = U.clamp;
    const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
    const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

    class StationBoss extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = [NUM.p2, NUM.p3];
        this.bloodColor = 0x1a1c20;
        this.S = { radius: NUM.radius, speed: NUM.speed, stride: 3, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root)), w = world;
        J.anim = (b, dt) => b.animate(dt);
        this.variant = 0; applyVariant(J, 0);
        this.pos.set(w.arenaCenter.x, 0, w.arenaCenter.z - 6); this.yaw = 0;
        if (w.fbStationProps) { for (const pr of w.fbStationProps) { if (pr.parent) pr.parent.remove(pr); shapesOff(pr); } w.fbStationProps = null; }
        const H = [
          { n: J.eye, r: 1.05, part: 'eye', o: V(0, 0, 0.85) },
          { n: J.core, r: 1.5, part: 'body', o: V(0, 0.05, -0.7) },
          { n: J.core, r: 1.3, part: 'body', o: V(0, 0.05, -2.0) },
          { n: J.core, r: 0.8, part: 'body', o: V(0, 1.55, -0.9) },
        ];
        for (const a of J.arms) { H.push({ n: a.up, r: 0.5, part: 'arm', o: V(0, -2.2, 0) }, { n: a.fo, r: 0.55, part: 'arm', o: V(0, -0.2, 0) }, { n: a.fo, r: 0.5, part: 'arm', o: V(0, -2.4, 0) }, { n: a.to, r: 0.5, part: 'arm', o: V(0, -0.5, 0) }); }
        this.main = this.part({ name: def.name, hitW: H, blood: this.bloodColor, radius: NUM.radius, height: 7 });
        this.main.dmgMul = (info) => this.dmgMulOf(info);
        // the two radiators: parts of their own
        this.rads = J.rads.map((r, i) => {
          const hpI = Math.round(this.maxHp * NUM.radHp);
          const p = this.part({ name: '放熱板', shared: false, hp: hpI, maxHp: hpI, hitW: [{ n: r.a, r: 0.85, part: 'body', o: V(0, 0.95, 0) }, { n: r.b, r: 0.85, part: 'body', o: V(0, 0.95, 0) }], radius: 0.9, height: 3 });
          let own = hpI;
          Object.defineProperty(p, 'hp', { configurable: true, get: () => own, set: (v) => { const d = own - v; own = v; if (d > 0 && !this.dead && this.hp > 1) this.hp = this.toGate(Math.max(1, this.hp - d * NUM.radLeak)); } });
          p.die = () => { if (!p.alive) return false; p.alive = false; this.radBroken(i); return true; };
          return p;
        });
        this.state = 'intro'; this.introT = 0; this.cd = 2.2; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1;
        this.minions = []; this.lastK = null; this.lastAt = {}; this.armAt = 0; this.mv = 0; this.roofT = 0; this.fired = [];
        this.roof = roofOver(w, this.pos.x, this.pos.z); this.napY = this.roof > 0 ? Math.max(H0, this.roof - 3.4) : H0 + 9;
        // the pose: what each part wants (T) and where it is (A). H: how high the core hangs; eyY, eyP: where the eye looks; sh: the shutters
        this.T = { H: this.napY, pitch: 0.1, roll: 0, twist: 0, eyY: 0, eyP: 0.5, sh: 0, rad: 0, jaw: 0.2, spin: 0 };
        this.A = Object.assign({}, this.T); this.k = { H: 2.4, eye: 6 };
        this.arms = J.arms.map((a) => ({ a, tip: V(), dir: V(0, -1, 0), pole: V(a.s, 0.4, 0), wt: V(), wd: V(0, -1, 0), wp: V(a.s, 0.4, 0), k: 6, lit: 0, fy: 0 }));
        this.cans = J.cans.map((n, i) => ({ n, i, mode: 'rack', p: V(), v: V(), t: 0, arm: -1, back: 0 }));
        this.look = { eye: 0, heat: 0, wake: 0, warn: 0, flick: 0 };
        this.irisA = 0; this.blinkT = 3;
        this.place(true);
        if (typeof world.query !== 'function') { this.roof = 0; this.napY = H0; this.state = 'fight'; this.phase = 2; this.t = 1.2; this.idlePose(0.016); this.T.sh = 1; Object.assign(this.A, this.T); this.snapArms(); Object.assign(this.look, { eye: 1, wake: 1 }); this.phase = 1; }
        else { this.napPose(); Object.assign(this.A, this.T); this.snapArms(); }
        this.animate(0);
        this.updateHits();
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant); }
      dispose() { super.dispose(); shapesOff(this.root); }
      extraDispose() { sfx('elecHumStop', 'fbs' + (this.mbI | 0), 0.3); }
      // ---------------------------------------------------------------- what the bar says, what a blow does
      phaseText() {
        const a = this.act, k = a && a.k;
        if (this.state === 'stun') return '💫 放熱板が割れた — 総攻撃！';
        if (this.state === 'cool') return '🔥 過熱 — 観測窓が弱点（被ダメージ+150%）';
        const HINT = { swipe: '⚠ 薙ぎ払い — 跳べ', stab: '⚠ 突き刺し — 円から出ろ', grid: '⚠ レーザーの格子 — 升目の中へ', gaze: '⚠ 照射 — 横へ避けろ', hurl: '⚠ ボンベ — 円から出ろ', wire: a && a.high ? '⚠ 高い光線 — しゃがめ' : '⚠ 低い光線 — 跳べ', drop: a && a.down ? '👁 観測窓が目の前だ' : '⚠ 落下 — 円から出て衝撃は跳べ', cross: '⚠ 回る光線 — 跳べ' };
        if (k && HINT[k]) return HINT[k];
        return this.phase >= 3 ? '観測窓がむき出し（弱点+50%）' : this.rads.some((p) => p.alive) ? '背の放熱板を壊すと怯む　|　開いた観測窓が弱点' : '開いた観測窓が弱点';
      }
      eyeOpen() { return this.phase >= 3 || this.A.sh > 0.6; }
      dmgMulOf(info) {
        const p = info && info.part, N = NUM.mul;
        let m = p === 'eye' ? (this.state === 'cool' ? N.hot : this.eyeOpen() ? N.eye : 1) : p === 'arm' ? N.arm : 1;
        if (this.phase >= 3 && p !== 'arm') m *= N.bare;
        if (this.state === 'stun') m *= N.stun;
        return m;
      }
      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt; this._dt = dt;
        if (!this._placed) { this._placed = 1; this.roof = roofOver(this.world, this.pos.x, this.pos.z); this.place(true); this.napPose(); this.snapArms(); } // (a group's guardian is moved aside after it is made: multiboss.js)
        const P = Pl(), frac = this.hp / this.maxHp;
        if (this.state !== 'intro' && this.state !== 'shift') { if (this.phase === 1 && frac <= NUM.p2) this.beginShift(2); else if (this.phase === 2 && frac <= NUM.p3) this.beginShift(3); }
        this.minions = this.minions.filter((e) => e.alive);
        if (this.graceT > 0) this.graceT -= dt;
        this.mv = 0; this.k.H = 2.4; this.k.eye = 6; for (const m of this.arms) { m.k = 6; m.lit = 0; }
        this.beamsOff();
        // (an attack set from outside - tests/bosstest.js - is run at once, whatever it was doing)
        if (this.act && this.state !== 'fight') { this.state = 'fight'; Object.assign(this.look, { eye: 1, wake: 1 }); }
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'stun') this.updStun(dt);
        else if (this.state === 'cool') this.updCool(dt);
        else if (this.act) this.runAct(dt);
        else {
          this.idlePose(dt);
          const dh = this.playerDistH(), ux = (P.pos.x - this.pos.x) / (dh || 1), uz = (P.pos.z - this.pos.z) / (dh || 1);
          this.face(P.pos, dt, NUM.turn * this.speedK);
          // (it drifts round you as it waits: it has no feet to keep still)
          const side = Math.sin(this.t * 0.35) * 0.45;
          if (dh > NUM.range) this.stepMove(ux - uz * side, uz + ux * side, NUM.speed * this.speedK, dt);
          else if (dh < 4.5) this.stepMove(-ux, -uz, NUM.speed * 0.6, dt);
          else this.stepMove(-uz * side, ux * side, NUM.speed * 0.6, dt);
          this.cd -= dt * this.speedK * this.tempo;
          if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
        }
        const lost = (this._hp0 ?? this.hp) - this.hp; this._hp0 = this.hp;
        this._jolt = Math.max(0, (this._jolt || 0) - dt * 3) + Math.max(0, lost / this.maxHp - 0.002) * 12;
        if (this._jolt > 0.02 && !this._jk) { this._jk = 1; this.A.pitch -= Math.min(0.12, this._jolt * 0.6); this.A.roll += (Math.random() - 0.5) * Math.min(0.2, this._jolt); }
        if (this._jolt <= 0.01) this._jk = 0;
        this.updCans(dt);
        this.animate(dt);
        this.updateHits();
        this.bar();
      }
      stepMove(dx, dz, sp, dt) { const ox = this.pos.x, oz = this.pos.z, hit = this.groundMove(dx, dz, sp, dt, NUM.radius); this.mv = Math.hypot(this.pos.x - ox, this.pos.z - oz) / Math.max(dt, 1e-4) / NUM.speed; this.mvx = this.pos.x - ox; this.mvz = this.pos.z - oz; return hit; }
      place(now) { this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.yaw; if (now) this.root.updateMatrixWorld(true); }
      fwd(o) { return (o || T0).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      // a place given from its own middle on the floor (x to its left as it faces you is +, z ahead, y over the floor), in the world
      loc(o, x, y, z) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return o.set(this.pos.x + x * c + z * s, y, this.pos.z - x * s + z * c); }
      ldir(o, x, y, z) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return o.set(x * c + z * s, y, -x * s + z * c).normalize(); }
      partW(j, x, y, z) { j.updateWorldMatrix(true, false); return V(x, y, z).applyMatrix4(j.matrixWorld); }
      eyeW(o) { return (o || V()).set(0, 0, 1.45).applyMatrix4(this.J.eye.matrixWorld); }
      // an arm sent somewhere: its tool's tip to (x, y, z) from its own middle, the tool along (dx, dy, dz), the elbow toward (px, py, pz)
      arm(i, x, y, z, dx, dy, dz, px, py, pz, k) { const m = this.arms[i]; this.loc(m.wt, x, y, z); this.ldir(m.wd, dx, dy, dz); this.ldir(m.wp, px, py, pz); if (k) m.k = k; return m; }
      armTo(i, p, dx, dy, dz, k, up) { const m = this.arms[i]; m.wt.copy(p); this.ldir(m.wd, dx, dy, dz); this.ldir(m.wp, m.a.s, up ?? 1, 0); if (k) m.k = k; return m; }
      snapArms() { for (const m of this.arms) { m.tip.copy(m.wt); m.dir.copy(m.wd); m.pole.copy(m.wp); } }
      nArms() { return this.phase >= 2 ? 4 : 2; }
      // the arms at rest: the front pair held out before it, the hands half open and never still; the back pair folded until the second form
      restArms(from) {
        const t = this.t, H = this.A.H;
        for (let i = from || 0; i < 4; i++) {
          const s = i % 2 ? 1 : -1, b = i * 1.7, fl = Math.sin(t * 0.9 + b) * 0.28, f2 = Math.cos(t * 0.63 + b * 1.3) * 0.3;
          if (i < 2) this.arm(i, s * (3.1 + f2 * 0.5), 1.35 + fl, 4.0 + f2, -s * 0.25, -0.9, 0.35, s, 0.55, 0.1);
          else if (this.phase >= 2) this.arm(i, s * (4.9 + fl * 0.6), 1.9 + f2, 0.2 + fl, s * 0.35, -0.9, 0.2, s * 0.5, 0.9, -0.6);
          else this.arm(i, s * 1.5, H - 1.0, -2.9, 0, -1, -0.1, s, 0.75, -0.5);
        }
      }
      idlePose(dt) {
        const T = this.T, t = this.t, lk = this.look;
        T.H = H0 + Math.sin(t * 0.8) * 0.16; T.pitch = 0.06 + this.mv * 0.1; T.roll = Math.sin(t * 0.55) * 0.035; T.twist = Math.sin(t * 0.37) * 0.06; T.rad = 1; T.jaw = 0.45 + Math.sin(t * 1.1) * 0.2; T.spin = 0.4;
        this.blinkT -= dt; if (this.blinkT < -0.14) this.blinkT = 2.5 + Math.random() * 3.5;
        T.sh = this.blinkT < 0 ? 0 : 0.42; this.restArms(0);
        lk.eye = 1; lk.warn = 0; lk.flick = 0; lk.heat = Math.max(this.rads.some((p) => !p.alive) ? 0.25 : 0.08, lk.heat - dt * 0.35);
      }
      napPose() {
        const T = this.T; T.H = this.napY; T.pitch = 0.1; T.roll = T.twist = 0; T.sh = 0; T.rad = 0; T.eyP = 0.5; T.eyY = 0;
        NAP.forEach(([t, p], i) => { this.arm(i, t.x, this.napY + t.y, t.z, 0, -1, 0, p.x, p.y, p.z); });
      }
      // ---------------------------------------------------------------- the states
      updIntro(dt) {
        const k = (this.introT += dt), T = this.T, lk = this.look, P = Pl();
        // its lamps come on, the shutters open on you, then it is let down and its arms come out
        lk.wake = clamp((k - 0.2) / 1.0, 0, 1); lk.eye = k < 0.9 ? 0 : k < 1.4 ? (Math.random() < 0.5 ? 1 : 0.1) : 1; lk.flick = k < 1.5 ? 0.6 : 0;
        if (k < 1.5) { this.napPose(); if (k > 1.0) { T.sh = 1; } }
        if (!this._s1 && k > 0.25) { this._s1 = 1; sfx('mech', 'boltBack', 0, 1.6); sfx('elecSnap', this.pos.clone().setY(this.napY), 'warn'); }
        if (!this._s2 && k > 1.1) { this._s2 = 1; sfx('plantFoeNet', this.pos.clone().setY(this.napY), 'mWind'); sfx('hiss', this.pos.clone().setY(this.napY), 1.2); FX().smoke(this.pos.clone().setY(this.napY + 1.5), 16, 1.8, 0xd8dce0, -0.8, 1.8); }
        if (k >= 1.5) { this.idlePose(dt); T.sh = 1; this.k.H = 1.7; for (const m of this.arms) m.k = 2.6; this.face(P.pos, dt, 1.2); }
        if (!this._s3 && k > 3.1) { this._s3 = 1; sfx('monster', this.pos.clone().setY(6), 'roar', 0.55, 1.1); sfx('alarm'); P.addShake(0.45); lk.warn = 1; G.ui.banner && G.ui.banner(this.def.name, '— 当直はまだ終わっていない —', true); }
        if (k > 4.2) { this.state = 'fight'; this.cd = 1.0; lk.warn = 0; }
      }
      beginShift(n) {
        this.endAct(true); this.phase = n; this.state = 'shift'; this.shiftT = 0; this.speedK = n >= 3 ? 1.2 : 1.08;
        sfx('monster', this.pos.clone().setY(6), 'roar', 0.5, 1.2); sfx('alarm'); Pl().addShake(0.5);
        if (n === 2) G.ui.toast('⚠ 予備の作業腕が開いた', 'warn'); else G.ui.toast('💥 鎧戸が吹き飛んだ — 観測窓がむき出しだ', 'warn');
      }
      updShift(dt) {
        const k = (this.shiftT += dt), T = this.T, lk = this.look;
        this.idlePose(dt); T.H = H0 + 0.7; T.pitch = -0.12 + Math.sin(k * 11) * 0.04; T.roll = Math.sin(k * 8) * 0.07; T.sh = this.phase === 3 ? 1 : 0.1; lk.warn = 1; lk.eye = Math.random() < 0.3 ? 0.3 : 1.5; lk.heat = Math.min(1, k * 0.5);
        if (Math.random() < dt * 7) FX().sparks(this.partW(this.J.core, U.rand(-1.3, 1.3), U.rand(-0.8, 1.6), U.rand(-2.2, 0.5)), null, 6, 0xffe0b8, 7);
        // the back pair thrown wide, the front pair up
        const e = ease((k - 0.5) / 0.8);
        for (const i of [0, 1]) { const s = i ? 1 : -1; this.arm(i, s * 5.0, 3.0 + 2.2 * e, 3.4, s * 0.6, 0.35, 0.5, s, 0.5, -0.2); }
        for (const i of [2, 3]) { const s = i === 3 ? 1 : -1; if (e > 0) this.arm(i, s * (1.5 + 5.2 * e), 3.7 + 2.4 * e, -2.9 + 2.6 * e, s * 0.9, 0.1, 0.2, s * 0.4, 0.9, -0.5, 7); }
        if (this.phase === 2 && !this._p2 && k > 0.5) { this._p2 = 1; for (const s of [-1, 1]) { FX().smoke(this.partW(this.J.core, s * 1.8, 0.2, -1.8), 14, 1.3, 0xdfe4e8, 0.4, 1.6); } sfx('mech', 'boltBack', 0, 1.6); sfx('hiss', this.pos.clone().setY(5), 1.0); }
        if (this.phase === 3 && !this._p3 && k > 1.0) {
          this._p3 = 1; const J = this.J;
          for (const l of J.leaf) { const p = l.localToWorld(V(0, 0.6, 0)); l.visible = false; FX().debris(p, J.M.hull, 3, 0.4, 9); }
          for (const pj of J.panels) { pj.visible = false; const a = pj.userData.a, p = this.partW(J.core, Math.cos(a) * 1.5, Math.sin(a) * 1.5, -1.75); FX().explosion(p, 1.8, 0xffb070, { decal: false }); FX().debris(p, J.M.hull, 6, 0.4, 10); }
          J.bare.visible = true; sfx('explosion', this.pos.clone().setY(5), 1.4); Pl().addShake(0.8); FX().flash(this.pos.clone().setY(5), 0xffd8b0, 110, 0.3, 28);
        }
        if (k > 2.5) { this.state = 'fight'; lk.warn = 0; this.cd = 0.6; this.recover(0.6); }
      }
      radBroken(i) {
        const r = this.J.rads[i], c = r.a.localToWorld(V(0, 1.2, 0));
        for (const w of r.whole) w.visible = false; r.broke.visible = true;
        FX().explosion(c, 1.8, 0xffa060, { decal: false }); FX().sparks(c, null, 22, 0xffe0b0, 9); FX().debris(c, this.J.M.rad, 10, 0.4, 9); FX().smoke(c, 14, 1.6, 0xe4e8ec, 1.5, 2); sfx('shieldBreak', c); sfx('hiss', c, 1.4);
        if (this.dead || this.state === 'intro' || this.state === 'shift') return;
        this.endAct(true); this.state = 'stun'; this.stunT = NUM.stun; G.ui.toast(`💫 ${this.def.name}の放熱板が割れた！ 好機だ`, 'good');
      }
      slack(k) { for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1; if (i > 1 && this.phase < 2) continue; this.arm(i, s * (i < 2 ? 2.6 : 3.4), 0.35, i < 2 ? 2.9 : -1.4, s * 0.2, -0.75, 0.4, s, 0.3, i < 2 ? 0.2 : -0.4, k); } }
      updStun(dt) {
        const T = this.T, lk = this.look; this.stunT -= dt; this.idlePose(dt);
        T.H = 2.95 + Math.sin(this.t * 2.1) * 0.05; T.pitch = 0.3; T.roll = 0.16 * Math.sin(this.t * 1.7); T.sh = 1; T.spin = 0; this.slack(4); lk.eye = Math.random() < 0.4 ? 0.15 : 0.8; lk.flick = 1; this.k.H = 4;
        if (Math.random() < dt * 7) { const r = U.pick(this.J.rads); FX().sparks(r.a.localToWorld(V(0, 0.4, 0)), null, 5, 0xffe0b0, 6); }
        if (this.stunT <= 0) { this.state = 'fight'; lk.flick = 0; this.recover(1.2); }
      }
      updCool(dt) {
        const T = this.T, lk = this.look; this.coolT -= dt; this.idlePose(dt);
        T.H = 2.85 + Math.sin(this.t * 1.6) * 0.06; T.pitch = 0.14; T.sh = 1; T.rad = 1; T.spin = 0; this.slack(3); lk.heat = 1; lk.eye = 1.7; lk.flick = 0.35; lk.warn = 0; this.k.H = 3; this.k.eye = 1.5;
        if (Math.random() < dt * 9) FX().smoke(this.partW(this.J.core, U.rand(-1.3, 1.3), 1.6, U.rand(-2.2, 0.2)), 2, 1.1, 0xe8ecef, 2.6, 1.5);
        if (Math.random() < dt * 4) FX().sparks(this.partW(this.J.eye, U.rand(-0.7, 0.7), U.rand(-0.7, 0.7), 1.3), null, 3, 0xffc890, 4);
        if (this.coolT <= 0) { this.state = 'fight'; lk.heat = 0.4; this.recover(0.5); }
      }
      // ---------------------------------------------------------------- choosing
      choose(dh) {
        const free = !BS.bigFree || BS.bigFree(this), since = (k) => this.t - (this.lastAt[k] ?? -99);
        const list = BS.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || a.k === 'swipe') && !(a.k === 'dispatch' && (this.minions.length || since(a.k) < 28)) && !(a.gap && since(a.k) < a.gap)), dh);
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.k === this.lastK ? 0.2 : 1) * (a.heavy && BS.heavyMul ? BS.heavyMul() : 1);
        let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0]; for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.startAct(pick);
      }
      startAct(spec) { this.act = Object.assign({ t: 0, step: 0 }, spec); this.lastK = spec.k; this.lastAt[spec.k] = this.t; }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      endAct(quiet) {
        const a = this.act; this.act = null; this.beamsOff();
        if (a && quiet) { BS.callOff(this); for (const c of this.cans) if (c.mode !== 'rack') this.canBack(c); }
        this.look.warn = 0;
        if (!quiet) this.cd = NUM.cd[Math.min(2, this.phase - 1)];
      }
      end(cd) { this.endAct(true); this.cd = cd ?? NUM.cd[Math.min(2, this.phase - 1)]; }
      runAct(dt) {
        const a = this.act, rate = this.atkRate(); G.fx.teleK = rate; let done = false;
        this.idlePose(dt);
        try { a.t += dt * rate; done = this['a_' + a.k] ? this['a_' + a.k](a, dt * rate, dt) : true; } finally { G.fx.teleK = 1; }
        if (done && this.act === a) this.endAct(false);
      }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src || 'aoe', pos, elem); }
      kick(from, h, up) { const P = Pl(), k = T3.copy(P.pos).sub(from).setY(0); if (k.lengthSq() < 1e-4) k.set(1, 0, 0); P.vel.addScaledVector(k.normalize(), h); P.vel.y = Math.max(P.vel.y, up); }
      arenaClamp(p, m) { const w = this.world; m = m || 3; p.x = clamp(p.x, m, w.W - m); p.z = clamp(p.z, m, (w.arenaD || w.D) - m); return p; }
      // ---------------------------------------------------------------- its light
      beamsOff() { for (const b of this.J.beams) b.visible = false; for (const b of this.J.sheets) b.visible = false; }
      beam(i, a, b, r) {
        const n = this.J.beams[i], d = T2.subVectors(b, a), len = d.length(); if (len < 0.05) { n.visible = false; return; }
        d.multiplyScalar(1 / len); n.visible = true; n.position.copy(this.root.worldToLocal(T3.copy(a).addScaledVector(d, len / 2))); Q0.setFromUnitVectors(YV, d); n.quaternion.copy(this.root.quaternion).invert().multiply(Q0); n.scale.set(r, len, r);
      }
      // where a beam from a along d ends: at the first wall, or as far as it goes
      ends(a, d, far) { const h = this.world.raycast ? this.world.raycast(a, d, far) : null; return h ? h.t : far; }

      // ---------------------------------------------------------------- the attacks
      // the sweep: it sinks, lays one forearm along the floor and swings it across its front (jump it). The third form: and back with the other
      a_swipe(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, SW = 0.5; a.dir = a.dir || (Math.random() < 0.5 ? 1 : -1); const fy = this.swingY(a, W), i = a.dir > 0 ? 1 : 0, s = a.dir, R = a.r;
        const lay = (an, y, k) => { const r = R - 0.4, m = this.arms[i]; this.arm(i, Math.sin(an) * r, y, Math.cos(an) * r, Math.sin(an), -0.1, Math.cos(an), Math.sin(an + s * 0.35), -0.9, Math.cos(an + s * 0.35), k); m.fy = fy; };
        T.H = 3.7; T.sh = 0.2; this.k.H = 4.5;
        if (a.t < W) {
          this.face(P.pos, rdt, 2.4); const e = ease(a.t / W * 1.4); T.twist = 0.45 * s * e; T.roll = -0.12 * s * e; T.pitch = 0.14;
          lay(s * (0.7 + 0.95 * e), fy + 2.2 - 1.5 * ease((a.t / W - 0.45) * 2), 7);
          const c = this.pos.clone().setY(0); if (!a.tc) { a.tc = G.fx.telegraph(c, R, W - a.t, COL.phys, [this.yaw, 1.4]); sfx('attackWind', this.pos.clone().setY(4), true); sfx('plantFoeNet', this.pos.clone().setY(4), 'mMove'); } else G.fx.teleMove(a.tc, c, this.yaw);
          return false;
        }
        const q = (a.t - W) / SW;
        if (q <= 1) {
          const e = ease(q); T.twist = 0.45 * s * (1 - 2 * e); T.roll = 0.1 * s; T.pitch = 0.18; lay(s * (1.65 - 3.3 * e), fy + 0.5, 60); this.arms[i].now = 1;
          if (!a.sw) { a.sw = 1; sfx('whoosh', 0.8, 1.1); }
          const m = this.arms[i].a, g = m.elW, tip = m.tipW;
          if (g && a.sw > 1) this.each(a, a.n || 1, { hitP: false, _sw: null }, () => { if (!a.hitP && this.swung(a, g, tip, 0.85) && this.swept(a, 0.75)) { a.hitP = true; this.hit(a.dmg, 'melee', tip.clone(), null); this.kick(this.pos, 8, 3.5); FX().sparks(P.pos.clone().setY(P.pos.y + 0.6), null, 10, 0xffe0c0, 8); sfx('impact', tip.clone(), 'metal'); } });
          a.sw = 2;
          if (tip && Math.random() < 0.6) { FX().sparks(V(tip.x, fy + 0.1, tip.z), YV, 3, 0xffd8a8, 5); FX().dust(V(tip.x, fy + 0.05, tip.z), YV, 0x8a8c90, 2); }
          return false;
        }
        if ((a.combo || 1) > (a.n || 1)) { a.n = (a.n || 1) + 1; a.t = W * 0.35; a.dir = -a.dir; a.tc = null; a.sw = 0; a.hitP = false; a._sw = null; return false; }
        lay(-s * 1.65, fy + 0.7, 5); return a.t > W + SW + a.rec;
      }
      // the stabs: arm after arm drawn up over where you stand and driven into the floor (out of each circle). A stuck arm is a near mark
      a_stab(a, dt, rdt) {
        const P = Pl(), T = this.T, n = 2 + this.phase, gap = this.phase >= 2 ? 0.62 : 0.85, WN = 1.0; T.H = 4.9; T.pitch = 0.2; T.sh = 0.7; a.L = a.L || []; this.face(P.pos, rdt, 2.2);
        if (a.t < a.wind) { for (const i of [0, 1]) this.arm(i, (i ? 1 : -1) * 2.6, 5.2, 4.4, 0, -1, 0.25, i ? 1 : -1, 0.8, -0.2); if (!a.sw) { a.sw = 1; sfx('attackWind', this.pos.clone().setY(5), true); } return false; }
        while (a.L.length < n && a.t >= a.wind + a.L.length * gap) {
          const j = a.L.length, order = this.phase >= 2 ? [0, 1, 2, 3] : [0, 1], c = P.pos.clone().setY(0).addScaledVector(T0.copy(P.vel).setY(0), j % 2 ? 0.45 : 0.1);
          const dx = c.x - this.pos.x, dz = c.z - this.pos.z, d = Math.hypot(dx, dz) || 1, r = clamp(d, 2.2, REACH - 0.6); c.x = this.pos.x + dx / d * r; c.z = this.pos.z + dz / d * r; this.arenaClamp(c, 1.5); c.y = this.landY(c);
          // (the nearest free arm on that side)
          const lx = dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw), busy = a.L.filter((q) => a.t < q.at + 0.5).map((q) => q.i), fr = order.filter((i) => !busy.includes(i)); const i = (fr.length ? fr : order).sort((x, y) => (y % 2 ? lx : -lx) - (x % 2 ? lx : -lx) + (x > 1 ? 0.5 : 0) - (y > 1 ? 0.5 : 0) || (this.armAt + x) % 4 - (this.armAt + y) % 4)[0]; this.armAt++;
          a.L.push({ c, i, at: a.t + WN, tc: this.mark(c.clone(), a.r, WN, COL.phys, 2.4) }); sfx('plantFoeNet', c.clone().setY(4), 'mMove');
        }
        for (const q of a.L) {
          const u = q.at - a.t, m = this.arms[q.i];
          if (u > 0.11) { const e = ease((WN - u) / (WN * 0.75)); this.armTo(q.i, T1.copy(q.c).setY(q.c.y + 1.6 + 3.4 * e), 0, -1, 0, 11); m.lit = e; }
          else if (u > -0.45) { this.armTo(q.i, q.c, 0, -1, 0, 45); m.fy = q.c.y; }
          if (u <= 0 && !q.done) {
            q.done = 1; const c = q.c; FX().explosion(V(c.x, c.y + 0.25, c.z), 1.3, 0xffb080, { decal: false, noRing: true }); FX().sparks(V(c.x, c.y + 0.2, c.z), null, 14, 0xffe0b8, 9); FX().dust(c.clone(), YV, 0x8a8c90, 10); sfx('impact', c.clone(), 'metal'); sfx('stoneGrind', c.clone(), 0.3); P.addShake(Math.max(0.08, 0.4 - hd(P.pos, c) * 0.03));
            VX().nova(c.clone(), a.r, 0.14, { style: 'shock', dome: false, ground: 0xffc8a0, clip: c.y > 0.2 ? BS.topBox(c.x, c.y, c.z) : null }); FX().decal && FX().decal(V(c.x, c.y + 0.02, c.z), YV, 'crack', 1.6, true);
            this.area(() => { if (hd(P.pos, c) < a.r && (this.felt(c, a.r, 2.4) || this.inFall(c, a.r, { up: 2.4, top: 5 }))) { this.hit(a.dmg, 'aoe', c.clone(), null); this.kick(c, 6, 3); } });
          }
        }
        return a.L.length >= n && a.t > a.L[n - 1].at + 0.45 + a.rec;
      }
      // the lattice: lanes across and across again about you, then sheets of light stand up on every one of them (into a square between).
      // The later forms lay it anew, turned, once or twice more
      a_grid(a, dt, rdt) {
        const P = Pl(), T = this.T, n = this.phase, GAP = 4.6, HW = 0.6, WN = 1.3, IV = 1.55, BURN = 0.42, TALL = 5; const lk = this.look;
        T.H = 6.0; T.pitch = 0.05; T.sh = 1; T.rad = 1; lk.warn = 1; T.spin = 3; this.aimAt = this.aimAt || V();
        for (let i = 0; i < this.nArms(); i++) { const s = i % 2 ? 1 : -1; this.arm(i, s * (i < 2 ? 4.6 : 5.6), 5.0 + (i < 2 ? 0.6 : 1.4), i < 2 ? 3.6 : -1.0, s * 0.5, -0.8, 0.3, s * 0.4, 0.9, -0.2); this.arms[i].lit = 1; }
        if (a.t < a.wind) { this.face(P.pos, rdt, 2); if (!a.sw) { a.sw = 1; sfx('attackWind', this.pos.clone().setY(6), true); sfx('plantFoeNet', this.pos.clone().setY(6), 'mRingW'); } return false; }
        a.C = a.C || []; const s0 = a.t - a.wind;
        while (a.C.length < n && s0 >= a.C.length * IV) {
          const j = a.C.length, c = P.pos.clone().setY(0), yw = this.yaw + j * PI / 4, w = this.world, L = [], half = GAP * (LINES - 1) / 2 + 2.2, Dp = w.arenaD || w.D, m = 0.6;
          for (const t of [0, 1]) for (let k = 0; k < LINES; k++) {
            const dx = Math.sin(yw + t * PI / 2), dz = Math.cos(yw + t * PI / 2), o = (k - (LINES - 1) / 2) * GAP, ox = c.x + dz * o, oz = c.z - dx * o; let t0 = -half, t1 = half;
            for (const [p, d, hi] of [[ox, dx, w.W], [oz, dz, Dp]]) { if (Math.abs(d) < 1e-4) { if (p < m || p > hi - m) t1 = t0; continue; } const q0 = (m - p) / d, q1 = (hi - m - p) / d; t0 = Math.max(t0, Math.min(q0, q1)); t1 = Math.min(t1, Math.max(q0, q1)); }
            if (t1 - t0 < 2) continue; const A = V(ox + dx * t0, 0, oz + dz * t0), B = V(ox + dx * t1, 0, oz + dz * t1); G.fx.teleLine(A, B, HW * 2, WN, COL.laser); L.push({ A, B, len: t1 - t0, yw: yw + t * PI / 2 });
          }
          a.C.push({ L, at: a.t + WN, hit: false }); sfx('elecSnap', c.clone().setY(0.5), 'warn');
        }
        for (let j = 0; j < a.C.length; j++) {
          const g = a.C[j], s = a.t - g.at; if (s < 0 || s > BURN + 0.2) continue;
          if (!g.on) { g.on = 1; sfx('zap', P.pos.clone().setY(1)); sfx('fire', P.pos.clone()); P.addShake(0.2); for (const l of g.L) for (let k = 0; k < 2; k++) FX().sparks(l.A.clone().lerp(l.B, Math.random()).setY(0.1), YV, 4, 0xffe8d0, 5); }
          const up = Math.min(1, s / 0.07) * (s > BURN ? 1 - (s - BURN) / 0.2 : 1);
          g.L.forEach((l, i) => { const b = this.J.sheets[i]; if (!b) return; b.visible = true; b.position.copy(this.root.worldToLocal(T1.copy(l.A).lerp(l.B, 0.5).setY(0.02))); b.quaternion.setFromAxisAngle(YV, l.yw - this.yaw); b.scale.set(0.22 + 0.5 * up, Math.max(0.05, TALL * up), l.len); });
          if (s < BURN) this.area(() => { if (g.hit || P.pos.y > TALL - 0.4) return; for (const l of g.L) { const dx = P.pos.x - l.A.x, dz = P.pos.z - l.A.z, sn = Math.sin(l.yw), cs = Math.cos(l.yw), al = dx * sn + dz * cs; if (al < 0 || al > l.len || Math.abs(dx * cs - dz * sn) > HW + 0.12) continue; const ch = P.chestPos(), o = this.world.raycast(ch, YV, TALL - ch.y); if (o) continue; g.hit = true; this.hit(a.dmg, 'aoe', P.pos.clone(), 'fire'); break; } }, g, 0, { hit: false });
        }
        return a.C.length >= n && a.t > a.C[n - 1].at + BURN + 0.2 + a.rec;
      }
      // the gaze: a thread of light on you, then it holds still and burns along its line (step aside, or have something between you)
      a_gaze(a, dt, rdt) {
        const P = Pl(), T = this.T, n = this.phase, TR = 0.85, LK = 0.6, FR = 0.4, one = TR + LK + FR + 0.12, lk = this.look; T.sh = 1; T.H = 5.0; this.k.eye = 12; a.aim = a.aim || P.chestPos();
        for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; this.arm(i, s * 4.4, 3.2, 1.4, s * 0.3, -0.9, 0.3, s, 0.6, -0.4); }
        const j = Math.floor(a.t / one), s = a.t - j * one; if (j >= n) return s > a.rec;
        if (a.j !== j) { a.j = j; a.lk = 0; a.fr = 0; a.hitP = false; sfx('elecSnap', this.eyeW(), 'warn'); }
        if (s < TR) { this.face(P.pos, rdt, 3); a.aim.copy(P.chestPos()); this.aimAt = a.aim; }
        else if (!a.lk) { a.lk = 1; a.to = null; }
        this.aimAt = a.aim; const e = this.eyeW(V()), d = V().subVectors(a.aim, e).normalize(), L = this.ends(e, d, 60);
        if (s < TR) { this.beam(5, e, V().copy(e).addScaledVector(d, L), 0.035); return false; }
        if (!a.to) { a.to = V().copy(e).addScaledVector(d, L); a.fm = e.clone(); const A = a.fm.clone().setY(0), B = a.to.clone().setY(0); a.tc = G.fx.teleLine(A, B, a.r * 2, LK, COL.laser); const up = a.aim.clone().setY(0); up.y = this.landY(up); if (up.y > 0.2) this.mark(up, a.r, LK, COL.laser, 3); sfx('plantFoeNet', e.clone(), 'mCharge'); }
        // (the line it was held on: the burn goes down that one)
        if (s < TR + LK) { lk.eye = 1.2 + 1.2 * (s - TR) / LK; this.beam(5, e, a.to, 0.05 + 0.05 * Math.sin(a.t * 60)); return false; }
        if (s < TR + LK + FR) {
          if (!a.fr) { a.fr = 1; sfx('zap', e.clone()); sfx('explosion', a.to.clone(), 0.7); P.addShake(0.35); FX().flash(a.to.clone(), this.J.v.beam, 40, 0.2, 14); FX().decal && FX().decal(a.to.clone(), YV, 'scorch', 1.6, true); this.A.pitch -= 0.14; }
          lk.eye = 2.6; const u = (s - TR - LK) / FR; this.beam(5, e, a.to, a.r * 0.62 * (1 - 0.6 * u * u)); if (Math.random() < 0.7) FX().sparks(a.to.clone(), null, 5, 0xffe8d0, 8);
          this.each(a, j, { hitP: false }, () => { if (a.hitP) return; const c = P.chestPos(), v = T1.subVectors(a.to, a.fm), l2 = v.lengthSq() || 1, k = clamp(T2.subVectors(c, a.fm).dot(v) / l2, 0, 1), q = T3.copy(a.fm).addScaledVector(v, k), hx = Math.hypot(c.x - q.x, c.z - q.z); if (hx < a.r && Math.abs(c.y - q.y) < 1.35) { a.hitP = true; this.hit(a.dmg, 'melee', q.clone(), 'fire'); } });
        }
        return false;
      }
      // the bottles: taken from the rack under it, swung over its shoulder and let fly in an arc onto where you stand (out of each circle)
      a_hurl(a, dt, rdt) {
        const P = Pl(), T = this.T, n = this.phase, GAPT = 0.7, GR = 0.75, UPT = 0.45; T.sh = 0.8; T.H = 5.1; this.face(P.pos, rdt, 2.4); a.N = a.N || [];
        while (a.N.length < n && a.t >= a.N.length * GAPT) { const j = a.N.length, c = this.cans.find((q) => q.mode === 'rack' && !(q.back > 0)); if (!c) { a.N.push({ none: 1, end: a.t }); continue; } c.mode = 'held'; c.arm = this.nArms() > 2 ? [1, 0, 3][j % 3] : (j + 1) % 2; a.N.push({ c, t0: a.t, i: c.arm }); if (!j) sfx('attackWind', this.pos.clone().setY(4), true); }
        for (const q of a.N) {
          if (q.none || q.end) continue; const s = a.t - q.t0, i = q.i, sd = i % 2 ? 1 : -1, c = q.c;
          if (s < GR * 0.55) { c.p.copy(RACK[c.i]).applyMatrix4(this.J.core.matrixWorld); this.armTo(i, T1.copy(c.p).setY(c.p.y - 0.2), -sd * 0.3, 0.9, -0.3, 10, -0.2); c.grip = 0; }
          else if (s < GR + UPT) { if (!c.grip) { c.grip = 1; sfx('mech', 'boltBack', 0, 1.0); } const e = ease((s - GR * 0.55) / (UPT + GR * 0.45)); this.arm(i, sd * (2.6 + 1.6 * e), 3.4 + 4.2 * e, 2.6 - 3.6 * e, sd * 0.2, 0.55, -0.75, sd, 0.4, 0.2, 11); T.twist = sd * 0.35 * e; T.pitch = -0.12 * e; }
          else {
            if (!q.c0) { q.c0 = 1; const to = P.pos.clone().setY(0).addScaledVector(T0.copy(P.vel).setY(0), q === a.N[1] ? 0.5 : 0.15); this.arenaClamp(to, 2); to.y = this.landY(to); const m = this.arms[i].a; c.mode = 'fly'; c.fr = m.tipW.clone(); c.to = to; c.S = {}; c.t = 0; c.T = a.air; c.arc = this.world.arcRoom ? this.world.arcRoom(c.fr, to, 5, 0.6, 0.4) : 5; c.dmg = a.dmg; c.r = a.r; c.tc = this.mark(to.clone(), a.r, a.air, COL.laser, 3); sfx('whoosh', 0.6, 0.8); }
            this.arm(i, sd * 1.4, 3.0, 8.0, 0, -0.3, 1, sd, 0.5, 0, 26); T.twist = -sd * 0.3; T.pitch = 0.2; if (c.mode !== 'fly') q.end = a.t;
          }
          if (s > GR + UPT + 0.5) this.restArm(i);
        }
        return a.N.length >= n && a.N.every((q) => q.end) && a.t > Math.max(...a.N.map((q) => q.end)) + a.rec;
      }
      restArm(i) { const s = i % 2 ? 1 : -1; this.arm(i, s * (i < 2 ? 3.1 : 4.9), 1.6, i < 2 ? 4.0 : 0.2, -s * 0.2, -0.9, 0.3, s, 0.6, 0); }
      canBack(c) { c.mode = 'rack'; c.back = 6; c.n.visible = false; }
      updCans(dt) {
        const P = Pl();
        for (const c of this.cans) {
          if (c.back > 0) c.back -= dt;
          if (c.mode !== 'fly') continue;
          const rate = this.atkRate(), was = T1.copy(c.p); c.t += dt * rate; const u = Math.min(1, c.t / c.T);
          c.p.lerpVectors(c.fr, c.to, u); c.p.y += 4 * u * (1 - u) * c.arc; c.n.rotation.x += dt * 9; c.n.rotation.z += dt * 5;
          const d = T2.subVectors(c.p, was), l = d.length(); let stop = u >= 1;
          if (!stop && c.t > 0.08 && l > 1e-3) { const h = this.world.raycast(was, d.multiplyScalar(1 / l), l + 0.15); if (h) { stop = true; c.p.copy(h.point); } }
          if (Math.random() < 0.5) FX().smoke(c.p.clone(), 1, 0.4, 0xdfe6ea, 0.2, 0.6);
          const S = c.S || (c.S = {}), on = (q) => { this.hit(c.dmg, 'explosion', q.clone(), 'fire'); this.kick(q, 7, 3.5); };
          if (!stop) { if (u > 0.5) this.downOn(S, V(c.p.x, c.to.y, c.p.z), 1.1, c.p.y - 0.4, { up: 3, arc: true }, () => on(c.p)); continue; }
          const q = c.p.clone(), r = c.r; if (hd(q, c.to) > 0.8) G.fx.endTelegraph(c.tc);
          FX().explosion(q.clone().setY(q.y + 0.4), r * 0.75, 0xffb070); FX().smoke(q.clone().setY(q.y + 0.6), 14, 1.6, 0xe0e6ea, 1.2, 1.6); FX().debris(q, this.J.M.bottle, 6, 0.25, 9); VX().nova(q.clone(), r, 0.18, { style: 'shock', dome: false, ground: 0xffc890, clip: q.y > 0.2 ? BS.topBox(q.x, q.y, q.z) : null }); sfx('explosion', q, 1.2); P.addShake(Math.max(0.1, 0.5 - hd(P.pos, q) * 0.03));
          this.area(() => { if (hd(P.pos, q) < r && this.felt(q, r, 3) && !S.air && this.world.los(q.clone().setY(q.y + 0.6), P.chestPos())) on(q); }, S, 0, { air: false });
          this.canBack(c);
        }
      }
      // the wire: two hands spread wide with a beam held between them, and the whole of it driven at you: low, to be jumped. The third form
      // comes back with it held high, to be ducked
      a_wire(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n ? 0.95 : a.wind, V0 = 14, SP = 7.6, Z = 3.4; const H = a.high ? 1.5 : 0.5; T.sh = 0.5; T.H = 4.4;
        if (a.t < W) this.swingY(a, W);
        const f = this.fwd(V()), sd = V(f.z, 0, -f.x), C0 = V().copy(this.pos).addScaledVector(f, Z).setY(a.fy + H), y = a.fy + H;
        const e = ease(a.t / (W * 0.6)), hands = (k) => { for (const i of [0, 1]) { const s = i ? 1 : -1, sp = Math.max(1.6, Math.min(SP, this.ends(C0, i ? sd : T1.copy(sd).negate().clone(), SP + 0.5) - 0.35)) * (0.35 + 0.65 * e); this.arm(i, s * (sp + 0.9), y, Z, s, 0, 0, s * 0.4, 0.9, 0.1, k); this.arm(i, s * sp, y, Z, -s, 0.02, 0, s * 0.8, 0.8, 0.1, k); this.arms[i].fy = a.fy; this.arms[i].lit = 1; } };
        if (a.t < W) {
          this.face(P.pos, rdt, a.t < W - 0.45 ? 3 : 0); hands(9); T.pitch = -0.08; this.look.warn = 1;
          if (!a.tc) { a.L = clamp(this.playerDistH() + 7, 13, 24); a.tc = G.fx.teleLine(this.pos.clone().setY(0), this.pos.clone().setY(0).addScaledVector(f, a.L + Z), SP * 2, W - a.t, COL.laser); sfx('attackWind', this.pos.clone().setY(3), true); sfx('plantFoeNet', this.pos.clone().setY(3), 'mCharge'); }
          else G.fx.teleMove(a.tc, V().copy(this.pos).setY(0).addScaledVector(f, (a.L + Z) / 2), this.yaw);
          const g = this.arms[0].a.tipW, h = this.arms[1].a.tipW; if (g && a.t > W * 0.45) this.beam(4, g, h, 0.02 + 0.02 * Math.random());
          return false;
        }
        if (!a.end) {
          if (!a.go) { a.go = 1; a.run = 0; sfx('whoosh', 1.0, 1.2); sfx('zap', C0.clone()); }
          const st = V0 * dt, was = this.pos.clone(), bl = this.groundMove(f.x, f.z, V0 * dt / Math.max(rdt, 1e-4), rdt, NUM.radius); this.mv = 1.5; a.run += st; T.pitch = 0.3; hands(60); for (const i of [0, 1]) this.arms[i].now = 1;
          const g = this.arms[0].a.tipW.clone(), h = this.arms[1].a.tipW.clone(); this.beam(4, g, h, 0.13);
          this.each(a, a.n || 0, { hitP: false, _sw: null }, () => { if (a.hitP || !this.swung(a, g, h, 0.5)) return; const yy = P.pos.y - (a.fy || 0), tall = P.height || 1.8; if (a.high ? yy + tall > H - 0.05 && yy < H + 0.15 : yy < H + 0.12 && yy > -0.9) { a.hitP = true; this.hit(a.dmg, 'melee', P.pos.clone().setY(P.pos.y + 1), 'fire'); } });
          if (Math.random() < 0.6) FX().sparks(g.clone().lerp(h, Math.random()), null, 2, 0xffe8d0, 4);
          if (a.run >= a.L || (bl && hd(was, this.pos) < st * 0.3)) { a.end = a.t; sfx('hiss', this.pos.clone().setY(3), 0.5); }
          return false;
        }
        T.pitch = -0.15;
        if (this.phase >= 3 && !a.n && a.t > a.end + 0.35) { a.n = 1; a.high = true; a.t = 0; a.end = a.go = 0; a.tc = null; a.hitP = false; a._sw = null; return false; }
        return a.t > a.end + a.rec;
      }
      // the drop: drawn up under the roof it comes over you, stops, and falls (out of the circle, then over the shock). It lies there a while,
      // its window at the height of your eyes
      a_drop(a, dt, rdt) {
        const P = Pl(), T = this.T, UPT = 0.9, TRK = 1.2, LK = 0.95, FALL = 0.2; T.sh = 1; T.rad = 0.2; const top = this.roof > 0 ? clamp(this.roof - 3.6, H0, 12) : 12;
        const tuck = (y, k) => { for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, z = i < 2 ? 1.9 : -2.0; this.arm(i, s * 1.7, y - 3.2, z, 0, -1, 0, s, 0.35, i < 2 ? 0.4 : -0.5, k); } };
        if (a.t < UPT + TRK) {
          T.H = top; this.k.H = 3.2; tuck(this.A.H, 8); T.pitch = 0.2; T.eyP = 1.0;
          if (!a.sw) { a.sw = 1; sfx('attackWind', this.pos.clone().setY(6), true); sfx('plantFoeNet', this.pos.clone().setY(7), 'mRun'); }
          if (a.t > UPT) { const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, d = Math.hypot(dx, dz); if (d > 0.1) this.stepMove(dx / d, dz / d, Math.min(15, d * 6), rdt); }
          return false;
        }
        const s = a.t - UPT - TRK;
        if (!a.c) { const c = this.solid(V(this.pos.x, 0, this.pos.z), 2); this.pos.x = c.x; this.pos.z = c.z; a.c = V(this.pos.x, 0, this.pos.z); a.tc = G.fx.telegraph(a.c.clone(), a.r, LK, COL.phys); sfx('mech', 'boltBack', 0, 1.6); }
        if (s < LK - FALL) { T.H = top + 0.5 * ease(s / (LK - FALL)); tuck(this.A.H, 14); T.eyP = 1.1; return false; }
        if (s < LK) { const q = (s - LK + FALL) / FALL; this.A.H = T.H = top + (2.35 - top) * q * q; tuck(this.A.H, 80); if (!a.fa) { a.fa = 1; sfx('whoosh', 0.7, 1.2); } return false; }
        if (!a.land) {
          a.land = a.t; this.A.H = 2.35; const c = a.c; FX().explosion(V(c.x, 0.4, c.z), 2.8, 0xffb070, { decal: false, noRing: true }); VX().nova(c.clone(), a.ring, 0.62 / this.atkRate(), { style: 'shock', dome: false, ground: 0xffc890, lin: true, hw: 0.8 }); VX().quake && VX().quake(c, a.r, this.fwd(T1).clone());
          FX().dust(c, YV, 0x8a8c90, 26); FX().debris(V(c.x, 0.3, c.z), this.J.M.dark, 10, 0.3, 9); FX().sparks(V(c.x, 0.4, c.z), null, 24, 0xffe0b8, 11); sfx('impact', c.clone(), 'metal'); sfx('explosion', c, 1.4); sfx('rumble', 0.9, 1.0); P.addShake(Math.max(0.25, 0.95 - hd(P.pos, c) * 0.04));
          this.area(() => { if (hd(P.pos, c) < a.r && P.pos.y < 2.6) { a.hitP = true; this.hit(a.dmg, 'aoe', c.clone(), null); this.kick(c, 11, 4.5); } }, a, 0, { hitP: false, ringP: 0 });
        }
        const q = a.t - a.land, rf = a.ring * Math.min(1, q / 0.62); a.down = true;
        if (q < 0.66) this.area(() => { const d = hd(P.pos, a.c); if (!a.hitP && !a.ringP && d > a.r && d < a.ring && Math.abs(d - rf) < 0.9 && this.over() < 0.6) { a.ringP = 1; this.hit(NUM.dmg.dropRing, 'aoe', a.c.clone(), null); P.vel.y = Math.max(P.vel.y, 2.5); } }, a, 0, { hitP: false, ringP: 0 }, 0.6);
        T.H = 2.35; T.pitch = 0.05; T.eyP = 0; this.k.H = 9; this.slack(6); this.look.flick = q < 1.2 ? 0.5 : 0; if (Math.random() < rdt * 5) FX().sparks(this.partW(this.J.core, U.rand(-1.2, 1.2), 1.2, U.rand(-2, 0.5)), null, 4, 0xffe0b8, 5);
        return q > a.rec;
      }
      // the cross: sunk low, its four hands under it, each sends a beam out along the floor, and the cross turns (jump each arm of it, or
      // stand behind something); the third form turns it back halfway. Then it has overheated: the window is the place
      a_cross(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, D = a.spin, lk = this.look, Y = (a.t < W ? this.swingY(a, W) : a.fy || 0) + 0.5; a.ang = a.ang ?? (this.yaw + PI / 4); a.dir = a.dir || (Math.random() < 0.5 ? 1 : -1); T.H = 3.9; T.sh = 1; T.pitch = 0.35; T.rad = 1; T.spin = 8; lk.warn = 1; lk.eye = 1.8; this.k.H = 3.5;
        const s = a.t - W, turn = this.phase >= 3 ? D * 0.5 : 99;
        // (its speed: from rest up to its pace; over the turn it slows, stands, and goes the other way)
        const pace = s < 0 || s > D ? 0 : a.sp * Math.min(1, s / 0.7) * (Math.abs(s - turn) < 0.6 ? Math.abs(s - turn) / 0.6 : 1) * (s > turn ? -1 : 1);
        a.ang += pace * a.dir * dt; lk.heat = clamp(a.t / (W + D), 0.1, 1);
        const o = V(this.pos.x, Y, this.pos.z), sp = [];
        for (let k = 0; k < 4; k++) { const an = a.ang + k * PI / 2, dx = Math.sin(an), dz = Math.cos(an), m = this.arms[k === 0 ? 1 : k === 1 ? 3 : k === 2 ? 2 : 0]; m.wt.set(o.x + dx * 1.9, Y, o.z + dz * 1.9); m.wd.set(dx, -0.02, dz).normalize(); m.wp.set(dx, 0.7, dz).normalize(); m.k = 16; m.lit = 1; const A = V(o.x + dx * 1.9, Y, o.z + dz * 1.9), d = V(dx, 0, dz), L = this.ends(A, d, a.r); sp.push({ an, A, d, L }); }
        if (a.t < W) {
          if (!a.tl) { a.tl = sp.map((q) => G.fx.teleLine(q.A.clone().setY(0), q.A.clone().setY(0).addScaledVector(q.d, q.L), 1.1, W - a.t, COL.laser)); sfx('plantFoeNet', this.pos.clone().setY(3), 'mRingW'); sfx('attackWind', this.pos.clone().setY(4), true); }
          if (a.t > W * 0.35) sp.forEach((q, i) => this.beam(i, q.A, V().copy(q.A).addScaledVector(q.d, q.L), 0.02)); return false;
        }
        if (s < D) {
          if (!a.on) { a.on = 1; sfx('zap', o.clone()); sfx('plantFoeNet', o.clone(), 'mRun'); P.addShake(0.3); }
          if ((a.hz = (a.hz || 0) - dt) <= 0) { a.hz = 0.9; sfx('elecSnap', o.clone()); }
          sp.forEach((q, i) => { const e = V().copy(q.A).addScaledVector(q.d, q.L); this.beam(i, q.A, e, 0.17 + 0.02 * Math.sin(this.t * 50 + i)); if (Math.random() < 0.35) FX().sparks(e, null, 3, 0xffe8d0, 6); });
          this.each(a, 0, { hT: -9 }, () => {
            if (a.t - (a.hT ?? -9) < 0.9 || !(P.pos.y < Y + 0.12 && P.pos.y + (P.height || 1.8) > Y + 0.1)) return; const dx = P.pos.x - o.x, dz = P.pos.z - o.z;
            for (const q of sp) { const al = dx * q.d.x + dz * q.d.z; if (al < 0.8 || al > q.L + 1.9 || Math.abs(dx * q.d.z - dz * q.d.x) > 0.5) continue; a.hT = a.t; this.hit(a.dmg, 'melee', P.pos.clone().setY(P.pos.y + 0.5), 'fire'); P.vel.y = Math.max(P.vel.y, 3); return; }
          });
          return false;
        }
        this.endAct(true); this.state = 'cool'; this.coolT = a.cool; this.cd = NUM.cd[Math.min(2, this.phase - 1)]; FX().smoke(this.partW(this.J.core, 0, 1.6, -0.6), 26, 2.0, 0xeef0f2, 3, 2.2); sfx('hiss', this.pos.clone().setY(4), 2.0); sfx('plantFoeNet', this.pos.clone().setY(4), 'mDie'); G.ui.toastSmall('🔥 過熱 — 観測窓を狙え');
        return false;
      }
      // it calls two of the station's own
      a_dispatch(a, dt, rdt) {
        const T = this.T; T.sh = 1; T.pitch = -0.2; this.look.warn = 1; for (const i of [0, 1]) { const s = i ? 1 : -1; this.arm(i, s * 4.2, 6.4, 2.4, s * 0.3, 0.9, 0.1, s, 0.4, -0.2); this.arms[i].lit = 1; }
        if (a.t < a.wind) { if (!a.sw) { a.sw = 1; sfx('alarm'); sfx('mech', 'boltBack', 0, 1.2); } return false; }
        if (!a.done) {
          a.done = 1; const def = FOES.map((id) => G.ENEMY_BY_ID[id]).find(Boolean);
          for (let i = 0; i < 2 && def; i++) {
            const b = this.fwd(T1).clone().negate().applyAxisAngle(YV, (i - 0.5) * 1.6), p = this.pos.clone().addScaledVector(b, 5); this.arenaClamp(p, 4); this.solid(p, 1); p.y = 0;
            const e = G.enemies.spawn(def, Math.max(1, this.level - 1), p, { hpMul: G.Run.bossHpMul(G.game.area || 1), noLoot: true }); if (!e) continue; e.noLoot = true; e.state = 'chase'; this.minions.push(e); FX().smoke(p.clone().setY(1), 10, 1.3, 0xd8dee2, 0.8, 1.3);
          }
          G.ui.toastSmall(`${this.def.name}が応援を呼んだ`);
        }
        return a.t > a.wind + 0.8;
      }
      // (extra's last hall: the nearest spot whose floor stands, out from p in rings)
      floorUnder(x, z, r) { const w = this.world; if (!w.tiles || !w.floorBelow) return true; for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!(w.floorBelow(x + dx, 3, z + dz) > -1)) return false; return true; }
      solid(p, r) { if (this.floorUnder(p.x, p.z, r)) return p; for (let d = 2; d <= 30; d += 2) for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (this.floorUnder(x, z, r)) { p.x = x; p.z = z; return p; } } p.x = this.pos.x; p.z = this.pos.z; return p; }

      // ---------------------------------------------------------------- the body in motion
      animate(dt) {
        const T = this.T, A = this.A, J = this.J, P = Pl(), k = this.k;
        if ((this.roofT -= dt) <= 0 && typeof this.world.query === 'function') { this.roofT = 0.35; this.roof = roofOver(this.world, this.pos.x, this.pos.z); }
        A.H = damp(A.H, T.H, k.H, dt); for (const n of ['pitch', 'roll', 'twist']) A[n] = damp(A[n], T[n], 4.5, dt); A.sh = damp(A.sh, T.sh, 16, dt); A.rad = damp(A.rad, T.rad, 2.2, dt); A.jaw = damp(A.jaw, T.jaw, 9, dt); A.spin = damp(A.spin, T.spin, 2.5, dt);
        this.place();
        // (what it drifts along leans it that way)
        J.core.position.set(0, A.H, 0); J.core.rotation.set(A.pitch, A.twist, A.roll);
        // the eye on you (or on what it has marked), as far as its collar turns
        const at = this.act && this.act.k === 'gaze' && this.aimAt ? this.aimAt : P && P.pos ? T0.copy(P.pos).setY(P.pos.y + 1.2) : null;
        if (at && this.state !== 'intro' && !this.dead && !(this.act && this.act.k === 'drop')) { J.core.updateWorldMatrix(true, false); const l = J.core.worldToLocal(T1.copy(at)).sub(EYE); T.eyY = clamp(Math.atan2(l.x, l.z), -0.75, 0.75); T.eyP = clamp(-Math.atan2(l.y, Math.hypot(l.x, l.z)), -0.7, 0.9); }
        A.eyY = damp(A.eyY, T.eyY, k.eye, dt); A.eyP = damp(A.eyP, T.eyP, k.eye, dt); J.eye.rotation.set(A.eyP, A.eyY, 0, 'YXZ');
        leaves(J, A.sh); poseRads(J, A.rad, Math.sin(this.t * 1.3) * 0.02);
        this.irisA += dt * (0.25 + A.spin * 0.7); J.iris.rotation.z = Math.sin(this.irisA) * 1.6;
        this.root.updateMatrixWorld(true);
        for (const m of this.arms) {
          const q = m.now ? 1 : 1 - Math.exp(-m.k * dt); m.now = 0; m.tip.lerp(m.wt, q); m.dir.lerp(m.wd, q); if (m.dir.lengthSq() < 0.01) m.dir.copy(m.wd); m.dir.normalize(); m.pole.lerp(m.wp, Math.min(1, q * 1.2)); if (m.pole.lengthSq() < 0.01) m.pole.copy(m.wp); m.pole.normalize();
          // (its own drift carries the hands with it)
          reach(J, m.a, m.tip, m.dir, m.pole, m.fy || 0); m.fy = 0; m.a.lit.visible = m.lit > 0.3;
          m.a.spin.rotation.y += dt * (m.lit > 0.3 ? 14 : A.spin); for (const j of m.a.jaw) j.rotation.x = -A.jaw * 0.75;
        }
        for (const c of this.cans) {
          if (c.mode === 'rack') { if (c.back > 0) c.n.visible = false; else rackCan(J, c.n, c.i); }
          else { c.n.visible = true; if (c.mode === 'held' && c.grip) { const m = this.arms[c.arm].a; c.p.copy(m.tipW).addScaledVector(this.arms[c.arm].dir, 0.1); c.n.quaternion.copy(m.to.quaternion).multiply(_wq.setFromAxisAngle(_x.set(0, 0, 1), PI / 2)); } else if (c.mode === 'held') rackCan(J, c.n, c.i); if (c.mode === 'fly' || c.grip) c.n.position.copy(this.root.worldToLocal(T1.copy(c.p))); }
          if (c.mode === 'rack') c.grip = 0;
        }
        const up = this.dead && this._cut ? 0 : this.roof; mastAt(J, up); if (this._cut) J.car.visible = false;
        J.jets.visible = !(this.roof > 0) && !this.dead; if (J.jets.visible) { J.jets.rotation.set(-A.pitch, 0, -A.roll); J.jets.scale.set(1, 0.8 + Math.random() * 0.4, 1); if (Math.random() < dt * 8) FX().smoke(this.partW(J.core, U.pick([-1.15, 1.15]), -1.4, U.pick([0.5, -2.35])), 1, 0.7, 0xc8d4dc, -3, 0.8); }
        const lk = this.look; J.sig.position.set(clamp(lk.eye, 0, 3), clamp(lk.heat, 0, 1), clamp(lk.wake, 0, 1)); J.sig2.position.set(lk.warn, lk.flick, A.sh);
      }
      updateHits() { this.readLooks(); super.updateHits(); }
      readLooks() {
        // one of a group wears the look of its place in it (here and on a guest's page alike)
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && G.bosses.list && G.bosses.list.filter(Boolean).length > 1) { this._vI = this.mbI; this.variant = this.mbI % VARS.length; applyVariant(this.J, this.variant); }
        const J = this.J, M = J.M, now = performance.now() / 1000, dt = Math.min(0.1, now - (this._lt || now)); this._lt = now;
        const eye = J.sig.position.x, heat = J.sig.position.y, wake = J.sig.position.z, warn = J.sig2.position.x, flick = J.sig2.position.y, sh = J.leaf[0].visible ? J.sig2.position.z : 1;
        const fl = flick > 0 && Math.random() < flick * 0.35 ? 0.25 : 0.94 + 0.06 * Math.sin(now * 19);
        const hot = clamp((heat - 0.6) / 0.4, 0, 1); M.optic.color.copy(M.eyeC).lerp(_hot, hot * 0.75).multiplyScalar(wake * eye * (0.45 + 0.5 * sh) * fl); M.lens.color.copy(M.eyeC).lerp(_hot, hot * 0.7).multiplyScalar((0.04 + wake * eye * 0.38) * fl); M.pupil.color.copy(M.eyeC).lerp(_white, 0.6).lerp(_hot, hot * 0.4).multiplyScalar((0.04 + wake * eye * 1.7) * fl);
        M.halo.opacity = clamp(wake * eye * 0.055 * (0.2 + 0.8 * sh) * fl, 0, 0.13); M.strip.emissiveIntensity = wake * (0.9 + eye * 0.7) * fl; M.head.emissiveIntensity = wake * 1.0 * fl; if (this.aby) deepLook(J, wake * fl); M.red.emissiveIntensity = wake * (warn > 0.5 ? (Math.sin(now * 16) > 0 ? 3.4 : 0.3) : Math.sin(now * 2.6) > 0.6 ? 2 : 0.15);
        M.rad.emissiveIntensity = heat * heat * 2.4 * fl; M.copper.emissiveIntensity = J.bare.visible ? (0.35 + heat * 1.4) * fl : 0;
        M.beamG.opacity = 0.2 + 0.05 * Math.sin(now * 47);
        if (J.bare.visible && !this.dead && dt > 0 && Math.random() < dt * 4) { const a = Math.random() * PI * 2; FX().sparks(this.partW(J.core, Math.cos(a) * 1.4, Math.sin(a) * 1.4, U.rand(-2.2, -1.3)), null, 4, 0xffd090, 5); }
        if (wake > 0 && !this.dead) sfx('elecHum', 'fbs' + (this.mbI | 0), 'zone', this.partW(J.core, 0, 0, 0), 0.4 + heat * 0.5);
      }
      // ---------------------------------------------------------------- the fall
      // the pose taken back from the joints as they stand (a guest's copy is posed by the host's snapshots and falls on its own from here)
      adoptPose() {
        const J = this.J, A = this.A; this.root.updateMatrixWorld(true); this.pos.set(this.root.position.x, 0, this.root.position.z); this.yaw = this.root.rotation.y;
        A.H = J.core.position.y; A.pitch = J.core.rotation.x; A.twist = J.core.rotation.y; A.roll = J.core.rotation.z; A.eyP = J.eye.rotation.x; A.eyY = J.eye.rotation.y; A.sh = J.sig2.position.z; A.rad = this._kPose ? 1 : A.rad; Object.assign(this.T, A);
        for (const m of this.arms) { m.a.to.localToWorld(m.tip.set(0, -TL, 0)); m.dir.set(0, -1, 0).transformDirection(m.a.to.matrixWorld); m.a.fo.getWorldPosition(m.pole).sub(m.a.sho.clone().applyMatrix4(J.core.matrixWorld)); if (m.pole.lengthSq() > 0.01) m.pole.normalize(); else m.pole.copy(YV); }
        Object.assign(this.look, { eye: J.sig.position.x, heat: J.sig.position.y, wake: J.sig.position.z, warn: 0, flick: 1 }); for (const c of this.cans) if (c.mode !== 'rack') this.canBack(c); this._placed = 1; this.roof = J.car.visible ? this.root.localToWorld(J.car.position.clone()).y : 0; this.roofT = 1e9;
      }
      kill() { super.kill(); this.adoptPose(); this.endAct(true); this.state = 'dead'; this.fv = 0; sfx('plantFoeNet', this.pos.clone().setY(5), 'mDie'); sfx('elecHumStop', 'fbs' + (this.mbI | 0), 2.0); }
      updateDeath(dt) {
        this.deathT += dt; this.t += dt; const k = this.deathT, T = this.T, A = this.A, lk = this.look, P = Pl(), J = this.J;
        // the light stutters and goes; the arms hang; the mast lets go of it and it comes down on its side; the window goes dark last
        lk.flick = 1; lk.warn = 0; lk.heat = Math.max(0, lk.heat - dt * 0.25); lk.eye = k < 3.6 ? 1.1 - k * 0.2 : Math.max(0, lk.eye - dt * 1.5); this.k.eye = 1.2; T.eyP = 0.3; T.eyY = Math.sin(k * 2.2) * 0.5; T.sh = k < 2.2 ? (Math.sin(k * 14) > 0 ? 1 : 0.2) : 0.55; T.rad = Math.max(0.2, 1 - k * 0.4); T.spin = 0; T.jaw = 1;
        for (const m of this.arms) m.k = 2.2 + k;
        if (k < 1.9) { T.H = H0 - k * 0.5; T.roll = Math.sin(k * 9) * 0.12; T.pitch = 0.2; this.k.H = 3; this.slack(3 + k); if (Math.random() < dt * 12) FX().sparks(this.partW(J.core, U.rand(-1.3, 1.3), U.rand(-1, 1.7), U.rand(-2.4, 0.6)), null, 6, 0xffe0b8, 8); }
        else {
          if (!this._cut) { this._cut = 1; sfx('chain', 0.6, 1.0); sfx('mech', 'boltBack', 0, 1.8); FX().explosion(this.partW(J.core, SOCK.x, SOCK.y, SOCK.z), 1.6, 0xffc080, { decal: false }); }
          this.fv += 13 * dt; A.H = Math.max(1.62, A.H - this.fv * dt); T.H = A.H; if (A.H > 1.63) this.slack(5); T.pitch = 0.22; T.roll = 0.34;
          for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1; if (A.H < 2.6) this.arm(i, s * (i < 2 ? 5.6 : 6.4), 0.2, i < 2 ? 4.2 : -2.6, s * 0.7, -0.12, i < 2 ? 0.5 : -0.4, s * 0.7, 0.8, 0, 5); }
          if (A.H <= 1.63 && !this._d2) { this._d2 = 1; const c = this.pos.clone().setY(0); FX().dust(c, YV, 0x8a8c90, 30); FX().debris(c.clone().setY(0.5), J.M.hull, 14, 0.4, 9); FX().sparks(c.clone().setY(0.5), null, 30, 0xffe0b8, 10); sfx('impact', c.clone(), 'metal'); sfx('explosion', c, 1.2); sfx('rumble', 1.4, 1.0); P.addShake(Math.max(0.2, 0.8 - this.playerDistH() * 0.02)); }
        }
        if (k > 2.6 && Math.random() < dt * 3) FX().smoke(this.partW(J.core, U.rand(-1.2, 1.2), 1.2, U.rand(-2, 0.4)), 3, 1.4, 0x3a3c40, 1.8, 2);
        this.animate(dt); this.readLooks(); this.root.updateMatrixWorld(true);
        if (k > 5.2) { const c = this.partW(J.core, 0, 0, -0.8); FX().explosion(c, 5, 0xffb060); FX().debris(c, J.M.hull, 18, 0.5, 13); sfx('explosion', c, 2.2); P.addShake(0.6); this.dispose(); BS.active = null; BS.defeated(this); return true; }
        return false;
      }
    }
    const _hot = new THREE.Color(0xff7a30), _white = new THREE.Color(1, 1, 1);
    // (whom it calls: the field's own, nffoes_station.js; a rover of the power station if they are not there)
    const FOES = ((G.Run.FIELD_FOES || {})[FIELD] || []).concat(['ff_spacesuit', 'ff_parasite', 'ff_rover', 'skeleton']);

    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn; onto: how high
    // a floor it gets to, ontoLow: its shock or its line there: bosses.js; gap: how long before it is done again)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'swipe', wind: 1.05, r: 9.6, dmg: D.sweep, max: 10.5, w: 2.4, rec: 0.6, onto: 2.4 },
      { k: 'stab', wind: 0.45, r: 2.2, dmg: D.stab, max: 11, w: 2.2, rec: 0.5, onto: 3.2 },
      { k: 'grid', wind: 0.6, dmg: D.grid, w: 1.7, rec: 0.5, gap: 9, onto: 4 },
      { k: 'gaze', wind: 0, r: 0.85, dmg: D.gaze, min: 5, w: 2.0, rec: 0.5, onto: 99 },
      { k: 'hurl', wind: 0, r: 3.3, air: 1.15, dmg: D.hurl, min: 6, w: 1.9, rec: 0.5, onto: 99 },
      { k: 'wire', wind: 1.3, dmg: D.wire, min: 5, max: 26, w: 1.7, rec: 0.7, phase: 2, gap: 7, onto: 2.4 },
      { k: 'drop', wind: 0, r: 5.0, ring: 11, dmg: D.drop, min: 3, max: 34, w: 1.5, rec: 2.4, phase: 2, gap: 10, onto: 1.6 },
      { k: 'cross', wind: 1.6, r: 30, spin: 5.6, sp: 0.8, dmg: D.cross, cool: 5.0, w: 1.1, phase: 2, gap: 22, heavy: true, onto: 2.4 },
      { k: 'dispatch', wind: 1.0, w: 0.7, phase: 2, onto: 99 },
    ];
    // the third form: the sweep comes back the other way
    const ch0 = StationBoss.prototype.choose;
    StationBoss.prototype.choose = function (dh) { const r = ch0.call(this, dh); if (this.act && this.act.k === 'swipe' && this.phase >= 3) this.act.combo = 2; return r; };

    BS.CLS[ID] = StationBoss;
    if (G.Run.BOSS_HOME && !G.Run.BOSS_HOME[ID]) G.Run.BOSS_HOME[ID] = 'ruin'; // (its numbers are the deep tier's: met in another tier it takes that tier's strength, runplan.js bossTierK)
    if (G.Blame && G.Blame.BOSS) G.Blame.BOSS[ID] = { swipe: '薙ぎ払い', stab: '突き刺し', grid: 'レーザーの格子', gaze: '照射', hurl: 'ボンベ', wire: '光線', drop: '落下', cross: '回る光線', dispatch: '応援' };

    // ---------------------------------------------------------------- the hall: the sleeping machine under the roof where it will wake
    const LG = G.LevelGen, lb = LG && LG.boss;
    if (lb && !lb._fbStation) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try {
          const ids = Array.isArray(bossId) ? bossId : [bossId];
          if (w && ids.includes(ID) && w.arenaCenter && !w.final && !w.abyssIds) { // (not in extra's last hall of falling tiles: bossabyss.js)
            const n = ids.length, sp = SPREAD[n] || [0]; w.fbStationProps = [];
            ids.forEach((id, i) => {
              if (id !== ID) return;
              const g = new THREE.Group(), J = buildBody(g), x = w.arenaCenter.x + (sp[i] || 0), z = w.arenaCenter.z - 6; applyVariant(J, n > 1 ? i % VARS.length : 0);
              g.position.set(x, 0, z); g.updateMatrixWorld(true); poseNap(J, roofOver(w, x, z));
              // (one of each light, too thin to see, for the warm-up: their shaders made with the rest)
              for (const b of [J.beams[0], J.sheets[0]]) { b.visible = true; b.scale.setScalar(0.002); b.position.set(0, J.core.position.y, 0); } J.bare.visible = true; J.M.halo.opacity = 0.001;
              w.group.add(g); w.fbStationProps.push(g);
            });
          }
        } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbStation = true;
    }
  }
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
