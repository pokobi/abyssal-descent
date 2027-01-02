'use strict';
// The guardian of the snowy peak (snowpeak), 白魔 (THE WHITE DEATH): a beast like a bear, as big as a mountain hut, that years of blizzards have
// iced over. Plates of old ice lie on its shoulders and over its face, a ridge of it stands along its back; under them a coat of long hair hangs to
// its knees. It sleeps under a drift until somebody comes.
//  - The crack over its brow is the weak spot: a slide on its belly into a wall leaves it sprawled and the crack wide open. At two thirds of its
//    health half of the mask falls off and the whole of its face is soft; at one third the ridge on its back breaks.
//  - Four paws, each planted on a point of the floor until it is its turn to step (stepFeet); the legs are worked out from there (poseBody). In a
//    shared game only the joints go to the guests: how bright this or that burns rides on the places of two hidden joints (sig, sig2), read back on
//    both sides (readLooks); the drift it pushes before it and the one it digs under are joints too. Every joint is made in the constructor.
//  - The ice out of the floor, the icicles and the rolling bank of snow are drawn by G.vfx.spikes (kinds 'pice', 'picicle' and 'pbank', added here),
//    which a shared game already sends on; how each stands is worked out from its place alone, the same on every screen.
(function () {
  const ID = 'fb_snowpeak', FIELD = 'snowpeak';
  const DEF = {
    id: ID, name: '白魔', title: 'THE WHITE DEATH', icon: '🏔️', field: true,
    desc: '吹雪の夜に山小屋を襲うと語られてきた獣。毛並みに積もった雪が幾冬もかけて氷の鎧に変わった。眠る姿は雪だまりと見分けがつかない。',
    mech: ['仮面の割れ目が弱点（+50%）', '雪崩滑りを壁に誘うと仮面を打って動けなくなる（+100%）', 'HP2/3で仮面が半分落ち顔全体が弱点になる', '爪の薙ぎ払い・叩きつけの衝撃・雪の壁はジャンプで回避', '氷柱は落ちた後に砕け散る', '身震いは離れて回避', '雪に潜ったら足元の印から出る'],
  };
  if (G.BOSSES && !G.BOSSES.some((b) => b.id === ID)) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
  if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['ice', 'wind'];
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {})[FIELD] = ID; } // (its field's guardian, every time: runplan.js R.fixedBoss)
  // ---- the numbers, in one place (base health and blows at the middle tier's measure: R.TIER_POW.halls = 4550 / 23)
  const NUM = {
    hp: 4550,
    dmg: { rake: 26, slam: 33, ring: 17, shake: 25, slide: 32, icicle: 22, shatter: 16, spines: 13, wave: 22, burrow: 32 },
    mul: { core: 1.5, coreDown: 2.0, down: 1.15, ice: 0.75, leg: 0.85 },
    down: 3.0,
    speed: 3.7, turn: 1.8, range: 6.4, radius: 2.5,
    cd: [1.5, 1.2, 1.0],
    p2: 2 / 3, p3: 1 / 3,
  };
  // ---- the three looks (a group of two or three in the extra wears them: setVariant). Each material's colour over what is painted at the
  // corners; core: the light in the crack and the veins of the ice; eye; edge: the light caught along its outline
  const VARS = [
    { fur: [2.5, 2.6, 2.75], skin: [1, 1, 1], ice: [1, 1, 1], snow: [1.9, 1.95, 2.0], core: 0x5cc8ff, eye: 0x62c4ff, edge: 0x7f98ac },                                  // white over slate, blue ice
    { fur: [0.5, 0.39, 0.33], skin: [0.6, 0.5, 0.45], ice: [6.5, 1.0, 0.22], snow: [1.7, 1.7, 1.8], core: 0xffa838, eye: 0xffb040, edge: 0x9a7c58 }, // black-brown, old yellow ice
    { fur: [1.9, 1.35, 1.25], skin: [0.8, 0.5, 0.5], ice: [3.2, 0.34, 0.3], snow: [1.9, 1.7, 1.72], core: 0xff3a44, eye: 0xff5050, edge: 0xb06068 },     // ice gone red with blood
  ];
  const COL = { phys: 0xff5030, ice: 0x60c8ff };
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] }; // (where a group stands, multiboss.js)

  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const PI = Math.PI, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, k) => a + (b - a) * k;
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const HB = () => G.enemies._.HB;
  let SEEDN = 7; const rnd = (a, b) => { SEEDN = (SEEDN * 16807) % 2147483647; return a + (b - a) * SEEDN / 2147483647; };

  // ================================================================ the shapes (made once, kept)
  // Metres, the front +z, its left +x. The body's own middle stands BY over the floor.
  const BY = 3.45, PAW = 0.34;
  const FORE = { at: [1.12, -0.3, 1.5], l: [1.3, 1.25, 0.5] }, HIND = { at: [0.95, -0.1, -1.75], l: [1.35, 1.25, 0.68] };
  const NK = [[0, 0.5, 2.15], [0, 0.04, 0.8], [0, 0.06, 0.82]];   // the neck's two joints and the head's, each in the one before
  const SNOW = [0.95, 0.96, 0.97], PALE = [0.83, 0.84, 0.84], SLATE = [0.37, 0.4, 0.45], DARK = [0.17, 0.185, 0.215], SKIN = [0.12, 0.12, 0.135], BONE = [0.86, 0.83, 0.74], GUM = [0.34, 0.12, 0.13];
  const DEEP = [0.2, 0.42, 0.58], CLEAR = [0.5, 0.72, 0.84], RIME = [0.88, 0.94, 0.97];
  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const H = HB(), S = G.GFX.S, { paint, xf, cmerge, fbm, vn } = H, Gm = {}; SEEDN = 7;
    const c01 = (v) => clamp(v, 0, 1), mixc = (o, c, k) => { o[0] = lerp(o[0], c[0], k); o[1] = lerp(o[1], c[1], k); o[2] = lerp(o[2], c[2], k); }, lin = (v) => Math.pow(c01(v), 2.2);
    const sculpt = (fn, b0, b1, cell, col, uvk) => H.sculpt(fn, b0, b1, cell, col, uvk);
    // ---- colours. The coat: snow-white along the back, slate lower down, near black on the belly and the legs (w: how far up this part sits)
    const coatAt = (x, y, z, ny, w, o) => {
      const n = fbm(x * 0.9 + 3, y * 0.9, z * 0.9), m = c01(w + y * 0.34 + ny * 0.42 + (n - 0.5) * 1.5);
      for (let i = 0; i < 3; i++) o[i] = m < 0.42 ? lerp(DARK[i], SLATE[i], m / 0.42) : lerp(SLATE[i], PALE[i], (m - 0.42) / 0.58); mixc(o, SNOW, c01((ny - 0.45) * 2 + (n - 0.45) * 1.2 + (w - 0.3)) * 0.85); return o;
    };
    const under = (w, k) => (x, y, z, nx, ny, nz, o) => { coatAt(x, y, z, ny, w, o); const s = (0.5 + 0.35 * vn(x * 12, y * 5, z * 12)) * (k || 1); o[0] *= s; o[1] *= s; o[2] *= s; };
    const iceC = (sd, rime) => (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 1.7 + sd, y * 1.7, z * 1.7), v = vn(x * 6 + sd, y * 6, z * 6), k = 0.78 + 0.4 * v; for (let i = 0; i < 3; i++) o[i] = lerp(DEEP[i], CLEAR[i], c01(n * 1.5 - 0.25)) * k;
      mixc(o, RIME, c01((ny - 0.3) * 1.5 + (n - 0.5) * 1.6) * (rime ?? 0.75));
    };
    // ---- hair: a lock is three faces wide at its root and thins to a point, lying along d and sinking with its weight
    const A0 = V(), D0 = V(), N0 = V(), C0 = V(), Q0 = V();
    const mkHair = () => ({ p: [], n: [], c: [], u: [], i: [] });
    function lock(B, p, n, d, l, w, col, o) {
      o = o || {}; const base = B.p.length / 3, K = [0, 0.38, 0.74, 1], puff = o.puff ?? 0.16, sag = o.sag ?? 0.2, tone = rnd(0.82, 1.14), tw = rnd(-0.22, 0.22), full = o.full; C0.crossVectors(n, d).normalize();
      for (let r = 0; r < 4; r++) {
        const k = K[r], b = l * puff * Math.sin(k * 2.6 + 0.15); Q0.copy(p).addScaledVector(n, b - 0.05 * (1 - k)).addScaledVector(d, l * k).addScaledVector(C0, tw * l * k * k); Q0.y -= sag * l * k * k;
        const ww = w * [0.9, 1, 0.66, 0][r], sh = [0.42, 0.76, 1.0, 1.16][r] * tone;
        for (const s of r === 3 ? [0] : [-1, 0, 1]) {
          B.p.push(Q0.x + C0.x * s * ww + n.x * (s ? 0 : ww * 0.5), Q0.y + C0.y * s * ww + n.y * (s ? 0 : ww * 0.5), Q0.z + C0.z * s * ww + n.z * (s ? 0 : ww * 0.5));
          A0.copy(n).multiplyScalar(0.8).addScaledVector(C0, s * 0.55).addScaledVector(d, 0.3 * k).normalize(); B.n.push(A0.x, A0.y, A0.z); const q = sh * (s ? 0.84 : 1.06); B.c.push(lin(col[0] * q), lin(col[1] * q), lin(col[2] * q)); B.u.push((s * w + p.x + p.z) * 2.2, l * k * 1.5 + p.y);
        }
      }
      for (let r = 0; r < 2; r++) for (let s = 0; s < 2; s++) { const a = base + r * 3 + s, e = a + 3; B.i.push(a, e, a + 1, a + 1, e, e + 1); } B.i.push(base + 6, base + 9, base + 7, base + 7, base + 9, base + 8);
      if (full) { for (let r = 0; r < 2; r++) { const a = base + r * 3, e = a + 3; B.i.push(a + 2, e + 2, a, a, e + 2, e); } B.i.push(base + 8, base + 9, base + 6); }
    }
    const hairGeo = (B) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2)); g.setIndex(B.i); return g; };
    // a coat over a shape: n locks, rooted where lines drawn in on it from all round meet it. o: a, b: the line those are drawn in on; ez: how far
    // they may lean along z; len, w; way(p, n, d): which way it lies; tint(p, ny): the colour; keep(p, n)
    const P1 = V(), E1 = V(), G1 = V(), col = [0, 0, 0];
    function coat(B, fn, o) {
      let made = 0; for (let t = 0; t < o.n * 3 && made < o.n; t++) {
        const k = rnd(0, 1), a = rnd(0, PI * 2), lz = rnd(-(o.ez ?? 0.5), o.ez ?? 0.5), R = o.R || 3.2; E1.set(Math.cos(a), Math.sin(a), lz).normalize(); P1.set(lerp(o.a[0], o.b[0], k), lerp(o.a[1], o.b[1], k), lerp(o.a[2], o.b[2], k)).addScaledVector(E1, R);
        let hit = false; for (let i = 0, far = 0; i < 40 && far < R; i++) { const d = fn(P1.x, P1.y, P1.z); if (d < 0.02) { hit = true; break; } P1.addScaledVector(E1, -d * 0.8); far += d * 0.8; } if (!hit) continue;
        const e = 0.05, f0 = fn(P1.x, P1.y, P1.z); G1.set(fn(P1.x + e, P1.y, P1.z) - f0, fn(P1.x, P1.y + e, P1.z) - f0, fn(P1.x, P1.y, P1.z + e) - f0).normalize(); if (o.keep && !o.keep(P1, G1)) continue;
        D0.set(0, -0.8, -0.6); if (o.way) o.way(P1, G1, D0); D0.x += rnd(-0.25, 0.25); D0.y += rnd(-0.18, 0.18); D0.z += rnd(-0.25, 0.25); D0.addScaledVector(G1, -D0.dot(G1)); if (D0.lengthSq() < 0.02) D0.set(rnd(-1, 1), 0, -1).addScaledVector(G1, G1.z); D0.normalize(); if (!o.stiff && G1.y < 0.1) { D0.y -= 1.6 * Math.min(1, 0.1 - G1.y); D0.normalize(); } N0.copy(G1);
        const l = (typeof o.len === 'function' ? o.len(P1, G1) : o.len) * rnd(0.72, 1.25); coatAt(P1.x + (o.ox || 0), P1.y + (o.oy || 0), P1.z + (o.oz || 0), G1.y, o.w0 ?? 0.3, col); if (o.tint) o.tint(P1, G1, col); lock(B, P1, N0, D0, l, (o.w || 0.16) * rnd(0.8, 1.25), col, o); made++;
      }
      return B;
    }
    // ---- ice: a crystal with flat faces, from p along d
    function crys(p, d, len, r, o) {
      o = o || {}; const n = o.sides || 5, sd = o.seed || 1, fl = o.flat || 1, m = o.mid ?? 0.62, pos = [], ix = []; D0.set(...d).normalize(); N0.set(Math.abs(D0.y) > 0.9 ? 1 : 0, Math.abs(D0.y) > 0.9 ? 0 : 1, 0).cross(D0).normalize(); C0.crossVectors(D0, N0);
      const at = (k, q, ring) => { for (let i = 0; i < n; i++) { const a = (i + 0.35 * vn(i * 3.1, sd, ring)) / n * PI * 2 + sd, rr = r * q * (0.8 + 0.4 * vn(i * 5.3 + sd, ring * 2.7, sd)); pos.push(p[0] + D0.x * len * k + (N0.x * Math.cos(a) * fl + C0.x * Math.sin(a)) * rr, p[1] + D0.y * len * k + (N0.y * Math.cos(a) * fl + C0.y * Math.sin(a)) * rr, p[2] + D0.z * len * k + (N0.z * Math.cos(a) * fl + C0.z * Math.sin(a)) * rr); } };
      at(-0.12, 0.85, 0); at(m * (0.9 + 0.2 * vn(sd, 1, 2)), 0.82, 1); const tx = (vn(sd, 5, 1) - 0.5) * r * 0.9, tz = (vn(sd, 9, 4) - 0.5) * r * 0.9; pos.push(p[0] + D0.x * len + N0.x * tx + C0.x * tz, p[1] + D0.y * len + N0.y * tx + C0.y * tz, p[2] + D0.z * len + N0.z * tx + C0.z * tz);
      for (let i = 0; i < n; i++) { const a = i, b = (i + 1) % n; ix.push(a, b, a + n, b, b + n, a + n, a + n, b + n, n * 2); }
      let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g = g.toNonIndexed(); g.computeVertexNormals();
      const px = p.slice(), dx = [D0.x, D0.y, D0.z], base = iceC(sd * 1.7, o.rime ?? 0.35); return paint(g, (x, y, z, nx, ny, nz, c) => { base(x, y, z, nx, ny, nz, c); const k = ((x - px[0]) * dx[0] + (y - px[1]) * dx[1] + (z - px[2]) * dx[2]) / len; mixc(c, RIME, c01((k - 0.5) * 1.5) * 0.7); const s = 0.62 + 0.45 * c01(k * 1.6); c[0] *= s; c[1] *= s; c[2] *= s; }, 0.9);
    }
    // a plate of it grown over a shape: fn thickened by th where `in` is inside, its faces flat
    const plate = (fn, th, inn, b0, b1, cell, sd) => { let g = H.sculpt((x, y, z) => { const d = fn(x, y, z), b = th * (0.55 + 0.9 * vn(x * 1.9 + sd, y * 1.9, z * 1.9)); return S.smax(S.smax(d - b, -(d + 0.1), 0.02), inn(x, y, z) + 0.2 * (vn(x * 2.6 + sd, y * 2.6, z * 2.6) - 0.5), 0.02); }, b0, b1, cell, iceC(sd, 0.8), 1); g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('normal'); g.computeVertexNormals(); return paint(g, iceC(sd, 0.8), 0.9); };

    // ---------------------------------------------------------------- the trunk, in two: it bends at the waist
    const trunk = (x, y, z) => {
      const ax = Math.abs(x); let d = S.ell(x, y, z, 0, 0.0, 1.15, 1.35, 1.38, 1.6);
      d = S.smin(d, S.ell(x, y, z, 0, 1.15, 1.0, 0.82, 0.82, 1.25), 0.6); d = S.smin(d, S.ell(ax, y, z, 1.02, 0.1, 1.35, 0.62, 1.2, 0.85), 0.35); d = S.smin(d, S.ell(x, y, z, 0, 0.1, 2.0, 0.85, 0.95, 0.75), 0.45);
      d = S.smin(d, S.ell(x, y, z, 0, -0.05, -0.55, 1.25, 1.22, 1.7), 0.5); d = S.smin(d, S.ell(x, y, z, 0, 0.3, -1.85, 1.15, 1.2, 1.2), 0.45); return S.smin(d, S.ell(ax, y, z, 0.86, -0.05, -1.75, 0.56, 1.15, 0.95), 0.35);
    };
    Gm.chest = sculpt((x, y, z) => S.smax(trunk(x, y, z), -0.4 - z, 0.03), [-1.9, -1.7, -0.5], [1.9, 2.2, 3.0], 0.17, under(0.5), 1);
    Gm.rump = sculpt((x, y, z) => S.smax(trunk(x, y, z), z + 0.05, 0.03), [-1.7, -1.6, -3.3], [1.7, 1.8, 0.02], 0.17, under(0.5), 1);
    const flow = (p, n, d) => { d.set(n.x * 0.2, -0.62 - 0.35 * (1 - Math.abs(n.y)), -0.85 + 0.35 * (1 - Math.max(0, n.y))); };
    const long = (p, n) => lerp(0.72, 1.35, c01(0.35 - n.y * 0.7)) * (p.y > 1.2 ? 1.15 : 1);
    { const B = mkHair(); coat(B, trunk, { n: 1750, a: [0, 0, -0.3], b: [0, 0.1, 2.3], len: long, w: 0.092, w0: 0.56, way: flow, keep: (p) => p.z > -0.45 && p.z < 2.75 }); Gm.furC = hairGeo(B); }
    { const B = mkHair(); coat(B, trunk, { n: 1500, a: [0, 0, -0.1], b: [0, 0.2, -2.3], len: long, w: 0.092, w0: 0.56, ez: 0.9, way: (p, n, d) => { flow(p, n, d); if (n.z < -0.5) d.set(n.x * 0.3, -1, -0.1); }, keep: (p) => p.z < 0.05 }); Gm.furR = hairGeo(B); }
    // what hangs: curtains of long hair (from its root down -y), swung by how it moves
    const curtain = (n, l0, l1, wx, sd) => { const B = mkHair(); for (let i = 0; i < n; i++) { const x = rnd(-wx, wx), z = rnd(-0.16, 0.16), s = z > 0 ? 1 : -1, k = rnd(0, 1); N0.set(rnd(-0.3, 0.3), 0.15, s).normalize(); D0.set(rnd(-0.14, 0.14), -1, rnd(-0.1, 0.1)).normalize(); for (let j = 0; j < 3; j++) col[j] = lerp(SLATE[j], PALE[j], k * 0.8); lock(B, P1.set(x, rnd(-0.1, 0.25), z), N0.clone(), D0.clone(), rnd(l0, l1) * (1 - 0.35 * Math.abs(x) / wx), 0.085, col, { full: true, puff: 0.06, sag: 0 }); } void sd; return hairGeo(B); };
    Gm.hang = [curtain(54, 0.55, 0.95, 0.55, 1), curtain(48, 0.5, 1.0, 0.5, 2), curtain(40, 0.4, 0.75, 0.42, 3)];
    // ---- the neck: two short lengths along +z, thick with mane
    const n1f = (x, y, z) => S.smin(S.cone(x, y, z, 0, -0.05, -0.5, 0, 0, 0.85, 1.0, 0.8), S.ell(x, y, z, 0, -0.5, 0.25, 0.6, 0.7, 0.75), 0.3), n2f = (x, y, z) => S.smin(S.cone(x, y, z, 0, 0, -0.3, 0, 0.03, 0.9, 0.82, 0.68), S.ell(x, y, z, 0, -0.42, 0.25, 0.5, 0.55, 0.6), 0.25);
    Gm.n1 = sculpt(n1f, [-1.2, -1.4, -1.5], [1.2, 1.1, 1.7], 0.17, under(0.45, 0.8), 1.2); Gm.n2 = sculpt(n2f, [-1, -1.15, -1.15], [1, 0.95, 1.6], 0.15, under(0.45, 0.8), 1.2);
    const mane = (p, n, d) => { d.set(n.x * 0.5, -0.35 - 0.5 * (1 - Math.max(0, n.y)), -1); };
    { const B = mkHair(); coat(B, n1f, { n: 560, a: [0, 0, -0.5], b: [0, 0, 0.9], R: 2, len: (p, n) => lerp(0.85, 1.4, c01(0.4 - n.y)), w: 0.085, way: mane, puff: 0.24, w0: 0.58 }); Gm.furN1 = hairGeo(B); }
    { const B = mkHair(); coat(B, n2f, { n: 500, a: [0, 0, -0.3], b: [0, 0, 0.95], R: 2, len: (p, n) => lerp(0.75, 1.3, c01(0.4 - n.y)), w: 0.078, way: mane, puff: 0.27, w0: 0.58 }); Gm.furN2 = hairGeo(B); }

    // ---------------------------------------------------------------- the head, along +z: a bear's, broad over the cheeks, the muzzle blunt
    const EYE = [0.36, 0.2, 0.93];
    const headF = (x, y, z) => {
      const ax = Math.abs(x); let d = S.ell(x, y, z, 0, 0.1, 0.22, 0.7, 0.62, 0.74); d = S.smin(d, S.ell(ax, y, z, 0.48, -0.14, 0.36, 0.3, 0.42, 0.46), 0.18); d = S.smin(d, S.cone(x, y, z, 0, -0.03, 0.75, 0, -0.1, 1.62, 0.43, 0.29), 0.2);
      d = S.smin(d, S.cap(ax, y, z, 0.12, 0.42, 0.72, 0.42, 0.33, 0.78, 0.13), 0.12); d = S.smin(d, S.ell(ax, y, z, 0.15, -0.2, 1.62, 0.18, 0.17, 0.24), 0.08); d = S.smin(d, S.ell(x, y, z, 0, 0.1, 1.82, 0.19, 0.13, 0.13), 0.04);
      d = S.smax(d, -S.sph(ax, y, z, 0.4, 0.2, 0.98, 0.13), 0.05); d = S.smax(d, -S.sph(ax, y, z, 0.085, 0.09, 1.96, 0.055), 0.02); return S.smax(d, -(y + 0.3 + 0.05 * Math.sin(z * 3)), 0.04);
    };
    const headC = (x, y, z, nx, ny, nz, o) => {
      coatAt(x, y, z, ny, 0.24, o); const s = 0.6 + 0.35 * vn(x * 14, y * 14, z * 9); o[0] *= s; o[1] *= s; o[2] *= s; const ax = Math.abs(x);
      if (z > 1.72 && y > -0.03) { o[0] = o[1] = 0.035; o[2] = 0.045; } else if (ny < -0.6 && y < -0.2) { const k = 0.6 + 0.5 * vn(x * 20, 1, z * 12); o[0] = GUM[0] * k; o[1] = GUM[1] * k; o[2] = GUM[2] * k; } else if (Math.hypot(ax - 0.38, y - 0.2, (z - 0.95) * 0.9) < 0.2) { o[0] *= 0.2; o[1] *= 0.2; o[2] *= 0.25; } else if (z > 1.2) mixc(o, SKIN, c01((z - 1.25) * 1.6) * 0.6 * c01(0.9 - y * 2));
    };
    Gm.head = sculpt(headF, [-0.95, -0.7, -0.65], [0.95, 0.85, 2.1], 0.062, headC, 1.6);
    { const B = mkHair(), on = (p, n) => !(p.z > 1.35 || p.y < -0.28 || (Math.hypot(Math.abs(p.x) - 0.38, p.y - 0.2, p.z - 0.95) < 0.24) || (p.y > 0.3 && p.z > 0.1 && p.z < 1.3)); void on; coat(B, headF, { n: 430, a: [0, 0, 0], b: [0, 0, 1.2], R: 1.6, len: (p) => (p.z > 0.9 ? 0.22 : Math.abs(p.x) > 0.45 ? 0.72 : 0.46), w: 0.05, puff: 0.24, way: (p, n, d) => d.set(n.x * 0.7, -0.3 - (p.y < 0 ? 0.5 : 0), -1), keep: on, w0: 0.5 }); coat(B, headF, { n: 130, a: [0, 0, 0.1], b: [0, 0, 1.1], R: 1.6, len: 0.26, w: 0.05, puff: 0.03, sag: 0, way: (p, n, d) => d.set(n.x * 0.5, 0, -1), keep: (p) => p.y > 0.28 && p.z > -0.1 && p.z < 1.3 && Math.abs(p.x) > 0.12, w0: 0.1 }); Gm.furH = hairGeo(B); }
    const fang = (x, y, z, l, r, bend, lean) => { const g = new THREE.ConeGeometry(r, l, 7, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.5 - p.getY(i) / l; p.setZ(i, p.getZ(i) - bend * (1 - k) * (1 - k)); } g.translate(0, l / 2, 0); g.computeVertexNormals(); return xf(g, [x, y, z], [lean, 0, 0]); };
    const toothC = (x, y, z, nx, ny, nz, o) => { const k = 0.8 + 0.25 * vn(x * 30, y * 20, z * 30); o[0] = BONE[0] * k; o[1] = BONE[1] * k; o[2] = BONE[2] * k; };
    { const L = []; for (const s of [-1, 1]) { L.push(fang(s * 0.23, -0.27, 1.62, 0.44, 0.07, 0.1, PI)); for (let i = 0; i < 5; i++) L.push(fang(s * (0.27 + i * 0.03), -0.28, 1.36 - i * 0.15, 0.13 + (i % 2) * 0.05, 0.05, 0, PI)); } for (let i = 0; i < 4; i++) L.push(fang(-0.12 + i * 0.08, -0.28, 1.78, 0.1, 0.035, 0, PI)); Gm.teeth = paint(cmerge(L), toothC, 5); }
    const jawF = (x, y, z) => { const ax = Math.abs(x); let d = S.cone(x, (y + 0.08) * 1.25, z, 0, 0, 0.1, 0, -0.03, 1.2, 0.4, 0.2); d = S.smin(d, S.ell(ax, y, z, 0.36, 0.05, 0.05, 0.14, 0.26, 0.3), 0.12); return S.smax(d, y - 0.03 - 0.05 * Math.abs(x), 0.03); };
    Gm.jaw = sculpt(jawF, [-0.65, -0.6, -0.45], [0.65, 0.4, 1.55], 0.07, (x, y, z, nx, ny, nz, o) => { if (ny > 0.5) { const k = 0.55 + 0.5 * vn(x * 20, 1, z * 12); o[0] = GUM[0] * k; o[1] = GUM[1] * k; o[2] = GUM[2] * k; } else { coatAt(x, y, z, ny, 0.18, o); const s = 0.55 + 0.3 * vn(x * 14, y * 14, z * 9); o[0] *= s; o[1] *= s; o[2] *= s; } }, 1.6);
    { const L = []; for (const s of [-1, 1]) { L.push(fang(s * 0.17, 0, 1.2, 0.34, 0.06, 0.06, 0)); for (let i = 0; i < 4; i++) L.push(fang(s * (0.2 + i * 0.03), 0, 0.98 - i * 0.15, 0.12, 0.045, 0, 0)); } Gm.jteeth = paint(cmerge(L), toothC, 5); Gm.tongue = sculpt((x, y, z) => S.ell(x, y, z, 0, 0.05, 0.62, 0.15, 0.06, 0.5), [-0.25, -0.1, 0], [0.25, 0.2, 1.3], 0.07, (x, y, z, nx, ny, nz, o) => { const k = 0.8 - 0.3 * c01(1 - Math.abs(x) * 20); o[0] = 0.46 * k; o[1] = 0.17 * k; o[2] = 0.18 * k; }, 2); }
    { const B = mkHair(); for (let i = 0; i < 46; i++) { const x = rnd(-0.3, 0.3), z = rnd(0.1, 1.05); N0.set(x * 2, -0.6, 0.3).normalize(); D0.set(x * 0.4, -1, -0.45).normalize(); const sh = rnd(0.2, 0.9); for (let j = 0; j < 3; j++) col[j] = lerp(SLATE[j], PALE[j], sh); lock(B, P1.set(x, -0.3, z), N0.clone(), D0.clone(), rnd(0.25, 0.6), 0.07, col, { full: true, puff: 0.08, sag: 0 }); } Gm.beard = hairGeo(B); }
    Gm.ear = sculpt((x, y, z) => S.smax(S.ell(x, y, z, 0, 0.14, 0, 0.24, 0.26, 0.1), -S.ell(x, y, z, 0, 0.16, 0.12, 0.15, 0.17, 0.1), 0.03), [-0.35, -0.2, -0.2], [0.35, 0.5, 0.25], 0.06, (x, y, z, nx, ny, nz, o) => { const k = z > 0.02 && Math.hypot(x, y - 0.16) < 0.15 ? 0.4 : 1; for (let i = 0; i < 3; i++) o[i] = SLATE[i] * k * (0.8 + 0.3 * vn(x * 20, y * 20, z)); }, 2);
    Gm.eye = new THREE.SphereGeometry(0.085, 12, 9); Gm.EYE = EYE;
    // the mask: old ice over its brow and nose, in two halves, a crown of splinters swept back from it; what burns in the crack between them
    const crackX = (y, z) => 0.05 * Math.sin(z * 7) + 0.045 * Math.sin(y * 13 + z * 3);
    for (const s of [1, -1]) {
      const g = plate(headF, 0.13, (x, y, z) => { const ax = Math.abs(x); let d = 0.2 - 0.14 * c01((z - 1) * 2) - y; d = S.smax(d, z - 1.5, 0.05); d = S.smax(d, -0.3 - z, 0.05); d = S.smax(d, 0.17 - S.sph(ax, y, z, 0.42, 0.17, 1.0, 0.0), 0.02); return S.smax(d, 0.055 * (1 - c01((z - 1.15) * 3)) + 0.02 - s * (x - crackX(y, z)), 0.01); }, [-0.95, 0.0, -0.6], [0.95, 1.0, 1.75], 0.085, 3 + s);
      const L = [g]; for (const [x, y, z, dx, dy, dz, l, r] of [[0.24, 0.66, 0.42, 0.25, 0.75, -0.75, 1.5, 0.17], [0.52, 0.5, 0.35, 0.72, 0.55, -0.8, 1.25, 0.16], [0.36, 0.62, 0.05, 0.4, 0.5, -1, 1.1, 0.15], [0.66, 0.2, 0.25, 1, 0.12, -0.85, 0.85, 0.13], [0.3, 0.5, 0.95, 0.5, 0.9, 0.1, 0.34, 0.1], [0.12, 0.62, 0.68, 0.12, 1, -0.35, 0.6, 0.11]]) L.push(crys([s * x, y, z], [s * dx, dy, dz], l * rnd(0.85, 1.12), r, { seed: 11 + x * 7 + z * 5 + s, flat: 0.8 }));
      Gm['mask' + s] = cmerge(L);
    }
    Gm.core = sculpt((x, y, z) => S.smax(Math.abs(headF(x, y, z)) - 0.055, Math.max(Math.abs(x - crackX(y, z)) - 0.12 * c01(1.15 - Math.abs(z - 0.62) * 1.05), Math.abs(z - 0.62) - 0.78, 0.12 - y), 0.01), [-0.35, 0.05, -0.3], [0.35, 0.95, 1.55], 0.055, (x, y, z, nx, ny, nz, o) => { const k = 0.35 + 0.65 * c01(1.2 - Math.abs(x - crackX(y, z)) * 8); o[0] = o[1] = o[2] = k; }, 2);

    // ---------------------------------------------------------------- the ice on its back: what stays, what breaks
    const top = (z, x) => { let y = 2.6; for (let i = 0; i < 60; i++) { const d = trunk(x || 0, y, z); if (d < 0.01) break; y -= d * 0.8; } return y; };
    const ridge = (rows) => cmerge(rows.map(([x, z, l, r, lx, lz], i) => crys([x, top(z, x) - 0.12, z], [lx, 1, lz], l, r, { seed: i * 3.7 + z * 2 + 5, flat: 0.72, sides: 6 - (i % 2) })));
    Gm.ridgeA = ridge([[0.62, 1.85, 0.8, 0.2, 0.55, -0.5], [-0.55, 1.9, 0.9, 0.22, -0.5, -0.45], [0.7, 0.75, 0.9, 0.24, 0.6, -0.6], [-0.75, 0.9, 0.75, 0.2, -0.7, -0.5], [0.66, -0.1, 0.7, 0.2, 0.6, -0.7], [-0.6, 0.05, 0.9, 0.22, -0.5, -0.7], [0.1, 2.15, 0.7, 0.2, 0.05, -0.25]]);
    Gm.ridgeB = ridge([[0.12, 1.55, 1.9, 0.34, 0.1, -0.42], [-0.22, 1.0, 2.5, 0.4, -0.16, -0.5], [0.3, 0.5, 2.15, 0.36, 0.26, -0.6], [-0.3, 0.15, 1.7, 0.32, -0.25, -0.65], [0.36, 1.15, 1.5, 0.27, 0.4, -0.45], [-0.5, 1.45, 1.3, 0.25, -0.5, -0.4]]);
    Gm.stubs = ridge([[0.12, 1.55, 0.5, 0.36, 0.1, -0.2], [-0.22, 1.0, 0.6, 0.42, -0.1, -0.2], [0.3, 0.5, 0.5, 0.38, 0.2, -0.2], [-0.3, 0.15, 0.4, 0.34, -0.2, -0.3]]);
    Gm.ridgeR = ridge([[0.1, -0.5, 1.5, 0.3, 0.1, -0.7], [-0.28, -0.95, 1.2, 0.26, -0.3, -0.75], [0.3, -1.25, 1.15, 0.26, 0.3, -0.8], [-0.1, -1.75, 1.0, 0.24, -0.1, -0.9], [0.22, -2.2, 0.75, 0.2, 0.2, -1], [-0.7, -1.5, 0.6, 0.18, -0.8, -0.7], [0.75, -0.75, 0.65, 0.18, 0.8, -0.7]]);
    // the plates over the shoulders (one slab and the splinters along its edge), smaller ones on the haunches
    const slab = (s, x, y, z, rx, ry, rz, sd) => plate(trunk, 0.3, (px, py, pz) => S.ell(px * s, py, pz, x, y, z, rx, ry, rz), s > 0 ? [0.2, y - ry - 0.3, z - rz - 0.3] : [-2.2, y - ry - 0.3, z - rz - 0.3], s > 0 ? [2.2, y + ry + 0.3, z + rz + 0.3] : [-0.2, y + ry + 0.3, z + rz + 0.3], 0.17, sd);
    for (const s of [1, -1]) {
      const L = [slab(s, 1.35, 0.65, 1.35, 0.85, 0.85, 0.95, 4 + s)]; for (const [y, z, l, dy, dz] of [[1.25, 1.5, 1.15, 0.75, -0.35], [1.1, 0.95, 1.3, 0.6, -0.7], [0.7, 0.62, 0.95, 0.15, -0.9], [0.25, 0.7, 0.75, -0.35, -0.8]]) L.push(crys([s * (1.15 + (1.25 - y) * 0.25), y, z], [s * 0.9, dy, dz], l, 0.22, { seed: y * 9 + z + s, flat: 0.6 })); Gm['plate' + s] = cmerge(L);
    }
    Gm.haunch = cmerge([1, -1].map((s) => slab(s, 1.25, 0.6, -1.85, 0.6, 0.6, 0.75, 9 + s)));

    // ---------------------------------------------------------------- the legs: each length from its joint down -y
    const seg = (l, ra, rb, mus) => (x, y, z) => { let d = S.cone(x, y, z, 0, 0, 0, 0, -l, 0, ra, rb); if (mus) d = S.smin(d, S.ell(x, y, z, 0, -l * 0.3, mus[0], mus[1], l * 0.5, mus[2]), 0.2); return d; };
    const legHair = (B, fn, l, o) => coat(B, fn, Object.assign({ a: [0, -0.05, 0], b: [0, -l, 0], R: 1.5, ez: 0, way: (p, n, d) => d.set(n.x * 0.15, -1, n.z * 0.1 - 0.25), w0: -0.05, w: 0.13 }, o));
    const ringCoat = (B, fn, l, o) => { const f2 = (x, y, z) => fn(x, z, -y); void f2; return legHair(B, fn, l, o); };
    // (lines drawn in level on a leg: coat leans them along z only, so the leg is laid along z for it and stood up again)
    const legFur = (fn, l, n, len, w, w0) => { const B = mkHair(); coat(B, (x, y, z) => fn(x, -z, y), { n, stiff: true, a: [0, 0, 0.0], b: [0, 0, l], R: 1.5, ez: 0.15, len, w, w0, puff: 0.12, sag: 0, way: (p, q, d) => d.set(q.x * 0.1, q.y * 0.1, 1), tint: (p, q, c) => { const k = vn(p.x * 3, p.y * 3, p.z * 2), m = c01((w0 > 0 ? 1.5 - p.z / l : 0.62 - p.z / l * 0.6) + (k - 0.5) * 0.9), h = m * 2; for (let i = 0; i < 3; i++) c[i] = h < 1 ? lerp(DARK[i] * 1.15, SLATE[i] * 1.05, h) : lerp(SLATE[i] * 1.05, PALE[i], h - 1); } }); const g = hairGeo(B); g.rotateX(PI / 2); return g; };
    void ringCoat; Gm.leg = {};
    for (const [k, D, a, b, c] of [['f', FORE, [0.62, 0.44, [0, 0.6, 0.66]], [0.46, 0.36, [-0.05, 0.42, 0.46]], [0.37, 0.4]], ['h', HIND, [0.72, 0.46, [0.05, 0.68, 0.85]], [0.46, 0.33, [-0.08, 0.4, 0.46]], [0.34, 0.38]]]) {
      const F = [seg(D.l[0], ...a), seg(D.l[1], ...b), seg(D.l[2], ...c)], ws = [0.05, -0.05, -0.1]; Gm.leg[k] = F.map((fn, i) => ({ skin: sculpt(fn, [-1.1, -D.l[i] - 0.65, -1.1], [1.1, 1.0, 1.1], 0.16, under(-0.1, 0.8), 1.4), fur: legFur(fn, D.l[i], [230, 190, 64][i], [0.75, 0.7, 0.38][i], 0.08, ws[i]) }));
    }
    // ice grown round the wrist: splinters pointing up and out
    { const L = []; for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + 0.2, r = 0.42; if (Math.sin(a) < -0.75) continue; L.push(crys([Math.cos(a) * r, -0.95 + 0.1 * Math.sin(i * 3), Math.sin(a) * r], [Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55], 0.55 + 0.35 * vn(i * 3, 2, 1), 0.15, { seed: i * 2 + 3, flat: 0.7, sides: 5 })); } Gm.cuff = cmerge(L); }
    // the paw: broad, four pads and a fifth, and the claws of ice (from the wrist down)
    const pawF = (x, y, z) => { let d = S.ell(x, y, z, 0, -0.1, 0.12, 0.46, 0.27, 0.5); for (let i = 0; i < 4; i++) d = S.smin(d, S.ell(x, y, z, -0.33 + i * 0.22, -0.17, 0.5 + (i === 1 || i === 2 ? 0.08 : 0), 0.14, 0.17, 0.2), 0.07); return S.smax(d, -PAW - y, 0.03); };
    Gm.paw = sculpt(pawF, [-0.7, -0.5, -0.6], [0.7, 0.35, 1.0], 0.09, under(-0.15, 0.95), 2);
    { const B = mkHair(); coat(B, pawF, { n: 70, stiff: true, a: [0, -0.05, -0.1], b: [0, -0.05, 0.5], R: 1.2, len: 0.26, w: 0.08, puff: 0.2, way: (p, n, d) => d.set(n.x * 0.3, -0.4, 0.8), w0: -0.05, keep: (p, n) => n.y > -0.2 }); Gm.furP = hairGeo(B); }
    { const L = []; for (let i = 0; i < 4; i++) { const g = crys([-0.33 + i * 0.22, -0.12, 0.62 + (i === 1 || i === 2 ? 0.08 : 0)], [(-0.33 + i * 0.22) * 0.25, -0.22, 1], 0.72, 0.085, { seed: i + 2, mid: 0.45, rime: 0.1 }); L.push(g); } Gm.claws = cmerge(L); }
    { const B = mkHair(); for (let i = 0; i < 60; i++) { const a = rnd(0, PI * 2), y = rnd(-0.35, 0.05); N0.set(Math.cos(a), 0.1, Math.sin(a)).normalize(); D0.set(Math.cos(a) * 0.3, -1, Math.sin(a) * 0.3).normalize(); const sh = rnd(0.3, 1); for (let j = 0; j < 3; j++) col[j] = lerp(SLATE[j], PALE[j], sh); lock(B, P1.set(Math.cos(a) * 0.15, y, Math.sin(a) * 0.15), N0.clone(), D0.clone(), rnd(0.35, 0.6), 0.09, col, { full: true }); } Gm.tail = hairGeo(B); }

    // ---------------------------------------------------------------- snow: the drift it lies and digs under, the bow wave it pushes on its belly
    const snowC = (sd) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 1.3 + sd, y * 1.3, z * 1.3), k = 0.8 + 0.22 * n + 0.1 * (vn(x * 9, y * 9, z * 9) - 0.5); o[0] = 0.84 * k; o[1] = 0.9 * k; o[2] = 0.97 * k; mixc(o, SNOW, c01(ny) * 0.6); };
    const skin3 = (nu, nv, F) => { const pos = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...F(i / nu, j / nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
    const lump = (x, y, z, r, sd) => { const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 0.72 + 0.55 * vn(a / r * 1.3 + sd, b / r * 1.3, c / r * 1.3); p.setXYZ(i, a * k, b * k * 0.8, c * k); } g.computeVertexNormals(); g.translate(x, y, z); return g; };
    { const L = [skin3(30, 9, (u, v) => { const a = u * PI * 2, R = 1 - v, rr = 3.7 * R * (1 + 0.12 * Math.sin(a * 3 + 1) * R), x = Math.cos(a) * rr * 0.82, z = Math.sin(a) * rr * 1.2; return [x, 2.75 * Math.pow(Math.cos(R * PI / 2), 0.9) * (0.9 + 0.35 * fbm(x * 0.8 + 2, 0, z * 0.8)) - 0.12 + 0.1 * vn(x * 2.5, 1, z * 2.5) * (1 - R), z]; })]; for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; L.push(lump(Math.cos(a) * 3.0 * rnd(0.85, 1.05), 0.1, Math.sin(a) * 4.3 * rnd(0.85, 1.05), rnd(0.3, 0.7), i)); } Gm.mound = paint(cmerge(L), snowC(2), 0.8); }
    { const PR = [[-1.5, -0.1], [-1.0, 0.7], [-0.45, 1.45], [0.1, 1.85], [0.6, 1.75], [0.85, 1.35], [0.72, 0.9], [0.95, 0.45], [1.5, -0.1]], L = [skin3(26, 8, (u, v) => { const s = u * 2 - 1, q = PR[Math.round(v * 8)], h = (1 - 0.5 * s * s) * (0.85 + 0.3 * vn(s * 4, v * 3, 5)); return [s * 2.75, q[1] * h, q[0] * (0.8 + 0.2 * h) - 1.5 * s * s + 0.25 * (vn(s * 5, v * 4, 9) - 0.5)]; })]; for (let i = 0; i < 22; i++) { const s = rnd(-1, 1); L.push(lump(s * 2.7, rnd(0, 0.5) * (1 - 0.5 * s * s), rnd(0.9, 1.7) - 1.5 * s * s, rnd(0.1, 0.28), i + 30)); } Gm.bow = paint(cmerge(L), snowC(4), 0.8); }
    // ---- a block of the ice under the snow, its faces flat, the snow still lying on it: dug out and thrown at one up in the air (fboss_air.js)
    { let g = sculpt((x, y, z) => { const n = 0.3 * (vn(x * 1.5 + 4, y * 1.5, z * 1.5) - 0.5); let d = S.box(x, y, z, 0, 0, 0, 0.98, 0.7, 0.78, 0.05) + n; d = S.smax(d, (x * 0.8 + y * 0.75 - z * 0.2) - 0.86 + n * 0.4, 0.02); d = S.smax(d, (-x * 0.7 + y * 0.35 + z * 0.75) - 0.84, 0.02); return S.smax(d, (x * 0.35 - y * 0.85 + z * 0.5) - 0.78 + n * 0.3, 0.02); }, [-1.3, -1.05, -1.15], [1.3, 1.05, 1.15], 0.17, iceC(31, 0.5), 1); g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('normal'); g.computeVertexNormals(); g = paint(g, iceC(31, 0.5), 0.9); Gm.slab = cmerge([g, crys([0.5, -0.45, 0.2], [0.5, -1, 0.3], 0.8, 0.26, { seed: 12 }), crys([-0.45, -0.4, -0.15], [-0.5, -1, -0.1], 0.65, 0.22, { seed: 15 }), crys([0.1, -0.45, -0.45], [0.1, -1, -0.6], 0.55, 0.2, { seed: 18 })]);
      const L = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.75 * Math.sqrt((i + 0.5) / 9); L.push(lump(Math.cos(a) * r * 0.95, 0.6 - 0.1 * r, Math.sin(a) * r * 0.75, rnd(0.2, 0.34), i + 90)); } Gm.slabS = cmerge(L); }
    // ---- what comes out of the floor, down from above and rolling over it: one size, drawn as many at once
    Gm.spike = [0, 1, 2].map((i) => cmerge([crys([0, 0, 0], [0.12 * (i - 1), 1, 0.1], 1, 0.16, { seed: i * 5 + 2, flat: 0.8 }), crys([0.14, 0, 0.05], [0.5, 1, 0.2], 0.62, 0.11, { seed: i + 3 }), crys([-0.12, 0, -0.05], [-0.45, 1, 0.25 * (i - 1)], 0.55, 0.1, { seed: i + 8 }), crys([0, 0, -0.13], [0.1, 1, -0.6], 0.42, 0.09, { seed: i + 13 })]));
    Gm.icicle = cmerge([crys([0, 3.3, 0], [0.02, -1, 0.01], 3.3, 0.42, { seed: 3, sides: 7, mid: 0.4, rime: 0.3 }), crys([0.26, 3.2, 0.1], [0.05, -1, 0], 2.0, 0.24, { seed: 5, sides: 6, mid: 0.4 }), crys([-0.24, 3.2, -0.12], [-0.04, -1, 0.02], 1.55, 0.22, { seed: 7, sides: 6, mid: 0.4 }), crys([0.02, 3.2, -0.3], [0, -1, -0.05], 1.1, 0.18, { seed: 9 })]);
    // (a length of the bank, 1 wide and 1 high, rolling along +z; its foot is on the floor)
    { const PR = [[-0.9, 0], [-0.55, 0.5], [-0.15, 0.9], [0.2, 1.0], [0.48, 0.82], [0.42, 0.5], [0.62, 0]], L = [skin3(5, 6, (u, v) => { const q = PR[Math.round(v * 6)]; return [(u - 0.5) * 1.08, q[1] * (0.9 + 0.16 * Math.sin(u * PI * 2)), q[0]]; })]; for (let i = 0; i < 4; i++) L.push(lump(rnd(-0.45, 0.45), rnd(0.15, 0.9), rnd(0.2, 0.5), rnd(0.1, 0.2), i + 60)); Gm.bank = paint(cmerge(L), snowC(6), 0.8); }
    return (GEO = Gm);
  }
  // ================================================================ the body
  // the coat: its outline takes a little of the light of the place, so that it is not lost in the snow in the air. The ice: light runs through it
  // along its edges, and veins of it glow (uBurn) in the colour of the crack
  function furOf(m, uni) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uRim = uni; sh.fragmentShader = 'uniform vec3 uRim;\n' + sh.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  totalEmissiveRadiance += uRim * 0.4 * pow(1.0 - abs(dot(geometryNormal, geometryViewDir)), 3.0);');
    };
    m.customProgramCacheKey = () => 'fbSnowpeakFur'; return m;
  }
  function iceOf(m, rim, glow, burn) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uRim = rim; sh.uniforms.uGlow = glow; sh.uniforms.uBurn = burn; sh.vertexShader = 'varying vec3 vSp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSp = position;');
      sh.fragmentShader = 'uniform vec3 uRim;\nuniform vec3 uGlow;\nuniform float uBurn;\nvarying vec3 vSp;\n' + sh.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  { float fr = pow(1.0 - abs(dot(geometryNormal, geometryViewDir)), 2.2); totalEmissiveRadiance += diffuseColor.rgb * (0.05 + 0.3 * fr) + uRim * 0.25 * fr; vec3 q = vSp * 2.3; q += 0.8 * sin(q.yzx * 1.9 + 1.3) + 0.4 * sin(q.zxy * 4.3); float c = min(abs(sin(q.x) + 0.6 * sin(q.y * 1.3)), abs(sin(q.z) + 0.6 * cos(q.y * 1.1))); totalEmissiveRadiance += uGlow * uBurn * (1.1 * smoothstep(0.06, 0.0, c) + 0.14 * smoothstep(0.6, 0.0, c)); }');
    };
    m.customProgramCacheKey = () => 'fbSnowpeakIce'; return m;
  }
  const glowMat = (hex, o) => new THREE.MeshBasicMaterial(Object.assign({ color: hex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }, o || {}));
  const coated = (tex, o, k) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.94 }); HB().coat(m, tex, o); m.userData.uvk = 1; m.userData.regrained = true; m.envMapIntensity = k ?? 0.5; return m; };
  const snowy = (o) => { const m = coated('wool', o, 0.9); m.color.setRGB(1.9, 1.95, 2.0); if (m.normalScale) m.normalScale.multiplyScalar(0.4); return m; };
  function makeMats() {
    const rim = { value: new THREE.Color(0x7f98ac) }, glow = { value: new THREE.Color(0x5cc8ff) }, burn = { value: 0 };
    const lit = (hex) => new THREE.MeshStandardMaterial({ color: 0x0c1218, emissive: new THREE.Color(hex), emissiveIntensity: 0, roughness: 0.3, metalness: 0 }), soft = G.Tex && G.Tex.spr ? G.Tex.spr.soft : null;
    const core = lit(0x5cc8ff); core.vertexColors = true; core.color.set(0x24506a);
    return { rim, glow, burn, fur: furOf(coated('fur'), rim), skin: furOf(coated('fur', { roughness: 0.85 }), rim), ice: iceOf(coated('ice', { roughness: 0.5 }, 1.0), rim, glow, burn), snow: snowy({ side: THREE.DoubleSide }), bone: coated('rock', { roughness: 0.55 }), core, eye: lit(0x62c4ff), halo: glowMat(0x5cc8ff, { map: soft }), eyeG: glowMat(0xbfeaff, { map: soft }) };
  }
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
  const one = (parent, geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); m.castShadow = !mat.isMeshBasicMaterial; m.receiveShadow = true; parent.add(m); return m; };
  const UNDER = -6; // (where the drift and the bow wave wait, under the floor)
  function buildBody(root) {
    const Gm = geo(), M = makeMats(), J = { M, root };
    J.body = joint(root, 0, BY, 0); J.chest = joint(J.body, 0, 0, 0); J.rump = joint(J.body, 0, 0, 0);
    one(J.chest, Gm.chest, M.skin); one(J.chest, Gm.furC, M.fur); one(J.rump, Gm.rump, M.skin); one(J.rump, Gm.furR, M.fur);
    one(J.chest, Gm.ridgeA, M.ice); one(J.chest, Gm.stubs, M.ice); J.ridge = joint(J.chest, 0, 0, 0); one(J.ridge, Gm.ridgeB, M.ice); one(J.rump, Gm.ridgeR, M.ice); one(J.rump, Gm.haunch, M.ice);
    J.plates = [1, -1].map((s) => { const j = joint(J.chest, 0, 0, 0); one(j, Gm['plate' + s], M.ice); return j; });
    J.tail = joint(J.rump, 0, 0.45, -3.0); one(J.tail, Gm.tail, M.fur);
    // ---- the neck and the head
    J.n1 = joint(J.chest, ...NK[0]); one(J.n1, Gm.n1, M.skin); one(J.n1, Gm.furN1, M.fur); J.n2 = joint(J.n1, ...NK[1]); one(J.n2, Gm.n2, M.skin); one(J.n2, Gm.furN2, M.fur);
    J.head = joint(J.n2, ...NK[2]); one(J.head, Gm.head, M.skin); one(J.head, Gm.furH, M.fur); one(J.head, Gm.teeth, M.bone);
    J.jaw = joint(J.head, 0, -0.3, 0.3); one(J.jaw, Gm.jaw, M.skin); one(J.jaw, Gm.jteeth, M.bone); one(J.jaw, Gm.tongue, M.skin); one(J.jaw, Gm.beard, M.fur);
    J.ears = [1, -1].map((s) => { const e = joint(J.head, s * 0.6, 0.48, -0.1); one(e, Gm.ear, M.fur); return e; });
    J.eyes = [1, -1].map((s) => one(J.head, Gm.eye, M.eye, s * Gm.EYE[0], Gm.EYE[1], Gm.EYE[2])); J.eyeG = [1, -1].map((s) => one(J.head, new THREE.PlaneGeometry(0.5, 0.5), M.eyeG, s * 0.42, 0.2, 1.08, 0, s * 0.5, 0));
    J.mask = [1, -1].map((s) => { const j = joint(J.head, 0, 0, 0); one(j, Gm['mask' + s], M.ice); return j; });
    J.core = joint(J.head, 0, 0, 0); one(J.core, Gm.core, M.core); J.halo = [one(J.core, new THREE.PlaneGeometry(2.1, 2.1), M.halo, 0, 0.75, 0.95, -0.5, 0, 0)]; J.coreAt = joint(J.core, 0, 0.68, 0.75);
    // ---- the curtains of hair: throat, flanks, belly
    J.hang = [[J.n1, 0, -0.95, 0.35, 0, 1], [J.chest, 0, -0.75, 2.15, 0, 0], ...[1, -1].flatMap((s) => [[J.chest, s * 1.22, -0.6, 0.45, PI / 2, 1], [J.chest, s * 1.08, -0.8, -0.35, PI / 2, 0], [J.rump, s * 1.05, -0.75, -0.95, PI / 2, 2]])].map(([p, x, y, z, ry, i]) => { const j = joint(p, x, y, z); j.userData.ry = ry; one(j, Gm.hang[i], M.fur, 0, 0, 0, 0, ry, 0); return j; });
    // ---- the legs: left fore, right fore, left hind, right hind
    J.legs = [[1, 'f'], [-1, 'f'], [1, 'h'], [-1, 'h']].map(([s, k]) => {
      const D = k === 'f' ? FORE : HIND, par = k === 'f' ? J.chest : J.rump, L = { s, k, D, par, a: joint(par, s * D.at[0], D.at[1], D.at[2]) }; L.b = joint(L.a, 0, -D.l[0], 0); L.c = joint(L.b, 0, -D.l[1], 0); L.f = joint(L.c, 0, -D.l[2], 0);
      [L.a, L.b, L.c].forEach((j, i) => { one(j, Gm.leg[k][i].skin, M.skin); one(j, Gm.leg[k][i].fur, M.fur); }); if (k === 'f') one(L.b, Gm.cuff, M.ice); one(L.f, Gm.paw, M.skin); one(L.f, Gm.furP, M.fur); one(L.f, Gm.claws, M.ice); return L;
    });
    // ---- snow: the drift over it and the wave before it
    J.mound = joint(root, 0, UNDER, 0); one(J.mound, Gm.mound, M.snow); J.bow = joint(root, 0, UNDER, 3.6); one(J.bow, Gm.bow, M.snow);
    J.slab = [0, 1, 2].map(() => { const j = joint(root, 0, UNDER, 3.6); one(j, Gm.slab, M.ice); one(j, Gm.slabS, M.snow); j.visible = false; return j; }); // (the blocks it throws: set in animate)
    // ---- what it tells the guests' pages by where these stand: eye, crack, the veins of its ice; snow about it
    J.sig = joint(root, 0, 0, 0); J.sig2 = joint(root, 0, 0, 0);
    return J;
  }
  function applyVariant(J, k) {
    const v = VARS[k] || VARS[0], M = J.M; J.v = v;
    M.fur.color.setRGB(...v.fur); M.skin.color.setRGB(...v.skin.map((c, i) => c * lerp(1, Math.min(1.5, v.fur[i]), 0.6))); M.ice.color.setRGB(...v.ice); M.snow.color.setRGB(...v.snow); M.rim.value.setHex(v.edge); M.glow.value.setHex(v.core);
    M.core.emissive.setHex(v.core); M.halo.color.setHex(v.core); M.eye.emissive.setHex(v.eye); M.eyeG.color.setHex(v.eye);
  }

  // ---------------------------------------------------------------- the pose
  //  hy, hz: the body up / forward; pitch (+ nose down), roll, twist: the whole trunk; flex (+ the back arched); n1, n2, hp: the neck's two lengths
  //  and the head, each up or down (+ down); ny: neck and head to its left; nr: the head tilted; jaw; ear (+ laid back)
  //  fl: both fore paws carried (1) at flx, fly, flz (the chest's space, either side of the middle); flw: how wildly they paddle
  //  sw: one fore paw (b.swI) carried at swx (outward), swy, swz (the chest's space); hk: the hind paws carried, hkx: stretched out behind
  //  lie: the legs folded under it; dr: the drift over it (0..1), bw: the wave before it
  const POSE = { hy: 0, hz: 0, pitch: 0, roll: 0, twist: 0, flex: 0, n1: 0.12, n2: 0.06, hp: 0.2, ny: 0, nr: 0, jaw: 0.1, ear: 0, fl: 0, flx: 1.0, fly: -1.6, flz: 3.2, flw: 0, sw: 0, swx: 1.2, swy: -1.5, swz: 3, hk: 0, hkx: 0, lie: 0, dr: 0, bw: 0 };
  // lying: curled flat under its drift, only the ridge of ice standing out of it
  const LIE = { hy: -2.15, pitch: 0.02, n1: 0.42, n2: 0.25, hp: -0.3, ny: 0.5, lie: 1, ear: 0.6, dr: 1, jaw: 0 };
  const P1 = V(), P2 = V(), P3 = V(), P4 = V(), DX = V(), DY = V(), DZ = V(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), SIDE = V();
  // a length of a leg turned to lie from a to b (the root's space); qp: how its parent is turned, out: how it is
  function aim(j, a, b, qp, out) {
    DY.subVectors(a, b).normalize(); DX.copy(SIDE).addScaledVector(DY, -SIDE.dot(DY)).normalize(); DZ.crossVectors(DX, DY); M1.makeBasis(DX, DY, DZ); out.setFromRotationMatrix(M1); j.quaternion.copy(qp).invert().multiply(out);
  }
  const QP = new THREE.Quaternion(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), QC = new THREE.Quaternion(), QR = new THREE.Quaternion(), HIP = V(), HK = V(), KN = V(), FT = V();
  // one leg: its wrist at F (the root's space: PAW over the ground), the length over it leaning t (+ its top forward), the paw turned down by toe
  function poseLeg(L, F, t, toe) {
    const [l1, l2, l3] = L.D.l, hind = L.k === 'h'; L.par.getWorldQuaternion(QP).premultiply(QR); L.a.getWorldPosition(HIP); L.rootOf.worldToLocal(HIP);
    SIDE.set(1, 0, 0).applyQuaternion(QP); SIDE.y *= 0.5; SIDE.normalize(); FT.copy(F);
    { const c = Math.cos(t), s = Math.sin(t), ox = clamp((HIP.x - FT.x) * 0.3, -0.4, 0.4); HK.set(ox, c * l3, s * l3).setLength(l3).add(FT); }
    let d = HK.distanceTo(HIP); const mx = l1 + l2 - 0.02, mn = Math.abs(l1 - l2) + 0.5; L.over = Math.max(0, d - mx);
    if (d > mx) { P1.subVectors(HK, HIP).setLength(mx).add(HIP); HK.copy(P1); P2.subVectors(FT, HK); const e = P2.length(); if (e > l3) { FT.copy(HK).addScaledVector(P2, l3 / e); L.off = e - l3; } else { FT.copy(HK).addScaledVector(P2, l3 / (e || 1)); L.off = 0; } } else L.off = 0;
    if (d < mn) { P1.subVectors(HK, HIP); if (P1.lengthSq() < 1e-4) P1.set(0, -1, 0); P1.setLength(mn).add(HIP); P2.subVectors(FT, HK).setLength(l3); HK.copy(P1); FT.copy(HK).add(P2); }
    d = clamp(HK.distanceTo(HIP), mn, mx); const a = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); P1.subVectors(HK, HIP).normalize();
    // (the elbow back and a little out, the knee forward)
    P2.set(L.s * (hind ? 0.25 : 0.35), 0, hind ? 1 : -1).applyQuaternion(QP); P2.addScaledVector(P1, -P2.dot(P1)); if (P2.lengthSq() < 1e-3) P2.set(0, hind ? -1 : 1, 0).addScaledVector(P1, -P1.y * (hind ? -1 : 1)); P2.normalize(); KN.copy(HIP).addScaledVector(P1, a).addScaledVector(P2, h);
    aim(L.a, HIP, KN, QP, QA); aim(L.b, KN, HK, QA, QB); aim(L.c, HK, FT, QB, QC);
    Q1.setFromAxisAngle(DX.set(1, 0, 0), toe); L.yaw !== undefined && Q1.premultiply(Q2.setFromAxisAngle(DY.set(0, 1, 0), L.yaw)); L.f.quaternion.copy(QC).invert().multiply(Q1);
  }
  const homeOf = (out, i, pos, yaw, sp) => { const s = i % 2 ? -1 : 1, x = s * (i < 2 ? 1.05 : 0.95) * (sp || 1), z = i < 2 ? 1.8 : -1.75, c = Math.cos(yaw), n = Math.sin(yaw); return out.set(pos.x + x * c + z * n, 0, pos.z - x * n + z * c); };
  // everything set from the pose A, the four paws F (the world: p, up: how far into its step), alt: how high the whole is off the floor (below 0: sunk in it)
  function poseBody(J, A, F, alt, t, still, swI) {
    const R = J.root, br = Math.sin(t * 1.35), b = still ? 0 : 1; R.updateWorldMatrix(true, false); R.getWorldQuaternion(QR).invert(); const sunk = Math.min(0, alt);
    J.body.position.set(0, BY + A.hy + alt + br * 0.05 * b, A.hz); J.body.rotation.set(A.pitch, 0, A.roll);
    J.chest.rotation.set(A.flex * 0.5 - br * 0.012, A.twist, 0); J.rump.rotation.set(-A.flex * 0.6, -A.twist * 0.3, 0);
    J.n1.rotation.set(A.n1 + br * 0.025 * b, A.ny * 0.45, 0); J.n2.rotation.set(A.n2 + br * 0.015 * b, A.ny * 0.35, A.nr * 0.3); J.head.rotation.set(A.hp + Math.sin(t * 0.8) * 0.02 * b, A.ny * 0.3, A.nr * 0.7); J.jaw.rotation.x = A.jaw * 0.75 + 0.03 * (1 + br) * b;
    J.ears.forEach((e, i) => { const s = i ? -1 : 1, tw = b * Math.max(0, Math.sin(t * 0.9 + i * 2.2) - 0.86) * 3; e.rotation.set(-0.15 - A.ear * 0.9, s * (0.35 + tw), s * -(0.35 + A.ear * 0.3)); }); J.tail.rotation.set(0.25 + 0.06 * Math.sin(t * 1.9) * b, 0, 0.12 * Math.sin(t * 2.6) * b);
    J.mound.position.y = A.dr > 0.01 ? lerp(-2.6, 0, A.dr) : UNDER; J.bow.position.y = A.bw > 0.02 ? lerp(-1.9, 0, A.bw) : UNDER;
    R.updateMatrixWorld(true);
    for (let i = 0; i < 4; i++) {
      const L = J.legs[i], f = F[i], fore = i < 2; L.rootOf = R; P3.copy(f.p); R.worldToLocal(P3); P3.y += PAW + sunk; L.a.getWorldPosition(P4); R.worldToLocal(P4);
      const up = f.up || 0, dz = P4.z - P3.z; let t0 = fore ? clamp(dz * 0.3, -0.35, 0.5) + 0.9 * up : clamp(-0.5 + dz * 0.3, -0.8, 0.4) + 0.5 * up, toe = up * 0.8; L.yaw = f.yaw || 0;
      const cw = fore ? A.fl : A.hk;
      if (cw > 0.01) {
        if (fore) { const w = Math.sin(t * 9 + i * PI) * 0.45 * A.flw; P1.set(L.s * A.flx, A.fly + w, A.flz - w * 0.7); J.chest.localToWorld(P1); R.worldToLocal(P1); P3.lerp(P1, cw); t0 = lerp(t0, 0.2 - A.pitch * 0.7, cw); toe = lerp(toe, 0.25 + A.pitch * 0.5, cw); }
        else { const k = A.hkx; P1.set(L.s * (1.05 + 0.25 * k), lerp(-1.9, -0.95, k), lerp(-1.2, -4.2, k)); J.rump.localToWorld(P1); R.worldToLocal(P1); P3.lerp(P1, cw); t0 = lerp(t0, lerp(0.2, 1.3, k), cw); toe = lerp(toe, lerp(0.6, 1.9, k), cw); }
      }
      if (fore && i === (swI | 0) && A.sw > 0.01) { P1.set(L.s * A.swx, A.swy, A.swz); J.chest.localToWorld(P1); R.worldToLocal(P1); P3.lerp(P1, A.sw); t0 = lerp(t0, 0.15, A.sw); toe = lerp(toe, 0.3, A.sw); }
      if (A.lie > 0.01) { P1.set(L.s * (fore ? 1.25 : 1.45), PAW * 0.9 + sunk, fore ? 2.5 : -0.9); P3.lerp(P1, A.lie); t0 = lerp(t0, fore ? -1.1 : -1.3, A.lie); toe = lerp(toe, 0, A.lie); }
      if (P3.y < PAW + sunk) P3.y = PAW + sunk;
      poseLeg(L, P3, t0, toe);
    }
  }
  const stands = (pos, yaw) => [0, 1, 2, 3].map((i) => ({ p: homeOf(V(), i, pos, yaw), up: 0 }));
  // one lying under its drift, asleep
  function poseLying(J, x, z, yaw) { const pos = V(x, 0, z); J.root.position.copy(pos); J.root.rotation.y = yaw; J.root.updateMatrixWorld(true); poseBody(J, Object.assign({}, POSE, LIE), stands(pos, yaw), 0, 0, true); }

  // ================================================================ ice out of the floor, icicles, the bank of snow (drawn on every screen: VX.spikes
  // is sent on). points: where they come up. o: { kind: 'pice', h, r, n, dur, delay, step, foe, tint }, { kind: 'picicle', delay: until it lands, dur },
  // { kind: 'pbank', dx, dz: the way it rolls, w, h, v: how fast, len, delay } - a bank's points: its middle where it starts
  const SPK = { ice: null, icicle: null, bank: null }, SMAX = 260, IMAX = 40, BMAX = 72, GONE = 0.35, FALL = 0.45, FROM = 18; let spkMat = null, snowMat = null;
  const hash = (x, z, i) => { const q = Math.sin(Math.round(x * 10) * 12.9898 + Math.round(z * 10) * 78.233 + i * 37.719) * 43758.5453; return q - Math.floor(q); };
  function spikeSet() {
    if (SPK.ice) return SPK; const g = geo(); spkMat = iceOf(coated('ice', { roughness: 0.5 }, 1.0), { value: new THREE.Color(0x8fb4cc) }, { value: new THREE.Color(0) }, { value: 0 }); snowMat = snowy(); snowMat.side = THREE.DoubleSide;
    const mk = (ge, n, mat) => { const m = new THREE.InstancedMesh(ge, mat, n); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); G.scene.add(m); return { m, list: [] }; };
    SPK.ice = g.spike.map((s) => mk(s, SMAX, spkMat)); SPK.icicle = [mk(g.icicle, IMAX, spkMat)]; SPK.bank = [mk(g.bank, BMAX, snowMat)]; return SPK;
  }
  const SEGW = 1.0, _o = V(), _f = V();
  // how far each length of a bank rolls: to the first wall before it, or to the edge of the floor (worked out alike on every screen)
  function bankSegs(x, y, z, dx, dz, w, len) {
    const W = G.world, n = Math.round(w / SEGW), out = []; _f.set(dx, 0, dz);
    for (let i = 0; i < n; i++) {
      const s = (i - (n - 1) / 2) * SEGW, px = x + dz * s, pz = z - dx * s; let l = len;
      if (W && W.raycast) { _o.set(x, y + 0.45, z); const side = Math.abs(s) > 0.1 ? W.raycast(_o, _f.clone().set(dz * Math.sign(s), 0, -dx * Math.sign(s)), Math.abs(s)) : null; if (side) l = 0; else { const h = W.raycast(_o.set(px, y + 0.45, pz), _f, len); if (h) l = Math.min(l, h.t); } }
      if (W && W.tiles && W.floorBelow) { let k = 0; while (k < l && W.floorBelow(px + dx * k, 3, pz + dz * k) > -1) k += 0.7; l = Math.min(l, k); }
      out.push({ s, x: px, z: pz, l });
    }
    return out;
  }
  const _c = new THREE.Color(), _e = new THREE.Euler();
  function addIce(points, o) {
    const S = spikeSet(), v = VARS[o.tint | 0] || VARS[0];
    points.forEach((p, i) => {
      if (o.kind === 'picicle') { const L = S.icicle[0].list; if (L.length >= IMAX) return; L.push({ x: p.x, y: p.y || 0, z: p.z, ry: hash(p.x, p.z, 1) * 6.28, tx: hash(p.x, p.z, 2) * 0.16 - 0.08, tz: hash(p.x, p.z, 3) * 0.16 - 0.08, s: (o.h || 1) * (0.9 + hash(p.x, p.z, 4) * 0.2), t: -((o.delay || 0) + (o.step || 0) * i), dur: o.dur ?? 1.4, c: v.ice, foe: !!o.foe }); return; }
      if (o.kind === 'pbank') { const L = S.bank[0].list; for (const g of bankSegs(p.x, p.y || 0, p.z, o.dx, o.dz, o.w, o.len)) { if (L.length >= BMAX) break; if (g.l < 0.5) continue; const e = Math.abs(g.s) / (o.w / 2); L.push({ x: g.x, y: p.y || 0, z: g.z, dx: o.dx, dz: o.dz, l: g.l, v: o.v, h: o.h * (1 - 0.3 * e * e * e), ry: Math.atan2(o.dx, o.dz), k: hash(g.s, o.len, 2), t: -(o.delay || 0), dur: g.l / o.v, c: v.snow, foe: !!o.foe }); } return; }
      const R = o.r ?? 1, h = o.h ?? 2, n = o.n ?? 5;
      for (let k = 0; k < n; k++) {
        const w = Math.floor(hash(p.x, p.z, k + 9) * 3) % 3, L = S.ice[w].list; if (L.length >= SMAX) continue; const mid = k === 0, a = (k + hash(p.x, p.z, k) * 0.7) / Math.max(1, n - 1) * 6.283, d = mid ? 0 : R * 0.6, hh = h * (mid ? 1 : 0.45 + 0.4 * hash(p.x, p.z, k + 20));
        L.push({ x: p.x + Math.cos(a) * d, y: p.y || 0, z: p.z + Math.sin(a) * d, h: hh, w: mid ? Math.min(hh, R * 1.3) : Math.min(hh, R * 1.1), ry: -a + (mid ? hash(p.x, p.z, 5) * 6 : 0), tx: 0, tz: mid ? 0 : -0.35 - 0.3 * hash(p.x, p.z, k + 30), t: -((o.delay || 0) + (o.step || 0) * i + (mid ? 0 : 0.02 * k)), dur: o.dur ?? 1.1, rise: o.rise ?? 0.1, c: v.ice, dust: mid && !o.quiet, foe: !!o.foe });
      }
    });
  }
  const _sm = new THREE.Matrix4(), _sq = new THREE.Quaternion(), _sp = V(), _ss = V();
  function tickIce(dt) {
    if (!SPK.ice) return; const ts = G.game && G.game.enemyTimeScale !== undefined ? G.game.enemyTimeScale : 1;
    const run = (S, f, gone) => { let n = 0; for (let i = S.list.length - 1; i >= 0; i--) { const s = S.list[i], was = s.t; s.t += s.foe && (was < 0 || s.v) ? dt * ts : dt; if (s.t > s.dur + gone) { S.list.splice(i, 1); continue; } if (f(s, was)) { S.m.setMatrixAt(n, _sm.compose(_sp, _sq, _ss)); S.m.setColorAt(n++, _c.setRGB(...s.c)); } } if (S.m.count || n) { S.m.count = n; S.m.instanceMatrix.needsUpdate = true; if (S.m.instanceColor) S.m.instanceColor.needsUpdate = true; } };
    for (const S of SPK.ice) run(S, (s, was) => {
      if (s.t < 0) return false; if (was < 0 && s.dust) { _sp.set(s.x, s.y + 0.15, s.z); G.fx.dust(_sp.clone(), _ss.set(0, 1, 0).clone(), 0xdfeaf2, 5); }
      const u = Math.min(1, s.t / s.rise), k = (1 - Math.pow(1 - u, 3)) * (1 + 0.1 * Math.sin(Math.min(1, s.t / 0.35) * PI)) * (s.t > s.dur ? Math.max(0.01, 1 - (s.t - s.dur) / GONE) : 1);
      _e.set(s.tx, s.ry, s.tz, 'YXZ'); _sq.setFromEuler(_e); _sp.set(s.x, s.y - (1 - k) * 0.25, s.z); _ss.set(s.w * (0.6 + 0.4 * k), s.h * Math.max(0.02, k), s.w * (0.6 + 0.4 * k)); return true;
    }, GONE);
    for (const S of SPK.icicle) run(S, (s, was) => {
      if (s.t < -FALL) return false; const f = clamp((s.t + FALL) / FALL, 0, 1); _e.set(s.tx, s.ry, s.tz, 'YXZ'); _sq.setFromEuler(_e);
      // (it stands stuck in the floor, and is gone in a burst of splinters)
      if (was < s.dur && s.t >= s.dur) { _sp.set(s.x, s.y + 1.2, s.z); G.fx.iceBurst && G.fx.iceBurst(_sp.clone(), 22, 7, 2.2); } if (s.t > s.dur) return false;
      const late = clamp((s.t - s.dur + 0.5) / 0.5, 0, 1); _sp.set(s.x + late * 0.03 * Math.sin(s.t * 90), s.y - 0.35 + FROM * (1 - f * f), s.z + late * 0.03 * Math.cos(s.t * 80)); _ss.setScalar(s.s); return true;
    }, 0.02);
    for (const S of SPK.bank) run(S, (s) => {
      if (s.t < 0) return false; const d = Math.min(s.l, s.v * s.t), up = Math.min(1, s.t / 0.2) * (s.t > s.dur ? Math.max(0.02, 1 - (s.t - s.dur) / 0.3) : 1), q = s.h * up * (0.93 + 0.1 * Math.sin(s.t * 13 + s.k * 9)); _e.set(0, s.ry, 0); _sq.setFromEuler(_e); _sp.set(s.x + s.dx * d, s.y - 0.03, s.z + s.dz * d); _ss.set(SEGW, q, s.h * 1.05);
      if (Math.random() < dt * 5) { _o.set(_sp.x + s.dx * 0.3, _sp.y + q * 0.9, _sp.z + s.dz * 0.3); G.fx.dust(_o.clone(), _f.set(s.dx, 0.8, s.dz).clone(), 0xeef4f8, 2); } return true;
    }, 0.3);
  }
  const tick = (dt) => tickIce(dt);
  const KINDS = { pice: 1, picicle: 1, pbank: 1 };
  function hookIce() {
    const VX = G.vfx; if (!VX || !VX.spikes || VX._snowpeak) return; VX._snowpeak = true; const sp = VX.spikes, up = VX.update, cl = VX.clear, ws = VX.warmShow, all = () => SPK.ice.concat(SPK.icicle, SPK.bank);
    VX.spikes = function (points, o) { if (o && KINDS[o.kind]) { try { addIce(points, o); } catch (e) { console.error(e); } return undefined; } return sp.apply(VX, arguments); };
    VX.update = function (dt) { const r = up.apply(VX, arguments); tickIce(dt); return r; };
    VX.clear = function () { const r = cl.apply(VX, arguments); if (SPK.ice) for (const S of all()) { S.list.length = 0; S.m.count = 0; } return r; };
    // (drawn once behind the loading screen where it may come: its own field, and a hall it stands in)
    VX.warmShow = function () {
      const back = ws ? ws.apply(VX, arguments) : null; const w = G.world, here = w && (w.field === FIELD || w.biome === FIELD || w.fbSnowpeak); if (!here) return back; spikeSet(); const L = all(), c0 = L.map((q) => q.m.count); _sm.makeTranslation(0, -500, 0); for (const q of L) { q.m.setMatrixAt(0, _sm); q.m.count = Math.max(1, q.m.count); q.m.instanceMatrix.needsUpdate = true; }
      return function () { L.forEach((q, i) => { q.m.count = c0[i]; }); if (typeof back === 'function') back(); };
    };
  }
  function setup() {
    const BS = G.bosses, U = G.U; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    const Pl = () => G.player, FX = () => G.fx, VX = () => G.vfx, C = () => G.combat;
    const sfx = (fn, ...a) => { try { if (G.sfx[fn]) G.sfx[fn](...a); } catch (e) { /* no sound */ } };
    const T0 = V(), T1 = V(), T2 = V(), T3 = V(), T4 = V(), UP = V(0, 1, 0);
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
    const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const DUST = 0xe4edf4, CHIP = 0xcfeaff, DEPTH = 3.3; // (DEPTH: how deep it goes when it digs: the ridge still stands out of the snow)
    const KEYS = Object.keys(POSE), FAST = { fl: 1, hk: 1, hkx: 1, sw: 1, ny: 1, dr: 1, bw: 1 };

    class Hakuma extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = [NUM.p2, NUM.p3];
        this.bloodColor = 0x5a1218;
        this.S = { radius: NUM.radius, speed: NUM.speed, stride: 3.4, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root)); J.height = 7; J.anim = (b, dt) => b.animate(dt); applyVariant(J, 0);
        this.chip = new THREE.MeshStandardMaterial({ color: 0xa8cfe4, roughness: 0.35 }); this.clod = new THREE.MeshStandardMaterial({ color: 0xe6eef4, roughness: 0.95 });
        this.variant = 0; hookIce(); world.fbSnowpeak = true;
        const w = world; this.pos.set(w.arenaCenter.x, 0, w.arenaCenter.z - 8); this.yaw = 0;
        if (w.fbSnowpeakProps) { for (const pr of w.fbSnowpeakProps) if (pr.parent) pr.parent.remove(pr); w.fbSnowpeakProps = null; }
        const H = [
          { n: J.chest, r: 1.5, part: 'body', o: V(0, 0.1, 1.0) }, { n: J.coreAt, r: 0.5, part: 'core', o: V(0, 0.05, 0.1) }, { n: J.head, r: 0.72, part: 'head', o: V(0, 0.05, 0.3) }, { n: J.head, r: 0.46, part: 'head', o: V(0, -0.1, 1.25) },
          { n: J.chest, r: 0.95, part: 'body', o: V(0, 1.2, 0.9) }, { n: J.rump, r: 1.35, part: 'body', o: V(0, 0.05, -0.6) }, { n: J.rump, r: 1.35, part: 'body', o: V(0, 0.2, -1.8) }, { n: J.n1, r: 0.95, part: 'body', o: V(0, -0.1, 0.3) }, { n: J.n2, r: 0.8, part: 'body', o: V(0, -0.05, 0.3) },
          { n: J.chest, r: 0.55, part: 'ridge', o: V(0, 2.5, 0.7) }, { n: J.chest, r: 0.4, part: 'ridge', o: V(-0.05, 3.3, 0.25) }, { n: J.rump, r: 0.5, part: 'ice', o: V(0, 1.75, -1.1) },
        ];
        for (const s of [1, -1]) H.push({ n: J.plates[s > 0 ? 0 : 1], r: 0.7, part: s > 0 ? 'plateL' : 'ice', o: V(s * 1.35, 0.75, 1.3) });
        for (const L of J.legs) H.push({ n: L.a, r: 0.62, part: 'leg', o: V(0, -0.55, 0) }, { n: L.b, r: 0.46, part: 'leg', o: V(0, -0.45, 0) }, { n: L.c, r: 0.42, part: 'leg', o: V(0, -0.1, 0) }, { n: L.f, r: 0.42, part: 'leg', o: V(0, -0.05, 0.2) });
        this.main = this.part({ name: def.name, hitW: H, blood: this.bloodColor, radius: NUM.radius, height: 6 });
        this.main.dmgMul = (info) => this.dmgMulOf(info);
        // state
        this.state = 'intro'; this.introT = 0; this.cd = 2.0; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1;
        this.lastK = null; this.lastAt = {}; this.alt = 0; this.air = false; this.swI = 0;
        this.T = Object.assign({}, POSE, LIE); this.A = Object.assign({}, this.T); this.W = {}; this.kP = 6;
        this.look = { eye: 0, core: 0.1, burn: 0, mist: 0 };
        this.F = [0, 1, 2, 3].map(() => ({ p: V(), from: V(), up: 0, u: 0, u0: 0, sw: false, free: false, yaw: 0 })); this.ph = 0; this.gv = V(); this.gw = 0; this.gal = 0; this.swayA = J.hang.map(() => ({ x: 0, z: 0, vx: 0, vz: 0 }));
        this.slab = [0, 1, 2].map(() => ({ m: '', p: V(), rx: 0, ry: 0, rz: 0, u: 0, ahead: 0, over: 0 })); // (the blocks of ice: m '' none, 'up' out of the snow into its paws (u 0-1; ahead, over: how they have hold of it), 'fly' thrown; p: where, in the world)
        this.claw = [0, 1, 2].map(() => ({ wa: V(), wb: V(), pa: V(), pb: V() }));
        // (the crack lights the snow before its face: one of the pool of lights, bosses.js)
        this.light = { pos: V(), color: new THREE.Color(0x5cc8ff), intensity: 0, range: 10, flame: 0, emit: false, ph: 0, prio: 5, steady: true };
        if (world.lightSources) world.lightSources.push(this.light);
        this.setFeet(); this._gx = this.pos.x; this._gz = this.pos.z; this._gy = this.yaw;
        if (typeof world.query !== 'function') this.showPose(); // (a model only - the codex, an echo)
        this.animate(0); this.updateHits();
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant % VARS.length); }
      showPose() { this.state = 'fight'; Object.assign(this.look, { eye: 1, core: 1 }); Object.assign(this.T, POSE); Object.assign(this.A, POSE); this.setFeet(); }
      phaseText() {
        if (this.state === 'down') return '💫 仮面を打って動けない — 割れ目を撃て';
        const HINT = { rake: '⚠ 爪の薙ぎ払い — 跳べ', slam: '⚠ 叩きつけ — 円から出て衝撃は跳べ', shake: '⚠ 身震い — 離れろ', slide: '⚠ 雪崩滑り — 線から横へ', icicle: '⚠ 氷柱落とし — 印から出ろ、後で砕ける', spines: '⚠ 氷の棘 — 横へ動いて隙間へ', wave: '⚠ 雪の壁 — 跳べ', burrow: '⚠ 雪潜り — 足元の印から出ろ' };
        const k = this.act && this.act.k; if (HINT[k]) return HINT[k];
        return this.phase >= 2 ? '仮面が割れた顔が弱点' : '仮面の割れ目が弱点';
      }
      dmgMulOf(info) {
        const p = info && info.part, N = NUM.mul, dn = this.state === 'down', core = p === 'core' || (p === 'head' && !this.J.mask[1].visible), ice = p === 'ice' || (p === 'ridge' && this.J.ridge.visible) || (p === 'plateL' && this.J.plates[0].visible);
        return core ? (dn ? N.coreDown : N.core) : (ice ? N.ice : p === 'leg' ? N.leg : 1) * (dn ? N.down : 1);
      }
      dispose() { super.dispose(); this.chip.dispose(); this.clod.dispose(); for (const k in this.J.M) { const m = this.J.M[k]; if (m && m.dispose) m.dispose(); } } // (the shapes are kept: geo)

      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt; this._dt = dt;
        if (!this._placed) { this._placed = 1; this.setFeet(); this._gx = this.pos.x; this._gz = this.pos.z; } // (a group's guardian is moved aside after it is made: multiboss.js)
        const P = Pl(), frac = this.hp / this.maxHp;
        if (this.state !== 'intro' && this.state !== 'shift') { if (this.phase === 1 && frac <= NUM.p2) this.beginShift(2); else if (this.phase === 2 && frac <= NUM.p3) this.beginShift(3); }
        if (this.graceT > 0) this.graceT -= dt;
        this.kP = 6; Object.assign(this.T, POSE); const lk = this.look; lk.eye = 1; lk.core = damp(lk.core, this.phase >= 3 ? 1.35 : 1, 3, dt); lk.burn = damp(lk.burn, this.phase >= 3 ? 1 : this.phase >= 2 ? 0.55 : 0.3, 2, dt); lk.mist = 0;
        // (an attack set from outside - tests/bosstest.js - is run at once, whatever it was doing)
        if (this.act && this.state !== 'fight') this.state = 'fight';
        if (!this.act && this.alt > 0) this.drop(dt); else if (!(this.act && this.act.k === 'burrow') && this.alt < 0) { this.alt = Math.min(0, this.alt + 14 * dt); if (this.alt >= 0) this.setFeet(); }
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'down') this.updDown(dt);
        else if (this.act) this.runAct(dt);
        else {
          const dh = this.playerDistH(), far = dh > NUM.range; this.face(P.pos, dt, NUM.turn * this.speedK * (this.toward(P.pos) < 0.2 ? 0.75 : 1));
          if (far) { const f = this.fwd(T1), k = clamp(this.toward(P.pos), 0, 1); this.stepMove(f.x, f.z, NUM.speed * this.speedK * k, dt); }
          else if (dh < 4.6) { const f = this.fwd(T1); this.stepMove(-f.x, -f.z, NUM.speed * 0.45 * clamp(this.toward(P.pos), 0, 1), dt); }
          this.gazeAt(P.pos);
          this.cd -= dt * this.speedK * this.tempo;
          if (this.cd <= 0 && !(this.graceT > 0) && this.alt === 0) this.choose(dh);
        }
        if (!this.air && this.state !== 'intro') this.fit(dt);
        if (G.Air && G.Air.lobs) G.Air.lobs(this, dt); this.jolt(dt); this.animate(dt); this.updateHits(); this.bar();
      }
      // a burst of damage over a short time jolts its frame
      jolt(dt) { const lost = (this._hp0 ?? this.hp) - this.hp; this._hp0 = this.hp; this._jolt = Math.max(0, (this._jolt || 0) - dt * 3) + Math.max(0, lost / this.maxHp - 0.002) * 12; if (this._jolt > 0.02 && !this._jk) { this._jk = 1; this.A.n1 -= Math.min(0.14, this._jolt); this.A.twist += (Math.random() - 0.5) * Math.min(0.12, this._jolt); } if (this._jolt <= 0.01) this._jk = 0; }
      toward(p) { const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z) || 1; return ((p.x - this.pos.x) * Math.sin(this.yaw) + (p.z - this.pos.z) * Math.cos(this.yaw)) / d; }
      stepMove(dx, dz, sp, dt) {
        const ox = this.pos.x, oz = this.pos.z, hit = this.groundMove(dx, dz, sp, dt, NUM.radius);
        // (extra's last hall: it does not walk out over a hole)
        if (this.world.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.2)) { this.pos.x = ox; this.pos.z = oz; return true; }
        return hit;
      }
      // its length kept out of walls: a circle under the chest, one under the rump and one under the head
      fit(dt) {
        const w = this.world; if (typeof w.query !== 'function') return; const ox = this.pos.x, oz = this.pos.z, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
        for (const [z, r, y0, y1, k] of [[1.6, 1.75, 0.8, 4.6, 1], [-1.9, 1.6, 0.8, 4.4, 1], [4.4, 0.8, 1.4, 3.6, Math.min(1, dt * 5)]]) {
          const x = this.pos.x + s * z, q = this.pos.z + c * z;
          for (const b of w.query(x - r, y0, q - r, x + r, y1, q + r)) { const cx = clamp(x, b.x0, b.x1), cz = clamp(q, b.z0, b.z1), dx = x - cx, dz = q - cz, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { this.pos.x += dx / d * (r - d) * k; this.pos.z += dz / d * (r - d) * k; } }
        }
        if (BS.list && BS.list.length > 1) for (const o of BS.list) if (o && o !== this && !o.dead && o.pos && !o.air) { const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d = Math.hypot(dx, dz) || 0.01, m = 3.6 + ((o.S && o.S.radius) || 2); if (d < m) { const q = Math.min(m - d, dt * 4.5); this.pos.x += dx / d * q; this.pos.z += dz / d * q; } }
        if (w.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.2)) { this.pos.x = ox; this.pos.z = oz; }
      }
      // the head turned on p
      gazeAt(p, k) { const T = this.T, y = U.wrapAngle(Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw); T.ny = clamp(y, -1.15, 1.15) * (k ?? 1); const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z), dn = Math.atan2(3.4 - p.y - 1.2, Math.max(3, d - 4.5)); T.hp = POSE.hp - 0.1 + clamp(dn, -0.5, 0.6) * 0.5; T.n1 = POSE.n1 + clamp(dn, -0.4, 0.5) * 0.2; }
      // the trunk thrown up on the hind legs, e: how far; the paws before its chest
      reared(e, o) { return Object.assign(this.T, { hy: 1.15 * e, hz: -0.95 * e, pitch: -1.02 * e, n1: lerp(POSE.n1, 0.5, e), n2: lerp(POSE.n2, 0.2, e), hp: lerp(POSE.hp, 0.5, e), fl: e, flx: 1.15, fly: lerp(-1.6, -0.5, e), flz: 3.0, ear: e, ny: this.T.ny * (1 - e) }, o || {}); }
      // ---------------------------------------------------------------- the states
      updIntro(dt) {
        const k = (this.introT += dt), T = this.T, lk = this.look, P = Pl(); Object.assign(T, LIE); this.kP = 26; const e1 = ease((k - 1.35) / 0.55), r = ease((k - 2.3) / 0.7) * (1 - ease((k - 4.15) / 0.2)), z = ease((k - 4.4) / 0.5), sh = k > 0.35 && k < 1.5 ? ease((k - 0.35) / 0.9) : 0;
        lk.eye = k < 0.6 ? 0 : Math.min(1.4, (k - 0.6) * 2.4); lk.core = 0.1 + ease((k - 0.5) / 1.5) * 0.95; lk.burn = e1 * 0.3; lk.mist = 1 - z;
        // the drift heaves, then it stands up out of it and shakes the snow off; up on its hind legs, a roar, and down on both paws
        for (const n of KEYS) T[n] = lerp(LIE[n] ?? POSE[n], POSE[n], e1); T.dr = 1 - ease((k - 1.5) / 0.35); T.hy += 0.16 * sh * Math.abs(Math.sin(k * 13)); T.roll = 0.05 * sh * Math.sin(k * 17) + 0.24 * Math.sin((k - 1.7) * 24) * ease((k - 1.65) / 0.15) * (1 - ease((k - 2.1) / 0.25)); T.twist = T.roll * 0.7;
        if (!this._s1 && k > 0.3) { this._s1 = 1; sfx('monster', this.pos.clone().setY(1.5), 'growl', 0.42, 1.2); sfx('rumble', 0.5, 1.0); }
        if (sh > 0 && Math.random() < dt * 16) FX().debris(this.pos.clone().add(V(U.rand(-2, 2), 2, U.rand(-3, 3))), this.clod, 2, 0.22, 3);
        if (!this._s2 && k > 1.45) { this._s2 = 1; const c = this.pos.clone().setY(1.2); for (let i = 0; i < 5; i++) FX().smoke(c.clone().add(V(U.rand(-2.5, 2.5), 0.5, U.rand(-3, 3))), 4, 1.8, DUST, 1.4, 1.5); FX().debris(c, this.clod, 30, 0.42, 9); sfx('explosion', c.clone(), 0.8); sfx('impact', c.clone(), 'ice'); P.addShake(0.45); }
        if (k > 1.65 && k < 2.3 && Math.random() < dt * 40) { const c = this.partW(this.J.chest, U.rand(-1.6, 1.6), U.rand(0, 1.6), U.rand(-2, 2)); FX().debris(c, this.clod, 2, 0.16, 7); FX().dust(c, UP, DUST, 3); }
        if (r > 0) { const n = T.ny; this.reared(r, { jaw: r * (0.9 + 0.1 * Math.sin(k * 42)), nr: 0.1 * Math.sin(k * 9) * r, hp: lerp(POSE.hp, 0.25, r) }); void n; } if (k > 4.15) { this.kP = 24; T.hy = -0.6 * (1 - z); T.pitch = 0.12 * (1 - z); }
        if (!this._s4 && k > 2.95) { this._s4 = 1; this.bellow(1.5); P.addShake(0.6); G.ui.banner && G.ui.banner(this.def.name, '— 山が吼える —', true); }
        if (!this._s5 && k > 4.3) { this._s5 = 1; const c = this.pos.clone().addScaledVector(this.fwd(T1), 2.6).setY(0); VX().nova(c, 9, 0.5, { style: 'shock', dome: false, ground: 0xdce8f0 }); FX().dust(c, UP, DUST, 26); sfx('impact', c, 'stone'); sfx('rumble', 1.0, 1.2); P.addShake(0.7); this.ringIce(5.5, 11, 1.5); this.setFeet(); }
        if (k > 5.0) { this.state = 'fight'; this.cd = 0.8; }
      }
      bellow(v) { const p = this.J.head.getWorldPosition(V()); sfx('monster', p, 'roar', 0.42, v); sfx('monster', p, 'growl', 0.34, v * 0.8); const f = this.fwd(V()).clone(); for (let i = 0; i < 4; i++) FX().smoke(this.partW(this.J.head, 0, -0.3, 1.9).addScaledVector(f, i * 0.6), 3, 0.9, DUST, 0.8, 1.2); }
      // a ring of ice round it, for show
      ringIce(R, n, h) { const L = []; for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + 0.2, x = this.pos.x + Math.cos(a) * R, z = this.pos.z + Math.sin(a) * R; if (this.openAt(x, z)) L.push(V(x, 0, z)); } this.spikes(L, { h, r: 0.9, n: 3, dur: 1.3, step: 0.02 }); }
      spikes(L, o) { if (L.length) VX().spikes(L, Object.assign({ kind: 'pice', tint: this.variant % VARS.length, foe: true }, o)); }
      openAt(x, z) { const w = this.world; if (x < 0.6 || z < 0.6 || x > w.W - 0.6 || z > (w.arenaD || w.D) - 0.6) return false; return this.floorUnder(x, z, 0.5) && !(w.query && w.query(x - 0.3, 0.3, z - 0.3, x + 0.3, 1.5, z + 0.3).length); }
      // a wall between c and the one looked at (at the height of a chest)
      shut(c, y) { const w = this.world, P = Pl(); if (!w.raycast) return false; T2.set(c.x, (c.y || 0) + (y ?? 1.1), c.z); T3.set(P.pos.x, P.pos.y + 1, P.pos.z).sub(T2); const d = T3.length(); if (d < 0.6) return false; const h = w.raycast(T2, T3.divideScalar(d), d); return !!(h && h.t < d - 0.4); }
      beginShift(n) { this.phase = n; this.endAct(true); this.state = 'shift'; this.shiftT = 0; this._sh = this._sb = this._sl = 0; this.speedK = n >= 3 ? 1.22 : 1.1; G.ui.toast(n === 2 ? `🧊 ${this.def.name}の仮面が半分落ちた` : `🧊 ${this.def.name}の背の氷が砕けた`, 'warn'); }
      updShift(dt) {
        const k = (this.shiftT += dt), T = this.T, J = this.J, P = Pl(); if (this.alt > 0) { this.drop(dt); this.shiftT = Math.min(k, 0.2); } else if (this.alt < 0) this.shiftT = Math.min(k, 0.2);
        // it paws at its face (or arches under what breaks on its back), rears and roars, and comes down on both paws
        const p2 = this.phase === 2, s = ease(k / 0.35) * (1 - ease((k - 1.15) / 0.35)), r = ease((k - 1.3) / 0.6) * (1 - ease((k - 2.45) / 0.18)), z = ease((k - 2.65) / 0.5); this.kP = k > 2.4 ? 18 : 9; this.look.mist = 1; this.look.burn = Math.max(this.look.burn, s * 1.4 + r);
        if (r > 0.01) this.reared(r, { jaw: r * (0.9 + 0.1 * Math.sin(k * 42)) }); else if (p2) { this.swI = 1; Object.assign(T, { hy: -0.45 * s, pitch: 0.14 * s, n1: lerp(POSE.n1, 0.5, s), hp: lerp(POSE.hp, 0.5, s), nr: 0.35 * s * Math.sin(k * 11), ny: -0.4 * s, sw: s, swx: 0.55, swy: -0.75 + 0.3 * Math.sin(k * 11), swz: 4.1, jaw: 0.5 * s, ear: 1 }); } else Object.assign(T, { hy: -0.7 * s, flex: 0.75 * s, n1: lerp(POSE.n1, 0.55, s), hp: lerp(POSE.hp, 0.4, s), roll: Math.sin(k * 21) * 0.09 * s, twist: Math.sin(k * 21 + 1) * 0.1 * s, jaw: 0.6 * s, ear: 1 });
        if (k > 2.45) { T.hy = -0.6 * (1 - z); T.pitch = 0.12 * (1 - z); }
        if (!this._sh && k > 0.85) {
          this._sh = this.phase; const at = p2 ? [this.partW(J.head, -0.4, 0.5, 0.9), this.partW(J.chest, 1.5, 0.8, 1.3)] : [this.partW(J.chest, 0, 2.6, 0.9), this.partW(J.chest, -0.1, 2.9, 0.3)]; if (p2) { J.mask[1].visible = false; J.plates[0].visible = false; } else J.ridge.visible = false;
          for (const p of at) { FX().debris(p, this.chip, p2 ? 18 : 24, p2 ? 0.26 : 0.4, 9); FX().iceBurst && FX().iceBurst(p.clone(), 26, 7, 2.2); FX().sparks(p, null, 12, CHIP, 6); sfx('breakObj', p.clone(), 'ice'); sfx('impact', p.clone(), 'ice'); } sfx('monster', this.pos.clone().setY(4), 'snarl', 0.42, 1.3); P.addShake(0.5);
        }
        if (!this._sb && k > 1.75) { this._sb = 1; this.bellow(1.5); }
        if (!this._sl && k > 2.58) { this._sl = 1; const c = this.pos.clone().addScaledVector(this.fwd(T1), 2.6).setY(0); VX().nova(c, 10, 0.5, { style: 'shock', dome: false, ground: 0xdce8f0 }); FX().dust(c, UP, DUST, 26); sfx('impact', c, 'stone'); sfx('rumble', 1.0, 1.2); P.addShake(0.7); this.ringIce(6, 12, 2.2); this.ringIce(9.5, 16, 1.6); this.A.fl = 0; this.setFeet(); }
        if (k > 3.3) { this.state = 'fight'; this._sh = this._sb = this._sl = 0; this.recover(0.5); this.cd = 0.5; }
      }
      // it has slid into a wall: sprawled on its belly, its head on the floor, the crack wide open; it gathers itself up
      updDown(dt) {
        const T = this.T, k = (this.downT -= dt), el = NUM.down - k, hit = Math.max(0, 1 - el / 0.35), up = ease(1 - k / 0.75), d = 1 - up; this.kP = el < 0.3 ? 20 : 8;
        Object.assign(T, { hy: -1.72 * d, hz: -0.5 * hit, pitch: 0.06 * d - 0.1 * hit, roll: 0.1 * d + 0.03 * Math.sin(this.t * 3) * d, n1: lerp(POSE.n1, 0.42, d) - 0.7 * hit, n2: lerp(POSE.n2, 0.2, d), hp: lerp(POSE.hp, -0.42, d) - 0.5 * hit, ny: 0.16 * Math.sin(this.t * 2.6) * d, nr: 0.3 * d * Math.sin(this.t * 1.7), jaw: 0.35, fl: d, flx: 1.75, fly: -1.45, flz: 2.5, hk: d * 0.95, hkx: 0.8, ear: 1 });
        this.look.core = 1.8 + 0.35 * Math.sin(this.t * 12); this.look.burn = 1; this.look.eye = 0.35 + 0.3 * Math.max(0, Math.sin(this.t * 9));
        if (Math.random() < dt * 7) FX().sparks(this.partW(this.J.head, U.rand(-0.3, 0.3), 0.8, 0.8), null, 2, CHIP, 3);
        if (!this._get && k < 0.75) { this._get = 1; sfx('monster', this.pos.clone().setY(2), 'growl', 0.5, 1.0); FX().dust(this.pos.clone(), UP, DUST, 14); }
        if (k < 0.5) { const f = this.fwd(T1); this.stepMove(-f.x, -f.z, 4, dt); } if (k < 0.35) { T.fl = T.hk = 0; }
        if (k <= 0) { this._get = 0; this.state = 'fight'; this.recover(0.7); }
      }

      // ---------------------------------------------------------------- choosing
      choose(dh) {
        const rank = BS.diffRank ? BS.diffRank() : 1, free = !BS.bigFree || BS.bigFree(this), since = (k) => this.t - (this.lastAt[k] ?? -99), behind = this.toward(Pl().pos) < -0.2;
        const list = BS.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || !a.heavy) && !(a.gap && since(a.k) < a.gap) && !(behind && dh < 9 && a.k !== 'shake' && a.k !== 'burrow' && a.k !== 'icicle') && !(a.k === 'shake' && !behind && since('shake') < 9) && !(a.k === 'slide' && this.openLen(this.pos.clone().setY(0), T0.copy(Pl().pos).sub(this.pos).setY(0).normalize().clone(), 9, 1.2) < 8.5) && !(a.diff && a.diff > rank)), dh);
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.k === this.lastK ? 0.2 : 1) * (a.heavy && BS.heavyMul ? BS.heavyMul() : 1); let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0]; for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.startAct(pick);
      }
      startAct(spec) { this.act = Object.assign({ t: 0, step: 0 }, spec); this.lastK = spec.k; this.lastAt[spec.k] = this.t; }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      endAct(quiet) { const a = this.act; this.act = null; if (a && quiet) BS.callOff(this); if (this.air) { this.air = false; if (this.alt === 0) this.setFeet(); } if (!quiet) this.cd = NUM.cd[Math.min(2, this.phase - 1)]; }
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
      arenaClamp(p, m) { const w = this.world; m = m || 3.5; p.x = clamp(p.x, m, w.W - m); p.z = clamp(p.z, m, (w.arenaD || w.D) - m); return p; }
      floorUnder(x, z, r) { const w = this.world; if (!w.tiles || !w.floorBelow) return true; for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!(w.floorBelow(x + dx, 3, z + dz) > -1)) return false; return true; }
      solid(p, r) {
        if (this.floorUnder(p.x, p.z, r)) return p;
        for (let d = 2; d <= 30; d += 2) for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (this.floorUnder(x, z, r)) { p.x = x; p.z = z; return p; } }
        p.x = this.pos.x; p.z = this.pos.z; return p;
      }
      // the nearest place to p with room for its body (walls, trunks)
      clearOf(p) {
        const w = this.world; if (typeof w.query !== 'function') return p; const free = (x, z) => x > 3 && z > 3 && x < w.W - 3 && z < (w.arenaD || w.D) - 3 && !w.query(x - 1.9, 0.7, z - 1.9, x + 1.9, 5, z + 1.9).length && this.floorUnder(x, z, 1.6);
        if (free(p.x, p.z)) return p; for (let d = 1; d <= 14; d++) for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (free(x, z)) { p.x = x; p.z = z; return p; } } p.x = this.pos.x; p.z = this.pos.z; return p;
      }
      // how far it is open along f from o (walls; the edge of the floor in extra's last hall), at most L; side: how wide it must be
      openLen(o, f, L, side) { const w = this.world; let l = L; if (w.raycast) for (const q of side ? [-side, 0, side] : [0]) { const h = w.raycast(T2.set(o.x + f.z * q, 1.4, o.z - f.x * q), f, L); if (h) l = Math.min(l, h.t); } if (w.tiles) { let k = 1; while (k < l && this.floorUnder(o.x + f.x * k, o.z + f.z * k, side ? 1.4 : 0.5)) k += 0.8; l = Math.min(l, k); } return l; }
      // where the fore paw that strikes is this step (elbow, wrist, claws), and whether it has gone into them since the last
      clawSet() { const L = this.J.legs[this.swI], q = this.claw; for (const c of q) { c.pa.copy(c.wa); c.pb.copy(c.wb); } L.b.getWorldPosition(q[0].wa); L.c.getWorldPosition(q[0].wb); q[1].wa.copy(q[0].wb); L.f.getWorldPosition(q[1].wb); q[2].wa.copy(q[1].wb); q[2].wb.set(0, -0.24, 1.35).applyMatrix4(L.f.matrixWorld); }
      clawed(pad) {
        const P = Pl(), x = P.pos.x, z = P.pos.z, lo = P.pos.y - 0.15, hi = P.pos.y + 1.9, q = this.claw;
        for (let j = 0; j < 3; j++) { const R = [0.45, 0.45, 0.5][j] + 0.38 + (pad || 0), c = q[j]; for (let n = 1; n <= 4; n++) { const k = n / 4; for (let m = 0; m <= 3; m++) { const g = m / 3, ax = lerp(lerp(c.pa.x, c.wa.x, k), lerp(c.pb.x, c.wb.x, k), g), ay = lerp(lerp(c.pa.y, c.wa.y, k), lerp(c.pb.y, c.wb.y, k), g), az = lerp(lerp(c.pa.z, c.wa.z, k), lerp(c.pb.z, c.wb.z, k), g); if (Math.hypot(x - ax, z - az) < R && ay - R < hi && ay + R > lo) return true; } } }
        return false;
      }

      // ---------------------------------------------------------------- the attacks
      // rake: a fore paw drawn back and swept round low before it, the claws along the floor (jump it, or be out of its reach)
      a_rake(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? a.wind * 0.72 : a.wind, fy = this.swingY(a, W), SW = 0.46; if (!a.dir) { a.dir = U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw) > 0 ? 1 : -1; }
        const d = a.dir; this.swI = d > 0 ? 0 : 1; // (d: the side it is drawn back to: its left +)
        // th: where the paw is, round from the front (1: far out to its own side, -1: across to the other)
        const set = (e, th) => { const an = th * 1.28 - 0.12, R = 3.55; Object.assign(T, { hy: -0.42 * e, hz: 0.75 * e * (1 - Math.abs(th) * 0.5), pitch: 0.12 * e, roll: -d * 0.1 * e * th, twist: d * 0.34 * th * e, n1: lerp(POSE.n1, 0.0, e), ny: -d * 0.35 * th * e, jaw: 0.5 * e, ear: e, sw: e, swx: -1.12 + 1.12 + Math.sin(an) * R + 0.35, swy: -2.15 + fy * 0.9 + 0.7 * Math.max(0, th - 0.5), swz: 1.35 + Math.cos(an) * R }); };
        if (a.t < W) {
          this.face(P.pos, rdt, 2.4); const e = ease(a.t / W * 1.25); set(e, 1.0 + 0.12 * Math.sin(a.t * 20) * 0.2); T.hz = -0.45 * e; this.gazeAt(P.pos, 0.6);
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, W - a.t, COL.phys, [this.yaw, 1.2]); sfx('monster', this.pos.clone().setY(3), 'growl', 0.45, 1.0); } else G.fx.teleMove(a.tc, this.pos.clone().setY(0), this.yaw);
          this.clawSet(); return false;
        }
        const s = (a.t - W) / SW;
        if (s <= 1.15) {
          const e = ease(s * 0.92 + 0.04); this.kP = 30; set(1, lerp(1.05, -1.0, e)); if (!a.sw) { a.sw = 1; sfx('whoosh', 0.55, 1.3); }
          this.clawSet(); const at = this.claw[2].wb.clone();
          this.each(a, a.n || 1, { hitP: false }, () => { if (!a.hitP && this.swept(a, 0.6) && this.clawed(0.1) && !this.shut(this.pos, 1.4)) { a.hitP = true; this.hit(a.dmg, 'melee', at.clone().setY(1), null); const tg = T2.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize(); P.vel.addScaledVector(tg, 7).addScaledVector(T4.set(tg.z, 0, -tg.x), -8 * d); P.vel.y = Math.max(P.vel.y, 4); sfx('impact', at.clone(), 'flesh'); } });
          if (Math.random() < 0.8) { const q = at.clone(); q.y = fy + 0.1; FX().dust(q, UP, DUST, 4); if (Math.random() < 0.5) FX().debris(q, this.clod, 2, 0.16, 6); if (Math.random() < 0.4) FX().sparks(q, null, 2, CHIP, 5); }
          return false;
        }
        if ((a.n || 1) < (this.phase >= 2 ? 2 : 1)) { a.n = (a.n || 1) + 1; a.t = a.wind * 0.72 * 0.12; a.dir = -d; a.tc = null; a.hitP = false; a.sw = 0; a.fy = undefined; return false; }
        { const q = 1 - ease((a.t - W - 0.5) / 0.5); set(q, -1.0); T.sw = q > 0.3 ? q : 0; } this.kP = 7; return a.t > W + SW + a.rec;
      }
      // slam: up on its hind legs, and both fore paws brought down on the circle; a shock runs out over the floor from it (jump it)
      a_slam(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, HITT = 0.15;
        if (!a.c) { const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1, R = clamp(d, 3.9, 7); a.c = this.arenaClamp(V(this.pos.x + dx / d * R, 0, this.pos.z + dz / d * R)); a.c.y = this.landY(a.c); a.tc = this.mark(a.c.clone(), a.r, W + HITT, COL.phys, 2.6); sfx('monster', this.pos.clone().setY(4), 'snarl', 0.4, 1.1); }
        if (a.t < W) {
          this.face(a.c, rdt, 4); this.reared(ease(a.t / W * 1.35), { jaw: 0.8 * ease(a.t / W), fly: -0.2, flz: 2.7 }); const gap = hd(a.c, this.pos) - 3.7, left = Math.max(0.05, W - a.t); if (gap > 0.05 && a.t > W * 0.3) { const f = this.fwd(T1); this.stepMove(f.x, f.z, Math.min(7, gap / left), rdt); } return false;
        }
        this.kP = 32; Object.assign(T, { hy: -0.75, hz: 0.35, pitch: 0.17, n1: -0.05, hp: 0.1, jaw: 0.5, fl: a.t < W + HITT ? 0.3 : 0, fly: -2.6, flz: 3.6, ear: 1 });
        if (a.t < W + HITT) { if (!a.sw) { a.sw = 1; sfx('whoosh', 0.42, 1.3); } return false; }
        if (!a.land) {
          a.land = 1; a.lt = a.t; const c = a.c, f = this.fwd(T1); this.A.fl = 0; for (const i of [0, 1]) { const q = this.F[i], s = i ? -1 : 1; q.sw = false; q.up = 0; q.p.set(this.pos.x + f.x * 3.1 + f.z * 0.95 * s, 0, this.pos.z + f.z * 3.1 - f.x * 0.95 * s); q.hold = 0.55; }
          VX().nova(c.clone().setY(0), 9.5, 0.62 / this.atkRate(), { style: 'shock', dome: false, ground: 0xffc080, lin: true, hw: 0.8 }); VX().quake && VX().quake(c.clone(), a.r, f.clone()); this.spikes([0, 1, 2, 3, 4, 5].map((i) => V(c.x + Math.cos(i * 1.047) * a.r * 0.66, c.y, c.z + Math.sin(i * 1.047) * a.r * 0.66)), { h: 1.5, r: 0.8, n: 3, dur: 0.8 });
          FX().dust(c, UP, DUST, 24); FX().debris(V(c.x, c.y + 0.3, c.z), this.clod, 14, 0.3, 9); sfx('impact', c.clone(), 'ice'); sfx('explosion', c.clone(), 0.9); sfx('rumble', 0.7, 0.9); P.addShake(Math.max(0.15, 0.85 - hd(P.pos, c) * 0.03));
          this.area(() => { if (hd(P.pos, c) < a.r && this.felt(c, a.r, 2.6)) { this.hit(a.dmg, 'aoe', c.clone(), null); this.push(c, 10, 5); a.hitP = true; } }, a, 0, { hitP: false, ring: 0 });
        }
        const s = a.t - a.lt, rf = 9.5 * Math.min(1, s / 0.62);
        if (s < 0.67) this.area(() => { const d = hd(P.pos, a.c); if (!a.ring && !a.hitP && d > a.r && Math.abs(d - rf) < 0.8 && this.over() < 0.6 && !this.shut(a.c, 0.5)) { a.ring = 1; this.hit(NUM.dmg.ring, 'aoe', a.c.clone(), null); P.vel.y = Math.max(P.vel.y, 3); } }, a, 0, { hitP: false, ring: 0 }, 0.6);
        if (s > 0.6) { this.kP = 6; Object.assign(T, POSE); this.gazeAt(P.pos); } return s > a.rec;
      }
      // shake: it braces and throws itself from side to side; snow and splinters of ice fly off it all round (be away from it)
      a_shake(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, DUR = 0.55; void rdt;
        if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, W, COL.ice); sfx('monster', this.pos.clone().setY(3), 'growl', 0.6, 1.0); }
        const on = a.t >= W, e = ease(a.t / W), m = on ? 1 - ease((a.t - W - DUR) / 0.3) : 0.16 * e, q = this.t * (on ? 27 : 20); this.kP = 30; this.look.burn = 0.4 + e;
        Object.assign(T, { hy: -0.5 * e * (on ? m : 1), roll: 0.34 * m * Math.sin(q), twist: 0.3 * m * Math.sin(q + 0.9), ny: 0.6 * m * Math.sin(q + 1.6), nr: 0.7 * m * Math.sin(q + 1.2), n1: lerp(POSE.n1, 0.3, e), ear: 1, jaw: 0.3 });
        if (!on) { if (Math.random() < rdt * 12) FX().dust(this.partW(this.J.chest, U.rand(-1.5, 1.5), 1, U.rand(-2, 2)), UP, DUST, 2); return false; }
        if (!a.go) {
          a.go = 1; const c = this.pos.clone().setY(0); VX().nova(c, a.r, 0.28 / this.atkRate(), { style: 'shock', dome: false, ground: 0xbfe6ff }); sfx('impact', c.clone(), 'ice'); sfx('breakObj', c.clone().setY(2), 'ice'); sfx('whoosh', 0.7, 1.2); P.addShake(Math.max(0.1, 0.5 - this.playerDistH() * 0.02));
          for (let i = 0; i < 8; i++) { const an = i / 8 * PI * 2, d = V(Math.sin(an), 0.25, Math.cos(an)), p = this.pos.clone().addScaledVector(d, 1.8).setY(2.6); FX().debris(p, i % 2 ? this.chip : this.clod, 6, 0.26, 11); FX().smoke(p.clone().addScaledVector(d, 1.6), 3, 1.6, DUST, 0.2, 0.9); }
          const L = []; for (let i = 0; i < 14; i++) { const an = i / 14 * PI * 2, R = a.r - 0.7 - (i % 2) * 2.2, x = c.x + Math.cos(an) * R, z = c.z + Math.sin(an) * R; if (this.openAt(x, z)) L.push(V(x, 0, z)); } this.spikes(L, { h: 1.1, r: 0.6, n: 3, dur: 0.6, quiet: true });
        }
        if (a.t < W + 0.2) this.area(() => { if (!a.hitP && hd(P.pos, this.pos) < a.r && P.pos.y < 3.6 && !this.shut(this.pos, 2.4)) { a.hitP = true; this.hit(a.dmg, 'aoe', this.pos.clone().setY(1), null); this.push(this.pos, 11, 5); } }, a, 0, { hitP: false });
        return a.t > W + DUR + a.rec;
      }
      // slide: down on its belly and off along the line, the snow piling up before it like an avalanche; into a wall, and it lies there stunned
      // (be off the line). In its last form it turns round and comes again
      a_slide(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? a.wind * 0.78 : a.wind, SP = 19, LK = 0.8, TIP = 5.9;
        const belly = (e, o) => Object.assign(T, { hy: -1.78 * e, pitch: -0.02 * e, n1: lerp(POSE.n1, -0.3, e), n2: lerp(POSE.n2, -0.1, e), hp: lerp(POSE.hp, 0.05, e), jaw: 0.7 * e, fl: e, flx: 1.35, fly: -1.25, flz: 3.5, hk: e, hkx: 1, ear: e, ny: T.ny * (1 - e) }, o || {});
        if (a.t < W) {
          const e = ease(a.t / W * 1.2); if (a.t < W - LK) this.face(P.pos, rdt, 4.5); else if (!a.tl) {
            const f = this.fwd(V()).clone(), o = this.pos.clone().setY(0), wall = this.openLen(o, f, 42, 1.5); let l = Math.min(wall - 2, Math.max(14, this.playerDistH() + 9)); l = Math.max(2, l); if (!this.world.tiles && wall < 42 && wall - TIP - l < 5) l = wall; a.f = f; a.len = l; a.tl = G.fx.teleLine(o.clone().addScaledVector(f, 1), o.clone().addScaledVector(f, Math.min(wall, l + TIP)), a.wid, W - a.t, COL.phys); a.tele = [a.tl]; sfx('monster', this.pos.clone().setY(3), 'roar', 0.5, 1.2);
          }
          // (drawn back on its haunches, scraping at the snow)
          Object.assign(T, { hy: -0.55 * e, hz: -0.95 * e, pitch: 0.12 * e, n1: lerp(POSE.n1, 0.1, e), ear: e, jaw: 0.4 * e, bw: 0.35 * e }); this.swI = Math.floor(a.t * 3.2) % 2; T.sw = a.t < W - 0.22 ? Math.max(0, Math.sin(a.t * 3.2 * PI)) * 0.9 : 0; T.swx = 1.1; T.swy = -2.3; T.swz = 3.4 - 1.4 * ((a.t * 3.2) % 1);
          if (Math.random() < rdt * 14) { const p = this.pos.clone().addScaledVector(this.fwd(T1), 2.6).setY(0.2); FX().dust(p, UP, DUST, 4); FX().debris(p, this.clod, 1, 0.2, 4); } return false;
        }
        if (!a.end) {
          a.went = a.went || 0; const ox = this.pos.x, oz = this.pos.z, s = a.t - W, bl = this.stepMove(a.f.x, a.f.z, SP * ease(s / 0.25 + 0.22), rdt); a.went += Math.hypot(this.pos.x - ox, this.pos.z - oz); belly(1, { bw: 1, roll: 0.05 * Math.sin(s * 11), ny: 0.1 * Math.sin(s * 9) }); this.kP = 18; this.look.mist = 1; this.look.burn = 1;
          if (!a.go) { a.go = 1; sfx('whoosh', 0.4, 1.5); sfx('rumble', 1.0, 1.4); this.bellow(1.1); }
          this.each(a, a.n || 1, { hitP: false }, () => { const x = P.pos.x - this.pos.x, z = P.pos.z - this.pos.z, al = x * a.f.x + z * a.f.z, si = x * a.f.z - z * a.f.x; if (!a.hitP && al > -3.2 && al < TIP - 0.3 && Math.abs(si) < a.wid / 2 - 0.1 && P.pos.y < 3.6) { a.hitP = true; this.hit(a.dmg, 'melee', this.pos.clone().setY(1.5), null); P.vel.addScaledVector(a.f, 10).addScaledVector(T4.set(a.f.z, 0, -a.f.x), 10 * (si >= 0 ? 1 : -1)); P.vel.y = Math.max(P.vel.y, 6); sfx('impact', P.pos.clone(), 'flesh'); } });
          for (const q of [-1, 1]) if (Math.random() < rdt * 26) { const p = this.pos.clone().addScaledVector(a.f, U.rand(1, 4)); p.x += a.f.z * q * 2.3; p.z -= a.f.x * q * 2.3; p.y = U.rand(0.2, 1.4); FX().smoke(p, 2, 1.5, DUST, 1.2, 1.1); FX().debris(p, this.clod, 2, 0.24, 6); } P.addShake(rdt * Math.max(0, 1.7 - this.playerDistH() * 0.06));
          const h = this.world.raycast ? [-1.3, 0, 1.3].map((q) => this.world.raycast(T2.set(this.pos.x + a.f.z * q, 1.3, this.pos.z - a.f.x * q), a.f, TIP)).find((q) => q && q.t < TIP - 0.8) : null;
          if (h && a.went > 0.5) { const c = this.pos.clone().addScaledVector(a.f, h.t).setY(1.6); FX().debris(c, this.clod, 26, 0.4, 9); FX().debris(c.clone(), this.chip, 12, 0.3, 8); for (let i = 0; i < 5; i++) FX().smoke(c.clone().add(V(U.rand(-2, 2), U.rand(0, 2), U.rand(-2, 2))), 4, 2, DUST, 1.5, 1.6); FX().iceBurst && FX().iceBurst(this.partW(this.J.head, 0, 0.6, 0.9), 30, 7, 2); sfx('impact', c.clone(), 'ice'); sfx('explosion', c.clone(), 1.0); sfx('breakObj', c.clone(), 'ice'); P.addShake(0.8); this.act = null; BS.callOff(this); this.state = 'down'; this.downT = NUM.down; this.cd = NUM.cd[this.phase - 1]; G.ui.toast(`💫 ${this.def.name}が壁に激突した！ 好機だ`, 'good'); return false; }
          if ((bl && a.went > 1) || a.went >= a.len || a.t > W + 4) { a.end = a.t; a.v = bl ? 0 : SP * 0.8; sfx('stoneGrind', this.pos.clone(), 0.5); }
          return false;
        }
        // it digs its claws in, and is up again
        const s = a.t - a.end, e = Math.max(0, 1 - s / 0.5), u = ease((s - 0.3) / 0.45); if (e > 0 && a.v) { this.stepMove(a.f.x, a.f.z, a.v * e * e, rdt); if (Math.random() < 0.7) FX().dust(this.pos.clone().addScaledVector(a.f, 3).setY(0.1), UP, DUST, 5); } this.kP = 10; belly(1 - u, { bw: e, hk: u < 0.5 ? 1 - u : 0, fl: u < 0.5 ? 1 - u : 0 }); if (u > 0.4) { this.gazeAt(P.pos); this.face(P.pos, rdt, 3); }
        if (s > 0.8 && this.phase >= 3 && (a.n || 1) < 3) { a.n = (a.n || 1) + 1; a.t = 0; a.end = 0; a.went = 0; a.go = 0; a.tl = null; a.hitP = false; return false; } return s > 0.8 + a.rec;
      }
      // icicles: it throws up its head and roars, and icicles come down on marks; they stand where they fell, and then burst (off the marks, twice)
      a_icicle(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, WARN = 1.3, GAP = 1.5, STAY = 1.6, N = this.phase >= 2 ? 2 : 1, n = 4 + this.phase, r = this.atkRate(); this.face(P.pos, rdt, 1.1); a.pts = a.pts || []; const end = W + (N - 1) * GAP + 0.5, e = ease(a.t / 0.55) * (1 - ease((a.t - end) / 0.5));
        Object.assign(T, { hy: 0.15 * e, pitch: -0.2 * e, n1: lerp(POSE.n1, -0.55, e), n2: lerp(POSE.n2, -0.3, e), hp: lerp(POSE.hp, -0.25, e), jaw: e * (0.9 + 0.1 * Math.sin(a.t * 44)), ear: e, nr: 0.06 * Math.sin(a.t * 13) * e }); this.kP = 12; this.look.mist = 1; this.look.burn = 0.4 + e;
        if (!a.sw && a.t > 0.25) { a.sw = 1; this.bellow(1.3); P.addShake(0.25); }
        while (a.t >= W + (a.i || 0) * GAP && (a.i || 0) < N) {
          const i = a.i || 0; a.i = i + 1; const L = [P.pos.clone().addScaledVector(T0.copy(P.vel).setY(0), i ? WARN * 0.6 / r : 0)]; for (let t = 0; t < 70 && L.length < n; t++) { const an = Math.random() * PI * 2, R = U.rand(5, 14), c = V(P.pos.x + Math.cos(an) * R, 0, P.pos.z + Math.sin(an) * R); if (L.every((z) => hd(z, c) > a.r2 * 2 + 1) && a.pts.every((z) => z.gone || hd(z.c, c) > a.r2 + a.r + 1)) L.push(c); }
          const S = []; for (const c of L) { this.arenaClamp(c, 1.2); c.y = 0; if (!this.floorUnder(c.x, c.z, 0.4)) continue; c.y = this.landY(c); a.pts.push({ c, at: a.t + WARN }); this.mark(c.clone(), a.r, WARN, COL.phys, 3); S.push(c.clone()); } this.spikes(S, { kind: 'picicle', delay: WARN / r, dur: STAY / r, h: 1 }); sfx('breakObj', P.pos.clone().setY(9), 'ice');
        }
        for (const p of a.pts) {
          const c = p.c;
          // (each falls for its last FALL s, by whoever is up there: tickIce)
          if (!p.done && a.t < p.at) { const f = 1 - (p.at - a.t) / r / FALL; if (f > 0) this.downOn(p, c, a.r, c.y - 0.35 + FROM * (1 - f * f), { up: 3, top: FROM + 3 }, () => { this.hit(a.dmg, 'aoe', c.clone(), null); this.push(c, 6, 3); }); }
          if (!p.done && a.t >= p.at) { p.done = 1; FX().dust(c.clone().setY(c.y + 0.2), UP, DUST, 9); FX().debris(c.clone().setY(c.y + 0.5), this.chip, 5, 0.2, 6); sfx('impact', c.clone(), 'ice'); P.addShake(Math.max(0, 0.3 - hd(P.pos, c) * 0.03)); this.area(() => { if (!p.air && hd(P.pos, c) < a.r && this.felt(c, a.r, 3)) { this.hit(a.dmg, 'aoe', c.clone(), null); this.push(c, 6, 3); } }, p, 0, { air: false }); this.mark(c.clone(), a.r2, STAY, COL.ice, 2.6); }
          if (p.done && !p.gone && a.t >= p.at + STAY) { p.gone = 1; FX().debris(c.clone().setY(c.y + 1.2), this.chip, 10, 0.3, 9); FX().sparks(c.clone().setY(c.y + 1.2), null, 8, CHIP, 7); sfx('breakObj', c.clone().setY(c.y + 1), 'ice'); VX().nova(c.clone(), a.r2, 0.2, { style: 'shock', dome: false, ground: 0xbfe6ff }); this.area(() => { if (hd(P.pos, c) < a.r2 && this.felt(c, a.r2, 2.6) && !this.shut(c, 1.2)) { this.hit(NUM.dmg.shatter, 'aoe', c.clone(), null); this.push(c, 7, 4); } }); }
        }
        if (a.t > end + 0.5) this.gazeAt(P.pos); return (a.i || 0) >= N && a.t > W + (N - 1) * GAP + WARN + STAY + a.rec;
      }
      // spines: its back arched, the ridge of ice glowing; splinters shot off it in fans (stand in the gaps, which move over with each)
      a_spines(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, GAP = 0.62, N = 2 + this.phase, n = 5, AP = 0.27, e = ease(a.t / W) * (1 - ease((a.t - W - (N - 1) * GAP - 0.25) / 0.4)), kick = a.lt !== undefined ? Math.max(0, 1 - (a.t - a.lt) / 0.3) : 0; this.face(P.pos, rdt, 2.2); this.gazeAt(P.pos, 0.7); this.kP = 12; this.look.burn = 0.4 + 1.6 * e;
        Object.assign(T, { hy: -0.75 * e - 0.25 * kick, flex: 0.6 * e - 0.3 * kick, pitch: 0.2 * e, n1: lerp(T.n1, 0.25, e), jaw: 0.35 * e, ear: 1, roll: 0.02 * Math.sin(a.t * 50) * e });
        if (!a.sw) { a.sw = 1; sfx('monster', this.pos.clone().setY(3), 'snarl', 0.5, 1.0); } if (a.t < W && Math.random() < rdt * 22) FX().sparks(this.partW(this.J.chest, U.rand(-0.5, 0.5), 2.6, U.rand(-0.3, 1.8)), null, 2, CHIP, 3);
        while ((a.i || 0) < N && a.t >= W + (a.i || 0) * GAP) {
          const i = a.i || 0; a.i = i + 1; a.lt = a.t; const from = this.partW(this.J.chest, 0, 2.2, 1.4), to = P.pos.clone(); to.y += 0.95; const dir = to.sub(from), y = Math.atan2(dir.x, dir.z) + (i % 2 ? AP / 2 : 0), dd = Math.max(4, Math.hypot(dir.x, dir.z)), SPD = 21;
          for (let j = 0; j < n + (i % 2); j++) { const q = y + (j - (n - 1 + (i % 2)) / 2) * AP, v = V(Math.sin(q), dir.y / dd, Math.cos(q)).normalize().multiplyScalar(SPD), o = from.clone().addScaledVector(T4.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), (j - (n - 1) / 2) * 0.28); C().spawnProjectile({ kind: 'icespear', pos: o, vel: v, owner: 'enemy', dmg: a.dmg * this.dmgScale, radius: 0.3, life: 2.4, attacker: this.main }); }
          FX().iceBurst && FX().iceBurst(from.clone(), 14, 6, 1.6); FX().sparks(from.clone(), null, 10, CHIP, 6); sfx('breakObj', from.clone(), 'ice'); sfx('whoosh', 0.9, 1.0);
        }
        return a.t > W + (N - 1) * GAP + 0.4 + a.rec;
      }
      // the bank: it rises, and shoves both paws along the floor; a bank of snow rolls away from it, too wide to walk round (jump it)
      a_wave(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? 0.8 : a.wind, V0 = 11, LEN = 27, H = 1.0; a.bk = a.bk || []; const e = ease(a.t / W * 1.15);
        if (a.t < W) {
          if (a.t < W - 0.55) this.face(P.pos, rdt, 3.5); else if (!a.tl) { const f = this.fwd(V()).clone(), o = this.pos.clone().addScaledVector(f, 3.2).setY(0); a.f = f; a.o = o; const l = this.openLen(o, f, LEN, 0); a.len = Math.max(3, this.world.tiles ? LEN : l); a.tl = G.fx.teleLine(o.clone(), o.clone().addScaledVector(f, Math.min(a.len, l + 2)), a.wid, W - a.t, COL.ice); a.tele = [a.tl]; }
          this.reared(e * 0.55, { jaw: 0.5 * e, fly: -0.6, flz: 2.9 }); if (!a.sw) { a.sw = 1; sfx('monster', this.pos.clone().setY(3), 'growl', 0.5, 1.1); } this.runBanks(a, rdt); return false;
        }
        const s = a.t - W; this.kP = 26; Object.assign(T, { hy: -0.95, hz: 0.75, pitch: 0.2, n1: -0.1, hp: 0, jaw: 0.6, ear: 1, fl: s < 0.3 ? 1 : 0, flx: 1.2, fly: -2.0, flz: lerp(2.6, 3.9, ease(s / 0.2)) });
        if (!a.go && s > 0.06) {
          a.go = 1; const y = this.landY(a.o); a.o.y = y; a.bk.push({ t: 0, o: a.o, f: a.f, y, segs: bankSegs(a.o.x, y, a.o.z, a.f.x, a.f.z, a.wid, LEN), hitP: false }); this.spikes([a.o.clone()], { kind: 'pbank', dx: a.f.x, dz: a.f.z, w: a.wid, h: H, v: V0 * this.atkRate(), len: LEN }); FX().dust(a.o.clone(), UP, DUST, 24); FX().debris(a.o.clone().setY(y + 0.4), this.clod, 14, 0.3, 8); sfx('impact', a.o.clone(), 'stone'); sfx('whoosh', 0.4, 1.4); sfx('rumble', 0.7, 1.4); P.addShake(Math.max(0.15, 0.5 - this.playerDistH() * 0.015));
        }
        this.runBanks(a, rdt); if (s > 0.35) { this.kP = 8; if (!a.dn) { a.dn = 1; this.A.fl = 0; this.setFeet([0, 1]); } Object.assign(T, POSE); this.gazeAt(P.pos); }
        if (s > 0.55 && this.phase >= 3 && (a.n || 1) < 2) { a.n = 2; a.t = 0; a.go = 0; a.tl = null; a.dn = 0; return false; } return s > a.rec && a.bk.every((b) => b.over);
      }
      runBanks(a, rdt) {
        const P = Pl(), V0 = 11; for (const b of a.bk) { if (b.over) continue; b.t += rdt; const fr = V0 * b.t; if (fr > 28) { b.over = 1; continue; } this.area(() => { if (b.hitP) return; const x = P.pos.x - b.o.x, z = P.pos.z - b.o.z, al = x * b.f.x + z * b.f.z, si = x * b.f.z - z * b.f.x; if (Math.abs(al - fr - 0.1) > 0.55 || Math.abs(si) > a.wid / 2 || this.over(1.6) > 0.68) return; const g = b.segs[clamp(Math.round(si / SEGW + (b.segs.length - 1) / 2), 0, b.segs.length - 1)]; if (!g || al > g.l + 0.3) return; b.hitP = true; this.hit(a.dmg, 'aoe', P.pos.clone(), null); P.vel.addScaledVector(b.f, 9); P.vel.y = Math.max(P.vel.y, 4); }, b, 0, { hitP: false }, 0.68); }
      }
      // the dig: down into the snow till only the ridge of its back stands out, and after you; then still, and up out of the floor (off the mark)
      a_burrow(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, GO = 2.6, WARN = 1.15, lie = { n1: 0.95, n2: 0.5, hp: 0.5, ny: 0, hz: -0.7 }; a.st = a.st || 0; this.look.mist = 1; void dt;
        if (a.st === 0) {
          const e = ease(a.t / 0.4), d = ease((a.t - W + 0.45) / 0.45); this.face(P.pos, rdt, 2); Object.assign(T, { hy: -0.5 * e, pitch: 0.3 * e, n1: lerp(POSE.n1, 0.95, e), n2: lerp(POSE.n2, 0.5, e), hp: lerp(POSE.hp, 0.5, e), fl: e, flx: 0.95, fly: -2.0, flz: 2.9, flw: 1, ear: 1, dr: a.t > W - 0.6 ? 1 : 0 }); this.kP = 14; this.alt = -DEPTH * d;
          if (!a.sw) { a.sw = 1; sfx('monster', this.pos.clone().setY(3), 'growl', 0.55, 1.1); sfx('stoneGrind', this.pos.clone(), 1.1); } if (Math.random() < rdt * 30) { const p = this.pos.clone().addScaledVector(this.fwd(T1), U.rand(1.5, 3)).setY(0.3); FX().debris(p, this.clod, 3, 0.26, 7); FX().dust(p, UP, DUST, 4); }
          if (a.t >= W) { a.st = 1; a.t1 = a.t; sfx('impact', this.pos.clone(), 'stone'); } return false;
        }
        if (a.st === 1) {
          // (the ridge cuts through the snow like a fin: it does not strike, it shows where it will come up)
          const s = a.t - a.t1, d = this.playerDistH(); this.alt = -DEPTH; Object.assign(T, lie, { dr: 1, hk: 1, fl: 1, fly: -1.4, flz: 3.2 }); this.face(P.pos, rdt, 3.2); const f = this.fwd(T1); this.stepMove(f.x, f.z, 9.5 * ease(s / 0.4) * clamp(d / 3, 0, 1), rdt);
          if (Math.random() < rdt * 24) { const p = this.pos.clone().addScaledVector(f, U.rand(-3, 3)); p.x += f.z * U.rand(-2, 2); p.z -= f.x * U.rand(-2, 2); p.y = 1.2; FX().debris(p, this.clod, 2, 0.24, 5); FX().dust(p, UP, DUST, 4); } P.addShake(rdt * Math.max(0, 1.1 - d * 0.05)); if (Math.random() < rdt * 2.5) sfx('stoneGrind', this.pos.clone(), 0.6);
          if (s > GO || (s > 0.9 && d < 1.6)) { a.st = 2; a.t2 = a.t; a.c = this.clearOf(this.solid(this.arenaClamp(this.pos.clone().setY(0)), 2)); a.p0 = this.pos.clone(); a.tc = G.fx.telegraph(a.c.clone(), a.r, WARN, COL.phys); sfx('rumble', 0.6, 1.0); sfx('monster', this.pos.clone(), 'snarl', 0.35, 1.0); } return false;
        }
        if (a.st === 2) {
          const s = (a.t - a.t2) / WARN; this.pos.lerpVectors(a.p0, a.c, Math.min(1, s * 2)); this.alt = -DEPTH - 1.6 * ease(s * 1.4); Object.assign(T, lie, { dr: 1, hk: 1, fl: 1 }); if (Math.random() < rdt * 20) FX().debris(this.pos.clone().add(V(U.rand(-3, 3), 0.8, U.rand(-3, 3))), this.clod, 2, 0.2, 4);
          if (s < 1) return false; a.st = 3; a.t3 = a.t; const c = a.c.clone(); this.yaw = Math.atan2(P.pos.x - c.x, P.pos.z - c.z) || this.yaw; this.air = true; FX().debris(c.clone().setY(0.6), this.clod, 30, 0.45, 12); FX().debris(c.clone().setY(0.6), this.chip, 12, 0.3, 10); for (let i = 0; i < 6; i++) FX().smoke(c.clone().add(V(U.rand(-2.5, 2.5), 0.6, U.rand(-2.5, 2.5))), 4, 2, DUST, 2, 1.4); VX().nova(c, a.r, 0.2, { style: 'shock', dome: false, ground: 0xffc080 }); VX().quake && VX().quake(c.clone(), a.r, this.fwd(T1).clone()); this.spikes([0, 1, 2, 3, 4, 5, 6, 7].map((i) => V(c.x + Math.cos(i * 0.785) * (a.r - 0.8), 0, c.z + Math.sin(i * 0.785) * (a.r - 0.8))), { h: 2.4, r: 0.9, n: 3, dur: 1.0 });
          sfx('explosion', c, 1.1); sfx('impact', c.clone(), 'ice'); this.bellow(1.2); P.addShake(Math.max(0.2, 0.9 - this.playerDistH() * 0.025)); this.area(() => { if (hd(P.pos, c) < a.r && P.pos.y < 2.6) { this.hit(a.dmg, 'aoe', c.clone(), null); this.push(c, 9, 9); } }); return false;
        }
        const s = (a.t - a.t3) / 0.85; if (s < 1) { this.alt = lerp(-DEPTH, 0, ease(s * 2.2)) + 2.4 * Math.sin(clamp(s, 0, 1) * PI); this.kP = 16; Object.assign(T, { pitch: lerp(-0.85, 0.15, ease(s)), fl: 1, flx: 1.3, fly: lerp(-0.4, -2.1, s), flz: 3.1, hk: 1, hkx: 0.7 * (1 - s), jaw: 1 - s * 0.5, ear: 1, dr: 0 }); if (s < 0.5 && Math.random() < 0.8) FX().dust(this.partW(this.J.chest, U.rand(-1.5, 1.5), 0, U.rand(-2, 2)), UP, DUST, 3); return false; }
        if (!a.land) { a.land = a.t; this.alt = 0; this.air = false; this.A.fl = this.A.hk = 0; this.setFeet(); const c = this.pos.clone(); FX().dust(c, UP, DUST, 20); sfx('impact', c, 'stone'); P.addShake(Math.max(0.1, 0.4 - this.playerDistH() * 0.02)); }
        const q = a.t - a.land, z = 1 - ease(q / 0.6); this.kP = 14; Object.assign(T, { hy: -0.8 * z, pitch: 0.1 * z, ear: z }); if (q > 0.4) this.gazeAt(P.pos); return q > a.rec;
      }
      drop(dt) { this.altV = (this.altV || 0) - 30 * dt; this.alt += this.altV * dt; Object.assign(this.T, { fl: 1, fly: -2.1, hk: 1 }); if (this.alt <= 0) { this.alt = 0; this.altV = 0; this.air = false; if (this.world.tiles) this.solid(this.pos, 1.5); this.A.fl = this.A.hk = 0; this.setFeet(); FX().dust(this.pos.clone(), UP, DUST, 18); sfx('impact', this.pos.clone(), 'stone'); } else this.air = true; }

      // ---------------------------------------------------------------- the feet
      setFeet(only) { for (let i = 0; i < 4; i++) if (!only || only.includes(i)) { const f = this.F[i]; homeOf(f.p, i, this.pos, this.yaw); f.sw = false; f.up = 0; f.yaw = 0; f.w = this.yaw; } }
      stepFeet(dt) {
        const k = 1 - Math.exp(-16 * dt), vx = (this.pos.x - this._gx) / dt, vz = (this.pos.z - this._gz) / dt, w = clamp(U.wrapAngle(this.yaw - this._gy) / dt, -6, 6); this._gx = this.pos.x; this._gz = this.pos.z; this._gy = this.yaw;
        if (Math.hypot(vx, vz) > 60) { this.setFeet(); return; } this.gv.x += (vx - this.gv.x) * k; this.gv.z += (vz - this.gv.z) * k; this.gw += (w - this.gw) * k;
        const sp = Math.hypot(this.gv.x, this.gv.z) + Math.abs(this.gw) * 1.75, g = ease((sp - 6) / 4.5); this.gal = damp(this.gal, g, 8, dt); const G1 = this.gal, duty = lerp(0.62, 0.27, G1), stride = lerp(clamp(1.3 + sp * 0.55, 1.3, 3.5), clamp(sp * 0.56, 4, 9), G1), rate = sp / stride, mv = sp > 0.3; this.mvK = damp(this.mvK || 0, mv ? clamp(sp / 2.5, 0, 1) : 0, 8, dt); if (mv) this.ph = (this.ph + rate * dt) % 1;
        const OW = [0.25, 0.75, 0, 0.5], OG = [0.5, 0.62, 0, 0.12]; let upN = 0; for (const f of this.F) if (f.sw) upN++;
        for (let i = 0; i < 4; i++) {
          const f = this.F[i]; if (f.hold > 0) { f.hold -= dt; continue; } const p = (this.ph + lerp(OW[i], OG[i], G1)) % 1; if ((i < 2 ? this.A.fl : this.A.hk) > 0.5 || (i === this.swI && this.A.sw > 0.5) || this.A.lie > 0.5) { homeOf(f.p, i, this.pos, this.yaw); f.sw = false; f.up = 0; f.w = this.yaw; continue; }
          if (!f.sw) {
            const q = (p - duty) / (1 - duty); homeOf(T0, i, this.pos, this.yaw); const d = hd(T0, f.p);
            if (mv && q >= 0 && q < 0.25) { f.sw = true; f.free = false; f.u0 = q; f.u = 0; f.from.copy(f.p); f.w0 = f.w; upN++; } else if (mv ? d > lerp(1.3, 1.9, G1) && upN < 2 || d > 1.75 || this.J.legs[i].off > 0.02 && d > 0.5 : d > 0.32 && !upN || Math.abs(U.wrapAngle(this.yaw - f.w)) > 0.5 && !upN) { f.sw = true; f.free = true; f.u = 0; f.from.copy(f.p); f.w0 = f.w; upN++; }
          }
          if (f.sw) {
            if (f.free || !mv) { f.free = true; f.u += dt * (mv ? Math.max(3.2, rate / (1 - duty), sp * 0.5) : 2.6); } else { const q = p >= duty ? (p - duty) / (1 - duty) : 1; f.u = Math.max(f.u, (q - f.u0) / (1 - f.u0)); }
            const u = Math.min(1, f.u), left = mv ? Math.min(0.7, ((1 - u) * (1 - duty) + duty * 0.5) / rate) : 0; T1.set(this.pos.x + this.gv.x * left, 0, this.pos.z + this.gv.z * left); homeOf(T0, i, T1, this.yaw + this.gw * left); f.p.lerpVectors(f.from, T0, ease(u)); f.up = Math.sin(u * PI) * lerp(0.6, 1, G1); f.p.y = f.up * (i < 2 ? 0.55 : 0.45); f.w = f.w0 + U.wrapAngle(this.yaw - f.w0) * u;
            if (u >= 1) { f.sw = false; f.up = 0; f.p.y = 0; this.footfall(i, f); }
          }
          f.yaw = clamp(U.wrapAngle(f.w - this.yaw), -0.7, 0.7);
        }
      }
      footfall(i, f) { const P = Pl(), d = f.p.distanceTo(P.pos); if (this.state === 'intro') return; FX().dust(f.p.clone(), UP, DUST, this.gal > 0.5 ? 4 : 2); if (d < 34) { sfx('impact', f.p.clone(), 'stone'); if (i < 2) P.addShake(Math.max(0, (this.gal > 0.5 ? 0.2 : 0.1) - d * 0.006)); } }
      // ---------------------------------------------------------------- the body in motion
      animate(dt) {
        const T = this.T, A = this.A, J = this.J, k = this.kP, W = this.W; for (const n of KEYS) A[n] = damp(A[n], T[n], FAST[n] ? Math.max(11, k) : k, dt);
        J.root.position.set(this.pos.x, 0, this.pos.z); J.root.rotation.y = this.yaw; J.root.updateMatrixWorld(true);
        if (dt > 0) { if (this.air || this.alt < -0.05) { this._gx = this.pos.x; this._gz = this.pos.z; this._gy = this.yaw; this.gv.set(0, 0, 0); for (let i = 0; i < 4; i++) { homeOf(T0, i, this.pos, this.yaw); if (this.air) this.F[i].p.copy(T0); else this.F[i].p.lerp(T0, 1 - Math.exp(-9 * dt)); } } else this.stepFeet(dt); }
        // what its walk does to the trunk: it sinks and rolls from side to side, the shoulders working, the head low and swinging
        const m = (this.mvK || 0) * (1 - A.lie) * (1 - A.hk), q = this.ph * PI * 2; Object.assign(W, A); W.hy += m * (-0.1 + 0.07 * Math.cos(q * 2)); W.pitch += m * 0.02 * Math.sin(q * 2); W.roll += m * 0.065 * Math.sin(q); W.twist += m * 0.085 * Math.sin(q + 0.8); W.n1 += m * (0.08 + 0.05 * Math.sin(q * 2 + 0.7)); W.ny += m * 0.1 * Math.sin(q + 2.2);
        poseBody(J, W, this.F, this.alt, this.t, false, this.swI);
        for (let i = 0; i < 3; i++) {
          const s = this.slab[i], j = J.slab[i]; if (this.dead) s.m = ''; j.visible = !!s.m; if (!s.m) { j.position.set(0, UNDER, 3.6); continue; }
          // (between its paws, as they are this very frame)
          if (s.m === 'up') { J.legs[0].f.getWorldPosition(T0); J.legs[1].f.getWorldPosition(T1); T0.add(T1).multiplyScalar(0.5); this.fwd(T1); T0.addScaledVector(T1, s.ahead); T0.y += s.over; s.p.set(T0.x, lerp((this.pos.y || 0) - 1, T0.y, s.u), T0.z); }
          j.position.copy(J.root.worldToLocal(T0.copy(s.p))); j.rotation.set(s.rx, s.ry - this.yaw, s.rz);
        }
        // the curtains of hair: pendulums, thrown about by how what they hang from moves
        if (dt > 0) J.hang.forEach((j, i) => { const o = this.swayA[i], p = j.getWorldPosition(T0), l = (o.p = o.p || p.clone()), ax = clamp((p.x - l.x) / dt, -25, 25), az = clamp((p.z - l.z) / dt, -25, 25); l.copy(p); const K = 20 + i * 2, wd = Math.sin(this.t * 0.9 + i) * 0.05; o.vx += ((clamp(-ax * 0.05, -1.1, 1.1) + wd - o.x) * K - o.vx * 3) * dt; o.vz += ((clamp(-az * 0.05, -1.1, 1.1) - o.z) * K - o.vz * 3) * dt; o.x = clamp(o.x + o.vx * dt, -1.3, 1.3); o.z = clamp(o.z + o.vz * dt, -1.3, 1.3); DY.set(-o.x, 1, -o.z).normalize(); Q1.setFromUnitVectors(UP, DY); j.parent.getWorldQuaternion(Q2); j.quaternion.copy(Q2.invert()).multiply(Q1).multiply(Q2.setFromAxisAngle(UP, this.yaw)); });
        const lk = this.look; J.sig.position.set(lk.eye, lk.core, lk.burn); J.sig2.position.set(lk.mist, 0, 0);
      }
      updateHits() { this.readLooks(); super.updateHits(); }
      readLooks() {
        // one of a group wears the look of its place in it, here and on a guest's page alike, unless told otherwise
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && G.bosses.list && G.bosses.list.filter(Boolean).length > 1) { this._vI = this.mbI; this.variant = this.mbI % VARS.length; applyVariant(this.J, this.variant); }
        const J = this.J, M = J.M, now = performance.now() / 1000, dt = Math.min(0.1, now - (this._lt || now)); this._lt = now; const { x: eye, y: core, z: burn } = J.sig.position, mist = J.sig2.position.x, pu = 0.82 + 0.18 * Math.sin(now * (this.phase >= 3 ? 5.2 : 3.1));
        M.eye.emissiveIntensity = eye * 1.0; M.eyeG.opacity = eye * 0.2; M.core.emissiveIntensity = core * 1.9 * pu; M.halo.opacity = clamp(core - 0.1, 0, 2) * 0.17 * pu; M.burn.value = burn * 0.75 * pu;
        if (!this._off) { const L = this.light, s = Math.sin(this.root.rotation.y), c = Math.cos(this.root.rotation.y); J.coreAt.getWorldPosition(L.pos); L.pos.x += s * 1.2; L.pos.z += c * 1.2; L.pos.y = Math.max(0.8, L.pos.y + 0.2); L.intensity = core * 5.5 * pu / (G.LIGHT_K || 1) * (J.body.position.y < 0 ? 0 : 1); L.color.copy(M.core.emissive); }
        if (this.dead || !(dt > 0)) return; if (Math.random() < dt * (1.5 + mist * 8)) { const a = Math.random() * 6.28; G.fx.smoke(V(this.root.position.x + Math.cos(a) * 2.6, 0.3, this.root.position.z + Math.sin(a) * 2.6), 1, 1.5, DUST, 0.3, 2.0); }
        // (its breath in the cold)
        if (J.body.position.y > 0 && eye > 0.2 && Math.random() < dt * 2.2) G.fx.smoke(this.partW(J.head, 0, -0.2, 2.05), 1, 0.5, DUST, 0.5, 1.1);
      }
      extraDispose() { const L = this.world && this.world.lightSources, i = L ? L.indexOf(this.light) : -1; this.light.intensity = 0; if (i >= 0) L.splice(i, 1); }
      // ---------------------------------------------------------------- the fall
      // (a guest's copy is posed by the host's snapshots and falls on its own from here: the pose taken back from its joints)
      adoptPose() {
        const J = this.J, A = this.A; this.root.updateMatrixWorld(true); this.pos.set(this.root.position.x, 0, this.root.position.z); this.yaw = this.root.rotation.y; Object.assign(A, POSE, { hy: J.body.position.y - BY, hz: J.body.position.z, pitch: J.body.rotation.x, roll: J.body.rotation.z, twist: J.chest.rotation.y, n1: J.n1.rotation.x, n2: J.n2.rotation.x, hp: J.head.rotation.x, ny: J.n1.rotation.y * 2.2 });
        this.alt = A.hy > 1.4 ? A.hy - 0.3 : A.hy < -2.6 ? A.hy : 0; A.hy -= this.alt; J.legs.forEach((L, i) => { const f = this.F[i]; L.f.getWorldPosition(f.p); f.p.y = 0; f.sw = false; f.up = 0; f.w = this.yaw; }); this._gx = this.pos.x; this._gz = this.pos.z; this._gy = this.yaw; this.look = { eye: J.sig.position.x, core: J.sig.position.y, burn: J.sig.position.z, mist: 0 }; this._placed = 1; this.air = this.alt > 0;
      }
      kill() { const own = !this._kPose; super.kill(); if (!own) this.adoptPose(); else this.endAct(true); this.state = 'dead'; this.bellow(1.5); }
      updateDeath(dt) {
        const T = this.T, lk = this.look, P = Pl(), J = this.J; this.t += dt; this.kP = 5; Object.assign(T, POSE);
        if (this.alt > 0) { this.drop(dt); this.animate(dt); this.readLooks(); return false; } if (this.alt < 0) { this.alt = Math.min(0, this.alt + 14 * dt); if (this.alt === 0) this.setFeet(); this.animate(dt); this.readLooks(); return false; }
        // it rears once more, sways, and falls on its side; the light runs through all its ice, the snow closes over it, and the ice bursts
        const k = (this.deathT += dt), r = ease(k / 0.6) * (1 - ease((k - 1.25) / 0.4)), d = ease((k - 1.25) / 0.45), n = ease((k - 1.6) / 0.7), g = ease((k - 2.9) / 1.3); this.kP = 11; lk.eye = k < 2.6 ? 0.9 * (Math.random() < 0.8 ? 1 : 0.3) : Math.max(0, 0.8 - (k - 2.6) * 1.2); lk.core = 1 + g * 1.4 + 0.4 * Math.sin(k * 15) * (1 - g); lk.burn = 0.5 + 2.2 * g; lk.mist = k > 1.5 ? 1 : 0;
        if (r > 0.02 && d < 0.05) this.reared(r, { roll: 0.14 * Math.sin(k * 5), jaw: r, nr: 0.3 * Math.sin(k * 4) }); else Object.assign(T, { hy: -1.72 * d, roll: 0.42 * d, pitch: 0.03 * d, n1: lerp(0.3, 0.38, n), n2: lerp(0.1, 0.2, n), hp: lerp(0.3, -0.35, n), nr: 0.45 * n, ny: -0.3 * n, jaw: 0.5 * n + 0.1, fl: d, flx: 1.5, fly: -1.3, flz: 2.9, hk: d, hkx: 0.65, ear: 1, dr: 0.55 * ease((k - 2.8) / 1.4) });
        if (!this._d1 && k > 1.62) { this._d1 = 1; const c = this.pos.clone().setY(0); FX().dust(c, UP, DUST, 30); FX().debris(c.clone().setY(0.6), this.clod, 22, 0.35, 8); for (let i = 0; i < 5; i++) FX().smoke(c.clone().add(V(U.rand(-3, 3), 0.4, U.rand(-3, 3))), 4, 1.9, DUST, 0.8, 1.6); sfx('impact', c, 'stone'); sfx('rumble', 1.2, 1.2); P.addShake(Math.max(0.2, 0.9 - this.playerDistH() * 0.02)); }
        if (k > 2.9 && Math.random() < dt * (4 + g * 16)) { const p = this.partW(J.chest, U.rand(-1.3, 1.3), U.rand(0.6, 2.4), U.rand(-2, 2)); FX().sparks(p, null, 3, CHIP, 5); if (Math.random() < 0.3) sfx('impact', p, 'ice'); }
        this.animate(dt); this.readLooks(); this.root.updateMatrixWorld(true);
        if (k > 4.7) { const c = this.partW(J.chest, 0, 0.4, 0); FX().explosion(c.clone(), 7, 0xa8dcff); FX().debris(c, this.chip, 40, 0.5, 14); FX().debris(c.clone(), this.clod, 30, 0.45, 11); FX().iceBurst && FX().iceBurst(c.clone(), 60, 11, 3); for (let i = 0; i < 8; i++) FX().smoke(c.clone().add(V(U.rand(-3, 3), U.rand(-1, 1.5), U.rand(-3, 3))), 5, 2.4, DUST, 1.6, 2.2); sfx('explosion', c.clone(), 2.2); sfx('breakObj', c.clone(), 'ice'); sfx('bell'); P.addShake(Math.max(0.3, 1 - this.playerDistH() * 0.02)); this._off = 1; this.dispose(); BS.active = null; BS.defeated(this); return true; }
        return false;
      }
    }
    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn; onto: how high
    // a floor it gets to, ontoLow: its shock there: bosses.js)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'rake', wind: 1.05, r: 6.9, dmg: D.rake, max: 7.6, w: 2.4, rec: 0.7, onto: 2.4 },
      { k: 'slam', wind: 1.4, r: 3.3, dmg: D.slam, max: 9.5, w: 2.1, rec: 1.1, onto: 2.4, ontoLow: 1.6 },
      { k: 'shake', wind: 2.1, r: 5.6, dmg: D.shake, max: 5.6, w: 2.2, rec: 0.5, gap: 5, onto: 2.6 },
      { k: 'slide', wind: 1.4, wid: 5.6, dmg: D.slide, min: 8, max: 34, w: 2.2, rec: 0.5, gap: 6, onto: 2.4 },
      { k: 'icicle', wind: 1.0, r: 1.8, r2: 2.7, dmg: D.icicle, min: 4, w: 1.6, rec: 0.3, gap: 13, heavy: 1, onto: 99 },
      { k: 'spines', wind: 1.1, dmg: D.spines, min: 8, max: 30, w: 1.8, rec: 0.5, gap: 6, onto: 99 },
      { k: 'wave', wind: 1.15, wid: 15, dmg: D.wave, min: 6, max: 26, w: 1.9, rec: 0.8, gap: 7, phase: 2, onto: 1.6 },
      { k: 'burrow', wind: 0.95, r: 4.4, dmg: D.burrow, min: 6, w: 1.8, rec: 0.9, gap: 11, phase: 2, onto: 2.4 },
    ];
    BS.CLS[ID] = Hakuma;

    // ---------------------------------------------------------------- the hall: it lies there already under its drift, asleep
    const LG = G.LevelGen, lb = LG && LG.boss;
    if (lb && !lb._fbSnowpeak) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try {
          const ids = Array.isArray(bossId) ? bossId : [bossId]; if (w && ids.includes(ID)) { w.fbSnowpeak = true; hookIce(); }
          if (w && w.group && ids.includes(ID) && w.arenaCenter && !w.final && !w.abyssIds) { // (not in extra's last hall of falling tiles: bossabyss.js)
            const n = ids.length, sp = SPREAD[n] || [0]; w.fbSnowpeakProps = [];
            ids.forEach((id, i) => { if (id !== ID) return; const g = new THREE.Group(), J = buildBody(g); applyVariant(J, n > 1 ? i % VARS.length : 0); poseLying(J, w.arenaCenter.x + (sp[i] || 0), w.arenaCenter.z - 8, 0); w.group.add(g); w.fbSnowpeakProps.push(g); });
          }
        } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbSnowpeak = true;
    }
  }
  G.FBossSnowpeak = { NUM, VARS, POSE, LIE, geo, buildBody, applyVariant, poseBody, poseLying, tick, stands, bankSegs };
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
