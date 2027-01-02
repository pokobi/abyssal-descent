'use strict';
// The guardian of the unfinished tower (highrise), 現場監督 (THE FOREMAN): a demolition machine that goes on working with nobody in its cab. Two
// tracks, a house that slews on them, and two arms: a long boom with a wrecking ball on a chain, a short one with a shear.
//  - The ball's arm is a part of its own. Broken, its stick and the ball come off, the hydraulics fail and it stands still with the doors of its
//    engine hanging open; from then on it fights with the shear, and with a girder it pulls out of the floor. It can be beaten without that.
//  - The engine behind the two doors on its front is the weak spot whenever they are open: stunned, and while it blows its heat off after the
//    great moves. At two thirds of its health the hood behind is gone, at one third the doors are too.
//  - Every piece is a node right under the root, set each frame (poseBody), so only places and turns go to the guests. How hot it burns and what
//    its lamps do rides on the places of two hidden joints (sig, sig2), read back on both sides (readLooks). The tracks' shoes run by how the
//    root has moved, worked out on each page.
(function () {
  const ID = 'fb_highrise', FIELD = 'highrise';
  const DEF = {
    id: ID, name: '現場監督', title: 'THE FOREMAN', icon: '🏗️', field: true,
    desc: '無人のまま動き続ける解体作業機。命じた会社はもう無い。積み上げた階を自分で崩しまた次の階へ登っていく。',
    mech: ['正面の機関部は扉が開いている間だけ弱点（+100%）', '鉄球の腕を壊すと停止し機関部が開く', '頭の高さの鉄球はしゃがんで回避', '鉄骨の薙ぎ払いと広がる衝撃はジャンプで回避', '大回しは赤い帯の外へ', '突進は線から横へ避けて壁にぶつける', 'HP1/3で機関部の扉が外れる'],
  };
  if (G.BOSSES && !G.BOSSES.some((b) => b.id === ID)) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
  if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['earth', 'volt'];
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {})[FIELD] = ID; } // (its field's guardian, every time: runplan.js R.fixedBoss)
  // ---- the numbers, in one place (base health and blows at the middle tier's measure: R.TIER_POW.halls = 4550 / 23)
  const NUM = {
    hp: 4550,
    armHp: 0.13, armLeak: 0.5,     // the ball's arm: its own health, a share of the guardian's; what a shot on it also takes from the guardian
    stun: 5.0, crash: 3.0,         // how long it stands still: its arm broken; run into a wall
    dmg: { swing: 29, drop: 33, ring: 17, spin: 29, charge: 32, pivot: 27, shear: 25, hurl: 25, stamp: 20, beam: 28, chop: 33 },
    mul: { core: 2.0, bare: 1.5, arm: 1.0, stun: 1.15, track: 0.8 },
    speed: 3.3, turn: 1.9, range: 9, radius: 2.9,
    cd: [1.5, 1.2, 1.0],
    p2: 2 / 3, p3: 1 / 3,
  };
  // ---- the three looks (a group of two or three in the extra wears them: setVariant): the paint / the second colour / the fire / the lamps
  const VARS = [
    { paint: [0.93, 0.6, 0.13], two: [0.4, 0.41, 0.42], hot: 0xff7a22, lamp: 0xffb45a },   // a worn site yellow
    { paint: [0.27, 0.6, 0.67], two: [0.74, 0.72, 0.66], hot: 0x62d8ff, lamp: 0xbfefff },   // blue-green, a gas-blue fire
    { paint: [0.72, 0.15, 0.1], two: [0.16, 0.15, 0.15], hot: 0xff3a26, lamp: 0xff5038 },  // dark red, sooted
  ];
  const COL = { phys: 0xff5030, duck: 0xffb020 };
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] }; // (where a group stands, multiboss.js)

  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const PI = Math.PI, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, k) => a + (b - a) * k;
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const HB = () => G.enemies._.HB;
  let SEEDN = 7; const rnd = (a, b) => { SEEDN = (SEEDN * 16807) % 2147483647; return a + (b - a) * SEEDN / 2147483647; };

  // ================================================================ the shapes (made once, kept): each piece { surface: geometry }, metres
  // An arm's pieces hang from their joint down -y, their back (the upper side as it reaches out) +z
  const L1 = 5.4, L2 = 4.4, S1 = 2.9, S2 = 2.6, S3 = 1.75, CHL = 3.1, CHG = 1.85, BR = 1.05, BEAM = 5.4, DECK = 1.95;
  const TRX = 2.05, TRS = 2.3, TRR = 0.72, TRN = 36; // (a track: its middle, half the way between its wheels, their radius, its shoes)
  const PNT = [1, 1, 1], STEEL = [0.5, 0.5, 0.5], DARK = [0.2, 0.2, 0.205], RUST = [0.46, 0.3, 0.2], BLACK = [0.09, 0.09, 0.095], BRIGHT = [0.78, 0.79, 0.8], CONC = [0.62, 0.61, 0.58], TWO = [1, 1, 1]; // (TWO: in the second colour)
  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const { paint, xf, cmerge, fbm, vn } = HB(), Gm = {}, X = G.GFX; SEEDN = 7;
    // a colour that is never even (j how much, f how fine); worn at the edges that are rounded off, dusty where it looks up, grimed below
    const tone = (c, j, f) => { const J = j ?? 0.3, F = f ?? 2, s = rnd(0, 50), k0 = 1 + rnd(-J, J) * 0.3; return (x, y, z, nx, ny, nz, o) => { const k = k0 * (1 - J * 0.5 + J * vn(x * F + s, y * F, z * F)) * (0.88 + 0.12 * ny); o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; }; };
    const coatC = (c, lo) => { const s = rnd(0, 50); return (x, y, z, nx, ny, nz, o) => { const m = Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz)), n = fbm(x * 1.3 + s, y * 1.3, z * 1.3), e = m < 0.93 ? clamp(vn(x * 5 + s, y * 5, z * 5) * 1.5 - 0.25, 0, 1) : 0, g = clamp(((lo ?? 2.6) - y) * 0.16, 0, 0.3); const k = (0.86 + 0.26 * n) * (1 - g); o[0] = lerp(c[0] * k, 0.5, e * 0.7); o[1] = lerp(c[1] * k, 0.44, e * 0.7); o[2] = lerp(c[2] * k, 0.42, e * 0.7); if (ny > 0.8) { const d = 0.28 * clamp(n * 1.6 - 0.3, 0, 1); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], 0.72, d); } }; };
    const kit = () => { const L = {}; return { add(k, g) { (L[k] || (L[k] = [])).push(g); return g; }, end() { const o = {}; for (const k in L) o[k] = cmerge(L[k]); return o; } }; };
    const rb = (w, h, d, r) => X.makeCbox(w, h, d, r ?? Math.min(0.05, Math.min(w, h, d) * 0.3)), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const cyl = (a, b, h, n, open) => new THREE.CylinderGeometry(a, b, h, n || 12, 1, !!open);
    const rod = (a, b, r, n, r2) => X.Geo.rod(a, b, r, n || 6, r2);
    const tube = (pts, r, n, m) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => V(...q))), n || 10, r, m || 6);
    // helpers that add: P a painted box, D a dark steel one, B a bolt's head along an axis, C a round along x / y / z
    const P = (K, w, h, d, x, y, z, rot, c, k, r) => K.add(k || (c === TWO ? 'pn2' : 'pnt'), paint(xf(rb(w, h, d, r), [x, y, z], rot), coatC(c === TWO ? PNT : c || PNT), 0.7));
    const D = (K, w, h, d, x, y, z, rot, c, k) => K.add(k || 'stl', paint(xf(rb(w, h, d), [x, y, z], rot), tone(c || STEEL), 1));
    const RO = { x: [0, 0, PI / 2], y: [0, 0, 0], z: [PI / 2, 0, 0] };
    const C = (K, r0, r1, h, x, y, z, ax, c, k, n) => K.add(k || 'stl', paint(xf(cyl(r0, r1, h, n || 14), [x, y, z], RO[ax || 'y']), tone(c || STEEL), 1));
    const B = (K, x, y, z, ax, s) => K.add('stl', paint(xf(cyl(s || 0.045, s || 0.045, 0.05, 6), [x, y, z], RO[ax || 'z']), tone(STEEL, 0.5), 1));
    const hose = (K, pts, r, n) => K.add('rub', paint(tube(pts, r || 0.04, n || 12, 6), tone(BLACK, 0.3), 2));
    // a plate cut to an outline in (z, y), w thick across x about x0
    const plate = (pts, w, x0, bev) => { const sh = new THREE.Shape(pts.map((q) => new THREE.Vector2(-q[0], q[1]))), g = new THREE.ExtrudeGeometry(sh, bev ? { depth: w - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1, steps: 1 } : { depth: w, bevelEnabled: false }); g.translate(0, 0, bev || 0); g.rotateY(PI / 2); g.translate(x0 - w / 2, 0, 0); return g; };
    // a wall of slats: w wide, h high in the xy plane at z, facing +z
    const slats = (K, x, y, z, w, h, n, ry, k, c) => { const q = kit(), fr = 0.07; for (const s of [-1, 1]) { P(q, fr, h, 0.1, s * (w / 2 - fr / 2), 0, 0, null, c, k); P(q, w, fr, 0.1, 0, s * (h / 2 - fr / 2), 0, null, c, k); } for (let i = 0; i < n; i++) q.add(k || 'pnt', paint(xf(box(w - fr * 2, h / n * 0.78, 0.025), [0, -h / 2 + fr + (h - fr * 2) * (i + 0.5) / n, 0], [0.62, 0, 0]), coatC(c || PNT), 0.7)); const e = q.end(); for (const a in e) K.add(a, xf(e[a], [x, y, z], [0, ry || 0, 0])); };

    // ---------------------------------------------------------------- the undercarriage: two track frames and what joins them
    { const K = kit();
      for (const s of [-1, 1]) { const x = s * TRX;
        K.add('pnt', paint(plate([[-2.2, 0.56], [2.2, 0.56], [2.45, 0.8], [2.2, 1.06], [1.1, 1.14], [-1.1, 1.14], [-2.2, 1.06], [-2.45, 0.8]], 0.46, x, 0.04), coatC(PNT, 3.4), 0.7));
        D(K, 0.5, 0.3, 3.0, x, 0.55, 0, null, DARK); for (let i = 0; i < 7; i++) { const z = -1.7 + i * 0.567; C(K, 0.17, 0.17, 0.66, x, 0.27, z, 'x', DARK); C(K, 0.1, 0.1, 0.78, x, 0.27, z, 'x', STEEL, 'stl', 8); D(K, 0.56, 0.16, 0.16, x, 0.42, z, null, RUST); } for (const z of [-0.95, 0.95]) { C(K, 0.12, 0.12, 0.62, x, 1.28, z, 'x', DARK); D(K, 0.12, 0.3, 0.12, x, 1.15, z); }
        // the outer face of the frame: ribs, bolts, a drive's cover behind
        for (let i = 0; i < 4; i++) P(K, 0.05, 0.42, 0.09, x + s * 0.25, 0.84, -1.3 + i * 0.87); for (let i = 0; i < 9; i++) B(K, x + s * 0.24, 0.63, -1.8 + i * 0.45, 'x'); C(K, 0.36, 0.42, 0.24, x + s * 0.6, 0.8, -TRS, 'x', DARK, 'stl', 16); for (let i = 0; i < 8; i++) B(K, x + s * 0.73, 0.8 + 0.28 * Math.sin(i * 0.785), -TRS + 0.28 * Math.cos(i * 0.785), 'x'); C(K, 0.16, 0.2, 0.14, x + s * 0.62, 0.8, TRS, 'x', STEEL);
        // a guard over each end, a step on the side
        P(K, 1.24, 0.07, 1.0, x, 1.66, -2.4, [0.16, 0, 0]); P(K, 1.24, 0.07, 0.9, x, 1.66, 2.45, [-0.16, 0, 0]); D(K, 0.1, 0.05, 0.9, x + s * 0.62, 1.2, 0.2, null, STEEL); D(K, 0.34, 0.05, 0.9, x + s * 0.45, 1.2, 0.2, null, STEEL, 'grt'); }
      // the legs of the cross frame, the race the house turns on, the swivel's hoses
      for (const s of [-1, 1]) for (const q of [-1, 1]) { const g = rb(1.75, 0.5, 0.72, 0.06); K.add('pnt', paint(xf(g, [s * 1.1, 0.95, q * 0.95], [0, s * q * 0.5, s * -0.12]), coatC(PNT, 3.2), 0.7)); } P(K, 1.9, 0.62, 1.9, 0, 1.05, 0, null, null, null, 0.1);
      C(K, 1.42, 1.5, 0.3, 0, 1.52, 0, 'y', DARK, 'stl', 32); C(K, 1.3, 1.3, 0.34, 0, 1.74, 0, 'y', STEEL, 'stl', 32); for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; B(K, Math.cos(a) * 1.44, 1.69, Math.sin(a) * 1.44, 'y', 0.05); D(K, 0.1, 0.14, 0.09, Math.cos(a + 0.13) * 1.33, 1.8, Math.sin(a + 0.13) * 1.33, [0, -a - 0.13, 0], STEEL); }
      for (const s of [-1, 1]) hose(K, [[s * 0.3, 0.8, -0.9], [s * 0.9, 0.62, -1.5], [s * 1.5, 0.72, -2.0], [s * 1.8, 0.8, -2.2]], 0.05);
      // the housings of the four jacks, fore and aft between the tracks, and the beams that carry them
      for (const q of [-1, 1]) { P(K, 0.7, 0.42, 1.9, 0, 1.0, q * 1.75, null, null, null, 0.06); P(K, 2.3, 0.46, 0.46, 0, 1.02, q * 2.75, null, null, null, 0.06); for (const s of [-1, 1]) { K.add('pnt', paint(xf(cyl(0.3, 0.3, 1.15, 12), [s * 0.98, 1.1, q * 2.95]), coatC(PNT, 2), 0.7)); C(K, 0.34, 0.34, 0.1, s * 0.98, 1.66, q * 2.95, 'y', DARK); C(K, 0.34, 0.34, 0.1, s * 0.98, 0.56, q * 2.95, 'y', DARK); hose(K, [[s * 0.98, 1.55, q * 2.7], [s * 0.7, 1.75, q * 2.4], [s * 0.3, 1.4, q * 2.0]], 0.035, 8); } }
      // a blade of a bumper before it, scarred: what it pushes with
      P(K, 2.9, 0.62, 0.14, 0, 0.72, 3.3, [0.1, 0, 0], [0.55, 0.53, 0.5], null, 0.04); for (let i = 0; i < 5; i++) D(K, 0.3, 0.2, 0.1, -1.2 + i * 0.6, 0.42, 3.36, [0.3, 0, 0], STEEL); Gm.trk = K.end(); }
    // a track's wheel: the toothed one behind, the plain one before; its axle along x
    { const mk = (teeth) => { const K = kit(); C(K, TRR - 0.13, TRR - 0.13, 0.34, 0, 0, 0, 'x', DARK, 'stl', 20); C(K, TRR - 0.05, TRR - 0.05, 0.14, 0, 0, 0, 'x', STEEL, 'stl', 20); C(K, 0.24, 0.24, 0.9, 0, 0, 0, 'x', STEEL, 'stl', 12); for (let i = 0; i < (teeth ? 12 : 6); i++) { const a = i / (teeth ? 12 : 6) * PI * 2; if (teeth) D(K, 0.16, 0.16, 0.13, 0, Math.cos(a) * (TRR - 0.02), Math.sin(a) * (TRR - 0.02), [a, 0, 0]); D(K, 0.37, 0.34, 0.08, 0, Math.cos(a) * 0.38, Math.sin(a) * 0.38, [a, 0, 0], RUST); } for (let i = 0; i < 6; i++) { const a = i * 1.047; for (const s of [-1, 1]) B(K, s * 0.45, Math.cos(a) * 0.15, Math.sin(a) * 0.15, 'x', 0.035); } return K.end(); }; Gm.whR = mk(true); Gm.whF = mk(false); }
    // one shoe of a track (its length along z, its outside down): a plate, its grouser, two guides
    { const L = []; const t = tone([0.34, 0.33, 0.32], 0.4, 6); const a = (g) => L.push(paint(g, t, 1)); a(box(1.1, 0.05, 0.345)); a(xf(box(1.1, 0.07, 0.05), [0, -0.055, -0.09])); a(xf(box(1.1, 0.05, 0.04), [0, -0.045, 0.1])); for (const s of [-1, 1]) a(xf(box(0.06, 0.1, 0.16), [s * 0.2, 0.07, 0])); Gm.shoe = cmerge(L); }
    // a jack's leg: the bright ram, its foot (the origin: where it comes out, its foot 1.9 below)
    { const K = kit(); K.add('chr', paint(xf(cyl(0.17, 0.17, 1.9, 12), [0, -0.9, 0]), tone(BRIGHT, 0.15), 1)); C(K, 0.24, 0.24, 0.16, 0, -1.72, 0, 'y', DARK); C(K, 0.46, 0.52, 0.12, 0, -1.86, 0, 'y', STEEL, 'stl', 14); for (let i = 0; i < 4; i++) D(K, 0.05, 0.2, 0.3, Math.cos(i * 1.57) * 0.28, -1.74, Math.sin(i * 1.57) * 0.28, [0, -i * 1.57 + PI / 2, 0], DARK); Gm.jack = K.end(); }

    // ---------------------------------------------------------------- the house (its origin on the race: the floor of it at 0)
    { const K = kit();
      P(K, 4.7, 0.42, 5.3, 0, 0.16, -0.55, null, null, null, 0.08); D(K, 4.9, 0.1, 5.5, 0, 0.42, -0.55, null, DARK, 'plt'); for (const s of [-1, 1]) { for (let i = 0; i < 8; i++) B(K, s * 2.36, 0.16, -2.8 + i * 0.64, 'x'); P(K, 0.12, 0.28, 2.6, s * 2.42, -0.02, -0.9); } for (let i = 0; i < 7; i++) B(K, -1.8 + i * 0.6, 0.16, 2.12, 'z');
      // the engine's room in front: cheeks, a sill, a lintel, black inside
      for (const s of [-1, 1]) { P(K, 0.3, 2.1, 1.7, s * 1.2, 1.48, 1.25, null, null, null, 0.06); for (let i = 0; i < 5; i++) B(K, s * 1.2, 0.65 + i * 0.42, 2.11, 'z', 0.05); D(K, 0.1, 1.7, 0.12, s * 1.03, 1.5, 2.06, null, DARK); } P(K, 2.7, 0.26, 0.5, 0, 0.55, 1.95, null, TWO); P(K, 2.72, 0.34, 1.9, 0, 2.66, 1.2, null, null, null, 0.08); K.add('rub', paint(xf(box(2.1, 1.9, 0.06), [0, 1.5, 0.55]), tone([0.04, 0.04, 0.04]), 1)); for (const s of [-1, 1]) K.add('rub', paint(xf(box(0.04, 1.9, 1.5), [s * 1.04, 1.5, 1.3]), tone([0.06, 0.05, 0.05]), 1));
      for (const s of [-1, 1]) { hose(K, [[s * 0.9, 0.7, 1.75], [s * 0.78, 1.3, 1.95], [s * 0.86, 1.9, 1.8], [s * 0.7, 2.4, 1.5]], 0.05); hose(K, [[s * 0.7, 0.62, 1.7], [s * 0.55, 0.9, 1.9], [s * 0.2, 0.72, 1.95], [s * -0.3, 0.8, 1.85]], 0.04); }
      // the tower the boom stands in: two cheeks, their ribs, the pin's bosses
      for (const s of [-1, 1]) { K.add('pnt', paint(plate([[1.3, 2.8], [0.85, 3.45], [0.2, 3.5], [-0.5, 2.8]], 0.14, s * 0.68, 0.02), coatC(PNT), 0.7)); P(K, 0.3, 0.12, 2.0, s * 0.78, 2.86, 0.4); } C(K, 1.02, 1.1, 0.16, 0, 2.86, 0.3, 'y', DARK, 'stl', 24);
      // the cab, on its left: posts, a caged front, black panes, a seat with no one in it, one lamp
      { const x = 1.9, z = 1.35, w = 1.18, d = 1.75, y0 = 0.5, h = 2.2, y1 = y0 + h; P(K, w, 0.6, d, x, y0 + 0.3, z, null, null, null, 0.05); P(K, w + 0.16, 0.16, d + 0.25, x, y1 + 0.06, z, null, null, null, 0.06); for (const sx of [-1, 1]) for (const sz of [-1, 1]) P(K, 0.11, h - 0.5, 0.12, x + sx * (w / 2 - 0.06), y0 + 0.5 + (h - 0.5) / 2, z + sz * (d / 2 - 0.06)); P(K, 0.09, h - 0.6, 0.1, x + w / 2 - 0.05, y0 + 1.3, z - 0.1);
        const gl = (g) => K.add('gls', paint(g, tone([0.5, 0.55, 0.58], 0.3, 4), 1)); gl(xf(box(w - 0.2, 1.5, 0.03), [x, y0 + 1.36, z + d / 2 - 0.05])); for (const sx of [-1, 1]) gl(xf(box(0.03, 1.5, d - 0.2), [x + sx * (w / 2 - 0.04), y0 + 1.36, z])); gl(xf(box(w - 0.2, 1.3, 0.03), [x, y0 + 1.4, z - d / 2 + 0.05]));
        for (let i = 0; i < 6; i++) K.add('stl', paint(rod([x - w / 2 + 0.06 + i * 0.212, y0 + 0.55, z + d / 2 + 0.09], [x - w / 2 + 0.06 + i * 0.212, y1, z + d / 2 + 0.12], 0.022, 5), tone(DARK), 1)); for (const y of [0.95, 1.55, 2.05]) K.add('stl', paint(rod([x - w / 2, y0 + y, z + d / 2 + 0.11], [x + w / 2, y0 + y, z + d / 2 + 0.11], 0.026, 5), tone(DARK), 1));
        for (let i = 0; i < 5; i++) K.add('stl', paint(rod([x - w / 2 + 0.1 + i * 0.25, y1 + 0.3, z - d / 2], [x - w / 2 + 0.1 + i * 0.25, y1 + 0.3, z + d / 2 + 0.1], 0.03, 5), tone(DARK), 1)); for (const q of [-1, 0, 1]) { K.add('stl', paint(rod([x - w / 2, y1 + 0.3, z + q * 0.85], [x + w / 2, y1 + 0.3, z + q * 0.85], 0.03, 5), tone(DARK), 1)); for (const s of [-1, 1]) K.add('stl', paint(rod([x + s * w / 2, y1, z + q * 0.85], [x + s * w / 2, y1 + 0.3, z + q * 0.85], 0.03, 5), tone(DARK), 1)); }
        K.add('rub', paint(xf(rb(0.5, 0.14, 0.5), [x, y0 + 0.75, z - 0.2]), tone([0.13, 0.12, 0.11]), 1)); K.add('rub', paint(xf(rb(0.5, 0.8, 0.13), [x, y0 + 1.2, z - 0.48], [-0.12, 0, 0.05]), tone([0.13, 0.12, 0.11]), 1)); for (const s of [-1, 1]) K.add('stl', paint(rod([x + s * 0.3, y0 + 0.7, z + 0.2], [x + s * 0.28, y0 + 1.1, z + 0.3], 0.02, 5), tone(DARK), 1));
        for (let i = 0; i < 3; i++) D(K, 0.3, 0.04, 0.1, 2.62, 0.2 + i * 0.4 - 0.7, 1.2); for (const s of [-1, 1]) K.add('stl', paint(tube([[2.56, 0.5, 1.2 + s * 0.35 - 1.1], [2.68, 0.8, 1.2 + s * 0.35 - 1.1], [2.68, 1.8, 1.2 + s * 0.35 - 1.1], [2.5, 2.1, 1.2 + s * 0.35 - 1.1]], 0.025, 8, 5), tone(PNT), 1));
        K.add('lmp', paint(xf(rb(0.34, 0.1, 0.16), [x, y1 - 0.14, z + 0.35]), tone([1, 1, 1], 0.05), 1)); K.add('lmp', paint(xf(rb(0.5, 0.22, 0.04), [x, y0 + 0.86, z + 0.52], [-0.5, 0, 0]), tone([0.35, 0.4, 0.3], 0.5, 9), 1)); }
      // on its right: the tank of its oil, the shear's shoulder, a walk with a rail
      P(K, 1.0, 0.95, 1.4, -1.95, 0.95, -0.15, null, TWO, null, 0.08); C(K, 0.12, 0.12, 0.1, -1.8, 1.46, 0.2, 'y', DARK); P(K, 0.95, 1.25, 0.8, -2.0, 1.1, 1.5, null, null, null, 0.08); for (const s of [-1, 1]) K.add('pnt', paint(plate([[1.35, 0.7], [2.15, 1.05], [2.15, 1.7], [1.2, 1.75]], 0.13, -2.05 + s * 0.38, 0.02), coatC(PNT), 0.7)); for (let i = 0; i < 4; i++) B(K, -2.49, 0.75 + i * 0.25, 1.35, 'x'); for (let i = 0; i < 4; i++) hose(K, [[-1.7 - i * 0.12, 1.4, 0.4], [-1.65 - i * 0.12, 1.95 + i * 0.05, 0.9], [-1.75 - i * 0.12, 2.0, 1.4], [-1.9 - i * 0.07, 1.5, 1.9]], 0.035);
      // behind: what the hood covers - the block, its pipes, glowing where the hood is gone - and the weight that balances it all
      P(K, 4.3, 0.5, 2.3, 0, 0.7, -1.95, null, TWO); D(K, 2.5, 0.9, 1.3, 0, 1.3, -1.9, null, DARK); for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) { K.add('hot', paint(tube([[s * 0.5, 1.72, -1.4 - i * 0.33], [s * 0.95, 1.95, -1.4 - i * 0.33], [s * 1.35, 1.55, -1.45 - i * 0.3], [s * 1.45, 1.1, -1.8]], 0.085, 9, 6), (x, y, z, a, b, c, o) => { const k = 0.35 + 0.65 * vn(x * 4, y * 4, z * 4); o[0] = o[1] = o[2] = k; }, 1)); D(K, 0.3, 0.26, 0.24, s * 0.35, 1.84, -1.4 - i * 0.33, null, STEEL); } C(K, 0.28, 0.28, 1.2, s * 1.7, 1.25, -2.0, 'z', RUST, 'stl', 12); }
      K.add('pn2', paint(xf(rb(4.75, 1.75, 0.95, 0.16), [0, 1.0, -3.3]), coatC(PNT, 2), 0.6)); P(K, 4.3, 0.5, 0.5, 0, 2.05, -3.35, null, TWO, null, 0.12); for (const s of [-1, 1]) { P(K, 0.5, 1.4, 0.1, s * 1.75, 1.0, -3.8, null, [1, 1, 1]); K.add('lmp', paint(xf(rb(0.36, 0.16, 0.06), [s * 1.7, 1.6, -3.84]), tone([0.8, 0.2, 0.15], 0.1), 1)); D(K, 0.18, 0.3, 0.3, s * 0.8, 2.35, -3.35, null, DARK); } for (let i = 0; i < 6; i++) B(K, -1.1 + i * 0.44, 0.45, -3.79, 'z', 0.07);
      // two exhausts, scorched, their flaps
      for (const s of [-1, 1]) { C(K, 0.15, 0.17, 2.0, s * 0.75, 2.7, -2.75, 'y', RUST, 'stl', 12); C(K, 0.23, 0.23, 1.0, s * 0.75, 2.4, -2.75, 'y', DARK, 'grt', 12); K.add('stl', paint(xf(cyl(0.17, 0.15, 0.3, 12, true), [s * 0.75, 3.75, -2.83], [-0.4, 0, 0]), tone(BLACK), 1)); K.add('stl', paint(xf(cyl(0.18, 0.18, 0.03, 12), [s * 0.75, 3.95, -2.9], [-0.9, 0, 0]), tone(RUST), 1)); }
      // rails, floodlights on a bar over the front, hooks with chain, a crate of tools
      for (const s of [-1, 1]) { K.add('pnt', paint(tube([[s * 2.3, 0.45, -0.9], [s * 2.34, 1.35, -0.9], [s * 2.34, 1.4, -1.9], [s * 2.34, 1.4, -2.9], [s * 2.3, 0.6, -2.95]], 0.035, 16, 6), coatC(PNT), 1)); K.add('pnt', paint(rod([s * 2.33, 0.95, -0.9], [s * 2.33, 0.95, -2.9], 0.028, 6), coatC(PNT), 1)); }
      D(K, 2.5, 0.09, 0.09, 0, 2.95, 2.12, null, DARK); for (const q of [-1.05, -0.45, 0.45, 1.05]) { K.add('stl', paint(xf(cyl(0.17, 0.11, 0.2, 12), [q, 3.1, 2.16], [PI / 2 + 0.18, 0, 0]), tone(DARK), 1)); K.add('lmp', paint(xf(new THREE.CircleGeometry(0.15, 14), [q, 3.08, 2.27], [0.18, 0, 0]), (x, y, z, a, b, c, o) => { o[0] = o[1] = o[2] = 1.0; }, 1)); D(K, 0.05, 0.2, 0.05, q, 2.98, 2.1); }
      P(K, 0.7, 0.45, 0.5, -1.0, 2.05, -0.55, [0, 0.1, 0], [0.55, 0.2, 0.14]); for (let c = 0; c < 2; c++) for (let i = 0; i < 9; i++) { const u = i / 8, g = new THREE.TorusGeometry(0.07, 0.02, 5, 9); g.scale(0.7, 1, 1); K.add('stl', paint(xf(g, [-2.44, 0.52 - Math.sin(u * PI) * 0.42, -1.1 - u * 0.9 - c], [0, i % 2 ? PI / 2 : 0, 0]), tone(RUST), 1)); }
      C(K, 0.1, 0.13, 0.12, 2.25, 2.86, 0.6, 'y', DARK); Gm.hou = K.end(); }
    // the hood behind, three panels of slats and a lid (gone from its second form on)
    { const K = kit(); P(K, 4.3, 0.12, 2.3, 0, 1.0, 0, [0, 0, 0], null, null, 0.05); for (const s of [-1, 1]) { slats(K, s * 2.1, 0.1, 0.55, 1.1, 1.65, 9, s * PI / 2); slats(K, s * 2.1, 0.1, -0.55, 1.1, 1.65, 9, s * PI / 2); for (const q of [-1.1, 0, 1.1]) P(K, 0.14, 1.75, 0.12, s * 2.1, 0.1, q); P(K, 1.0, 0.07, 1.6, s * 1.1, 1.1, 0); for (let i = 0; i < 4; i++) B(K, s * 2.05, 1.07, -0.9 + i * 0.6, 'y'); D(K, 0.3, 0.06, 0.06, s * 1.1, 1.17, 0.5); } slats(K, 0, 0.1, 1.1, 4.1, 1.65, 9, 0); Gm.hood = K.end(); }
    // the two doors before the engine (s: 1 the one on its left), hung at the origin, 1.02 wide toward the middle; slats the fire shows through
    for (const s of [1, -1]) { const K = kit(); slats(K, -s * 0.51, 0, 0, 1.0, 1.84, 7, 0); P(K, 0.16, 1.84, 0.07, -s * 0.51, 0, 0.06, null, TWO); for (const y of [-0.65, 0.65]) { D(K, 0.5, 0.1, 0.05, -s * 0.26, y, 0.09, null, DARK); C(K, 0.07, 0.07, 0.3, 0, y, 0.02, 'y', STEEL, 'stl', 8); } D(K, 0.08, 0.5, 0.1, -s * 0.9, 0, 0.11, null, DARK); for (const y of [-0.8, 0.8]) for (const x of [0.15, 0.87]) B(K, -s * x, y, 0.07, 'z'); Gm['door' + s] = K.end(); }
    // the engine: a drum of fire in a cage of pipes, two flywheels, rods (its middle the origin, its front +z)
    { const K = kit(); const hot = (x, y, z, a, b, c, o) => { const k = 0.45 + 0.75 * fbm(x * 3.4, y * 3.4, z * 3.4); o[0] = o[1] = o[2] = clamp(k * 1.25 - 0.1, 0.15, 1.3); }; K.add('hot', paint(xf(new THREE.SphereGeometry(0.58, 20, 14), [0, 0, 0], null, [1, 1, 0.75]), hot, 1)); K.add('hot', paint(xf(cyl(0.3, 0.3, 1.9, 16), [0, 0, -0.2], [0, 0, PI / 2]), hot, 1)); for (let i = 0; i < 7; i++) { const a = i / 7 * PI - PI / 2; K.add('stl', paint(tube([[-0.72, Math.sin(a) * 0.3, 0], [-0.35, Math.sin(a) * 0.62, 0.12 + Math.cos(a) * 0.4], [0.35, Math.sin(a) * 0.62, 0.12 + Math.cos(a) * 0.4], [0.72, Math.sin(a) * 0.3, 0]], 0.035, 10, 5), tone(DARK), 1)); } for (const s of [-1, 1]) { C(K, 0.5, 0.5, 0.12, s * 0.8, 0, -0.1, 'x', DARK, 'stl', 18); for (let i = 0; i < 6; i++) B(K, s * 0.72, Math.sin(i * 1.05) * 0.38, -0.1 + Math.cos(i * 1.05) * 0.38, 'x', 0.05); } Gm.core = K.end(); }
    { const K = kit(); K.add('lmp', paint(xf(cyl(0.085, 0.1, 0.2, 10), [0, 0.1, 0]), tone([1, 0.75, 0.3], 0.1), 1)); D(K, 0.2, 0.04, 0.2, 0, 0, 0, null, DARK); D(K, 0.02, 0.18, 0.12, 0, 0.1, 0.06, null, BRIGHT); Gm.beac = K.end(); }

    // ---------------------------------------------------------------- the ball's arm
    // the boom's foot: a fork that turns on the tower; before it the lugs its rams stand on
    { const K = kit(); C(K, 0.92, 0.98, 0.18, 0, -0.5, 0, 'y', STEEL, 'stl', 24); for (const s of [-1, 1]) { K.add('pnt', paint(plate([[-0.45, -0.45], [1.2, -0.45], [1.3, -0.25], [0.35, 0.3], [-0.3, 0.3]], 0.13, s * 0.48, 0.02), coatC(PNT), 0.7)); C(K, 0.24, 0.24, 0.1, s * 0.58, 0, 0, 'x', STEEL); C(K, 0.1, 0.1, 0.12, s * 0.6, 0, 0, 'x', BRIGHT); } C(K, 0.1, 0.1, 1.14, 0, -0.28, 1.1, 'x', BRIGHT); Gm.foot = K.end(); }
    // the boom: bent in its middle, plated, seams and ribs, pipes along its back, lugs for the rams
    const box4 = (A, w) => { // a hollow section through stations [y, z, half height] w(y) wide: four walls
      const g = new THREE.BufferGeometry(), Pp = []; const q = (a, b, c, d) => Pp.push(...a, ...b, ...c, ...a, ...c, ...d); const ring = (s) => { const [y, z, h] = s, x = w(y) / 2; return [[-x, y, z - h], [x, y, z - h], [x, y, z + h], [-x, y, z + h]]; };
      for (let i = 0; i < A.length - 1; i++) { const a = ring(A[i]), b = ring(A[i + 1]); for (let k = 0; k < 4; k++) { const l = (k + 1) % 4; q(a[l], b[l], b[k], a[k]); } } const a = ring(A[0]), b = ring(A[A.length - 1]); q(a[3], a[2], a[1], a[0]); q(b[0], b[1], b[2], b[3]); g.setAttribute('position', new THREE.Float32BufferAttribute(Pp, 3)); g.computeVertexNormals(); return g; };
    { const K = kit(), A = [[0.25, 0, 0.2], [-0.5, 0.06, 0.34], [-1.5, 0.3, 0.44], [-2.5, 0.5, 0.48], [-3.3, 0.44, 0.42], [-4.4, 0.2, 0.33], [-5.3, 0.02, 0.24], [-5.6, 0, 0.18]], zc = (y) => { for (let i = 1; i < A.length; i++) if (y >= A[i][0]) { const u = (y - A[i - 1][0]) / (A[i][0] - A[i - 1][0]); return [lerp(A[i - 1][1], A[i][1], u), lerp(A[i - 1][2], A[i][2], u)]; } return [0, 0.2]; };
      K.add('pnt', paint(box4(A, (y) => 0.66 - 0.05 * clamp(-y / 5, 0, 1)), coatC(PNT, -9), 0.7)); for (const y of [-0.9, -1.9, -2.5, -3.2, -4.3]) { const [z, h] = zc(y); for (const s of [-1, 1]) P(K, 0.04, 0.1, h * 2 + 0.02, s * 0.335, y, z, null, null, null, 0.01); P(K, 0.7, 0.1, 0.04, 0, y, z + h, null); P(K, 0.7, 0.1, 0.04, 0, y, z - h, null); }
      for (const s of [-1, 1]) { const [z, h] = zc(-2.5); void h; P(K, 0.03, 1.1, 0.5, s * 0.345, -2.5, z, null, TWO, null, 0.01); for (const q of [-0.42, 0.42]) for (const r of [-0.17, 0.17]) B(K, s * 0.37, -2.5 + q, z + r, 'x'); C(K, 0.3, 0.3, 0.1, s * 0.34, 0, 0, 'x', DARK); C(K, 0.27, 0.27, 0.12, s * 0.34, -L1, 0, 'x', DARK); C(K, 0.11, 0.11, 0.1, s * 0.43, -L1, 0, 'x', BRIGHT);
        const pz = (y) => zc(y)[0] + zc(y)[1] + 0.06; K.add('stl', paint(tube([[s * 0.16, -0.3, pz(-0.3)], [s * 0.16, -1.5, pz(-1.5)], [s * 0.16, -2.5, pz(-2.5)], [s * 0.16, -3.6, pz(-3.6)], [s * 0.16, -4.9, pz(-4.9)]], 0.032, 16, 5), tone(DARK), 1)); hose(K, [[s * 0.16, -4.9, pz(-4.9)], [s * 0.22, -5.3, 0.55], [s * 0.2, -5.8, 0.45]], 0.035, 8); hose(K, [[s * 0.2, -0.3, pz(-0.3)], [s * 0.26, 0.15, 0.5], [s * 0.22, 0.45, -0.1]], 0.035, 8); }
      for (const y of [-0.9, -1.9, -3.2, -4.3]) { const [z, h] = zc(y); D(K, 0.5, 0.07, 0.1, 0, y + 0.15, z + h + 0.05, null, DARK); } for (const s of [-1, 1]) { const g = plate([[0.02, -2.35], [0.02, -2.85], [-0.42, -2.6]], 0.1, s * 0.42); K.add('pnt', paint(g, coatC(PNT, -9), 0.7)); } C(K, 0.08, 0.08, 1.1, 0, -2.6, -0.28, 'x', BRIGHT); for (const s of [-1, 1]) K.add('pnt', paint(plate([[0.85, -2.35], [0.85, -2.95], [1.3, -2.6]], 0.08, s * 0.16), coatC(PNT, -9), 0.7)); C(K, 0.07, 0.07, 0.46, 0, -2.62, 1.18, 'x', BRIGHT);
      K.add('lmp', paint(xf(new THREE.CircleGeometry(0.14, 12), [0.42, -3.6, -0.28], [PI - 0.5, 0, 0]), tone([1, 1, 1], 0.02), 1)); K.add('stl', paint(xf(cyl(0.16, 0.12, 0.2, 12), [0.42, -3.56, -0.17], [-PI / 2 - 0.5 + PI, 0, 0]), tone(DARK), 1)); Gm.boom = K.end(); }
    // the stick: past the joint behind it a crank for its ram, at its end the sheaves the chain runs over
    { const K = kit(), A = [[0.85, 0.16, 0.14], [0.3, 0.1, 0.3], [-0.3, 0.0, 0.34], [-1.6, 0, 0.3], [-3.2, 0, 0.23], [-4.2, 0, 0.17]]; K.add('pnt', paint(box4(A, () => 0.5), coatC(PNT, -9), 0.7)); for (const s of [-1, 1]) { C(K, 0.25, 0.25, 0.08, s * 0.27, 0, 0, 'x', DARK); C(K, 0.16, 0.16, 0.1, s * 0.27, 0.75, 0.15, 'x', DARK); for (const y of [-0.8, -1.9, -3.0]) P(K, 0.04, 0.09, 0.56 - 0.07 * -y / 2, s * 0.255, y, 0, null, null, null, 0.01); K.add('pnt', paint(plate([[-0.25, -3.9], [0.25, -3.9], [0.22, -4.55], [-0.22, -4.55]], 0.07, s * 0.28), coatC(PNT, -9), 0.7)); K.add('stl', paint(rod([s * 0.13, 0.2, 0.36], [s * 0.13, -3.7, 0.24], 0.028, 5), tone(DARK), 1)); } C(K, 0.27, 0.27, 0.16, 0, -L2, 0, 'x', STEEL, 'stl', 18); for (const s of [-1, 1]) C(K, 0.33, 0.33, 0.05, s * 0.1, -L2, 0, 'x', DARK, 'stl', 18); C(K, 0.08, 0.08, 0.72, 0, -L2, 0, 'x', BRIGHT); for (let i = 0; i < 12; i++) { const u = i / 11, g = new THREE.TorusGeometry(0.075, 0.024, 5, 8); g.scale(0.75, 1, 1); K.add('stl', paint(xf(g, [0, lerp(-0.5, -4.1, u), 0.42 - 0.12 * u], [0, i % 2 ? PI / 2 : 0, 0]), tone(RUST), 1)); } Gm.stick = K.end(); }
    // the chain, 1.85 long, seven links; the ball, dented, a band of weld about it, its eye on top (its middle the origin)
    { const K = kit(); for (let i = 0; i < 7; i++) { const g = new THREE.TorusGeometry(0.13, 0.045, 6, 12); g.scale(0.72, 1.28, 1); K.add('stl', paint(xf(g, [0, -0.13 - i * 0.262, 0], [0, i % 2 ? PI / 2 : 0, 0]), tone(i % 3 ? STEEL : RUST, 0.4, 5), 1)); } Gm.chain = K.end(); }
    { const K = kit(), g = new THREE.IcosahedronGeometry(BR, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 - 0.1 * Math.pow(vn(x * 1.9 + 3, y * 1.9, z * 1.9), 3) * 1.6 - 0.035 * vn(x * 5, y * 5 + 2, z * 5); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); { const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const l = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)); n.setXYZ(i, lerp(n.getX(i), p.getX(i) / l, 0.55), lerp(n.getY(i), p.getY(i) / l, 0.55), lerp(n.getZ(i), p.getZ(i) / l, 0.55)); } }
      K.add('bal', paint(g, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 2.4, y * 2.4, z * 2.4), r = clamp((n - 0.48) * 5, 0, 1), c = clamp((vn(x * 3.3 + 9, y * 3.3, z * 3.3) - 0.62) * 5, 0, 1) * clamp(0.6 - y, 0, 1); for (let i = 0; i < 3; i++) o[i] = lerp(lerp([0.42, 0.42, 0.43][i], [0.4, 0.26, 0.17][i], r), [0.66, 0.64, 0.6][i], c * 0.8) * (0.8 + 0.4 * vn(x * 9, y * 9, z * 9)); }, 0.8)); C(K, 0.3, 0.42, 0.24, 0, BR - 0.02, 0, 'y', DARK, 'stl', 16); { const t = new THREE.TorusGeometry(0.17, 0.06, 7, 14); K.add('stl', paint(xf(t, [0, BR + 0.2, 0]), tone(STEEL), 1)); } K.add('bal', paint(xf(new THREE.TorusGeometry(BR - 0.03, 0.05, 6, 40), [0, 0, 0], [PI / 2, 0, 0]), tone([0.36, 0.35, 0.34], 0.5, 6), 1)); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; B(K, Math.cos(a) * 0.34, BR + 0.1, Math.sin(a) * 0.34, 'y', 0.04); } Gm.ball = K.end(); }
    // the rams: a barrel l long from the origin down -y, and its rod the same way (drawn out by its scale)
    const ram = (r, l) => { const K = kit(); K.add('pn2', paint(xf(cyl(r, r, l, 14), [0, -l / 2 - 0.05, 0]), coatC(PNT, -9), 0.7)); C(K, r * 1.14, r * 1.14, 0.14, 0, -l, 0, 'y', DARK); C(K, r * 1.1, r * 1.1, 0.12, 0, -0.16, 0, 'y', DARK); C(K, r * 0.95, r * 0.95, r * 1.3, 0, 0, 0, 'x', STEEL); hose(K, [[r, -0.3, 0], [r * 1.9, -0.5, 0.05], [r * 1.8, -l * 0.7, 0.05], [r, -l * 0.9, 0]], r * 0.28, 8); return K.end(); }, rodG = (r) => { const K = kit(); K.add('chr', paint(xf(cyl(r, r, 1, 12), [0, -0.5, 0]), tone(BRIGHT, 0.12), 1)); C(K, r * 1.7, r * 1.7, r * 2.4, 0, 0, 0, 'x', STEEL); return K.end(); };
    const pair = (o, x) => { const r = {}; for (const k in o) r[k] = cmerge([-1, 1].map((s) => { const g = o[k].clone(); g.translate(s * x, 0, 0); return g; })); return r; };
    Gm.ramA = pair(ram(0.15, 1.6), 0.48); Gm.rodA = pair(rodG(0.085), 0.48); Gm.ramB = ram(0.16, 1.7); Gm.rodB = rodG(0.09); Gm.ramC = ram(0.13, 1.15); Gm.rodC = rodG(0.075); Gm.ramD = ram(0.12, 1.1); Gm.rodD = rodG(0.07);

    // ---------------------------------------------------------------- the shear's arm
    { const K = kit(), A = [[0.2, 0, 0.16], [-0.3, 0.05, 0.28], [-1.3, 0.2, 0.32], [-2.3, 0.1, 0.26], [-3.05, 0, 0.17]]; K.add('pnt', paint(box4(A, () => 0.48), coatC(PNT, -9), 0.7)); for (const s of [-1, 1]) { C(K, 0.24, 0.24, 0.08, s * 0.26, 0, 0, 'x', DARK); C(K, 0.21, 0.21, 0.1, s * 0.26, -S1, 0, 'x', DARK); P(K, 0.03, 0.8, 0.34, s * 0.25, -1.35, 0.19, null, TWO, null, 0.01); for (const q of [-0.3, 0.3]) B(K, s * 0.28, -1.35 + q, 0.19, 'x'); K.add('pnt', paint(plate([[-0.08, -1.1], [-0.08, -1.55], [-0.42, -1.3]], 0.07, s * 0.14), coatC(PNT, -9), 0.7)); K.add('pnt', paint(plate([[0.45, -0.9], [0.45, -1.35], [0.8, -1.1]], 0.07, s * 0.14), coatC(PNT, -9), 0.7)); } hose(K, [[0.1, -0.2, 0.36], [0.12, -1.2, 0.6], [0.1, -2.4, 0.44], [0.12, -3.1, 0.3]], 0.04, 14); hose(K, [[-0.1, -0.2, 0.36], [-0.12, -1.2, 0.58], [-0.1, -2.4, 0.42], [-0.12, -3.1, 0.3]], 0.04, 14); Gm.sUp = K.end(); }
    { const K = kit(), A = [[0.55, 0.14, 0.11], [0.2, 0.06, 0.24], [-0.4, 0, 0.27], [-1.8, 0, 0.22], [-2.5, 0, 0.17]]; K.add('pnt', paint(box4(A, () => 0.4), coatC(PNT, -9), 0.7)); for (const s of [-1, 1]) { C(K, 0.2, 0.2, 0.08, s * 0.22, 0, 0, 'x', DARK); for (const y of [-0.7, -1.6]) P(K, 0.03, 0.08, 0.46, s * 0.205, y, 0, null, null, null, 0.01); } C(K, 0.3, 0.3, 0.2, 0, -S2 + 0.05, 0, 'y', DARK, 'stl', 18); hose(K, [[0.15, 0.1, 0.3], [0.2, -0.9, 0.36], [0.16, -2.0, 0.3], [0.2, -2.7, 0.28]], 0.035, 12); Gm.sFo = K.end(); }
    // its head: a collar that turns, a yoke, a fat ram, the two jaws on one pin (each its own: the origin the pin; they bite down -y)
    { const K = kit(); C(K, 0.36, 0.36, 0.22, 0, -0.1, 0, 'y', STEEL, 'stl', 20); for (let i = 0; i < 10; i++) { const a = i * 0.628; B(K, Math.cos(a) * 0.3, -0.23, Math.sin(a) * 0.3, 'y', 0.035); } for (const s of [-1, 1]) K.add('pn2', paint(plate([[-0.32, -0.2], [0.32, -0.2], [0.3, -0.55], [0.14, -0.85], [-0.14, -0.85], [-0.3, -0.55]], 0.1, s * 0.22, 0.015), coatC(PNT, -9), 0.8)); C(K, 0.15, 0.15, 0.62, 0, -0.62, 0, 'x', BRIGHT); hose(K, [[0.3, 0, 0.2], [0.42, -0.3, 0.3], [0.3, -0.55, 0.28]], 0.035, 8); Gm.sHead = K.end(); }
    for (const s of [1, -1]) { const K = kit(), Z = (pts) => pts.map(([z, y]) => [z * s, y]); const pl = (pts, w) => { const q = Z(pts); if (s < 0) q.reverse(); return plate(q, w, 0, 0.015); }; K.add('pn2', paint(pl([[0.02, 0.2], [0.42, 0.12], [0.5, -0.3], [0.36, -0.85], [0.06, -1.25], [0.02, -1.15], [0.16, -0.7], [0.1, -0.2], [-0.1, -0.08]], 0.24), coatC(PNT, -9), 0.8)); K.add('chr', paint(pl([[0.13, -0.25], [0.2, -0.3], [0.24, -0.72], [0.04, -1.22], [-0.02, -1.16], [0.1, -0.7]], 0.3), tone(BRIGHT, 0.3, 5), 1)); for (let i = 0; i < 4; i++) D(K, 0.34, 0.1, 0.12, 0, -0.4 - i * 0.2, s * (0.14 - Math.max(0, i - 1.5) * 0.05), [0.7, 0, 0], STEEL); C(K, 0.17, 0.17, 0.34, 0, 0, 0, 'x', DARK); for (const y of [-0.15, -0.45]) B(K, 0.13, y, s * 0.32, 'x', 0.05); Gm['jaw' + s] = K.end(); }
    // the girder it fights with: an I-beam torn out of the frame, 5.4 from the jaws to its far end, its plates and bolts, a lump of the floor still on it
    { const K = kit(), g = kit(); for (const s of [-1, 1]) g.add('stl', paint(xf(box(0.46, BEAM + 0.6, 0.05), [0, -BEAM / 2 + 0.3, s * 0.24]), tone([0.42, 0.28, 0.22], 0.4, 3), 1)); g.add('stl', paint(xf(box(0.05, BEAM + 0.6, 0.46), [0, -BEAM / 2 + 0.3, 0]), tone([0.4, 0.27, 0.21], 0.4, 3), 1)); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) g.add('stl', paint(xf(box(0.19, 0.04, 0.44), [s * 0.12, -0.5 - i * 1.05, 0]), tone(RUST), 1)); const o = g.end(); for (const k in o) K.add(k, o[k]); for (const s of [-1, 1]) { D(K, 0.56, 0.7, 0.04, 0, -BEAM + 0.35, s * 0.29, null, STEEL); for (let i = 0; i < 6; i++) B(K, (i % 2 ? 1 : -1) * 0.17, -BEAM + 0.1 + (i >> 1) * 0.24, s * 0.33, 'z', 0.04); }
      const lump = new THREE.IcosahedronGeometry(0.5, 2), p = lump.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = 0.75 + 0.5 * vn(x * 4, y * 4, z * 4); p.setXYZ(i, x * q * 1.15, y * q * 1.3, z * q * 1.1); } lump.computeVertexNormals(); K.add('con', paint(xf(lump, [0.04, -BEAM + 0.05, 0]), tone(CONC, 0.4, 3), 0.9)); for (let i = 0; i < 7; i++) { const a = i * 0.9; K.add('stl', paint(tube([[Math.cos(a) * 0.3, -BEAM - 0.1, Math.sin(a) * 0.3], [Math.cos(a) * 0.5, -BEAM - 0.4, Math.sin(a) * 0.45], [Math.cos(a) * 0.55 + rnd(-0.2, 0.2), -BEAM - 0.65, Math.sin(a) * 0.5 + rnd(-0.2, 0.2)]], 0.022, 5, 4), tone(RUST), 1)); } Gm.beam = K.end(); }
    // ---- what it tears up and throws: a piece of the floor with its bars, a bundle of pipes, a length of concrete pipe
    { const J = []; let K = kit(); const slab = new THREE.BoxGeometry(1.9, 0.45, 1.5, 7, 2, 6), p = slab.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), e = Math.max(Math.abs(x) / 0.95, Math.abs(z) / 0.75), q = e > 0.9 ? 0.72 + 0.34 * vn(x * 2.7 + 1, y * 3, z * 2.7) : 1; p.setXYZ(i, x * q, y + 0.07 * (vn(x * 3, y, z * 3) - 0.5), z * q); } const f = slab.toNonIndexed(); f.computeVertexNormals(); K.add('con', paint(f, tone(CONC, 0.35, 3), 0.8)); for (let i = 0; i < 6; i++) { K.add('stl', paint(rod([-1.25 + rnd(-0.2, 0.1), 0.02, -0.55 + i * 0.22], [1.25 + rnd(-0.1, 0.3), 0.02 + rnd(-0.12, 0.12), -0.55 + i * 0.22], 0.022, 4), tone(RUST), 1)); K.add('stl', paint(rod([-0.75 + i * 0.3, 0.0, -1.05], [-0.75 + i * 0.3 + rnd(-0.1, 0.1), rnd(-0.15, 0.15), 1.05], 0.022, 4), tone(RUST), 1)); } J.push(K.end());
      K = kit(); for (let i = 0; i < 9; i++) { const x = (i % 3 - 1) * 0.3, y = ((i / 3 | 0) - 1) * 0.3, l = 2.6 + rnd(-0.2, 0.3); K.add('stl', paint(xf(cyl(0.14, 0.14, l, 9, true), [x, y, rnd(-0.15, 0.15)], [PI / 2, 0, 0]), tone(i % 2 ? STEEL : RUST, 0.3), 1)); K.add('rub', paint(xf(cyl(0.125, 0.125, l - 0.1, 8), [x, y, 0], [PI / 2, 0, 0]), tone([0.05, 0.05, 0.05]), 1)); } for (const z of [-0.7, 0.7]) for (const s of [-1, 1]) { D(K, 1.0, 0.03, 0.09, 0, s * 0.46, z, null, DARK); D(K, 0.03, 0.95, 0.09, s * 0.47, 0, z, null, DARK); } J.push(K.end());
      K = kit(); { const t = new THREE.LatheGeometry([[0.5, -0.95], [0.72, -0.95], [0.72, 0.7], [0.82, 0.75], [0.82, 1.0], [0.56, 1.0], [0.5, 0.9], [0.5, -0.95]].map((q) => new THREE.Vector2(...q)), 18); K.add('con', paint(xf(t, [0, 0, 0], [0, 0, PI / 2]), tone(CONC, 0.35, 3), 0.8)); } J.push(K.end()); Gm.junk = J; }
    return (GEO = Gm);
  }
  // ================================================================ the body
  const coated = (tex, o) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.9 }); HB().coat(m, tex, o); m.userData.regrained = true; m.envMapIntensity = 0.6; return m; };
  const BAND_FS = `uniform float uK, uT, uR0, uR1; varying vec2 vQ;
    float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
    float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); }
    void main() {
      float r = length(vQ), d = min(r - uR0, uR1 - r), w = (uR1 - uR0) * 0.5; if (d < 0.0 || uK <= 0.001) discard;
      float k = min(1.0, uK), on = clamp(uK - 1.0, 0.0, 1.0), g = n2(vQ * 2.3) * 0.6 + n2(vQ * 6.1) * 0.4;
      float edge = smoothstep(0.16, 0.06, d), fill = smoothstep(k * w + 0.12, k * w - 0.12, d);
      float A = edge * 0.95 + (0.12 + 0.3 * fill) * (0.7 + 0.6 * g) + on * 0.22 * g; vec3 c = mix(vec3(0.86, 0.17, 0.05), vec3(1.0, 0.52, 0.2), edge * 0.7 + on * 0.3);
      gl_FragColor = vec4(c, clamp(A, 0.0, 0.95) * min(1.0, uK * 6.0));
      #include <colorspace_fragment>
    }`;
  const BANDS = [[4.4, 7.5], [7.9, 11.0]], BMID = BANDS.map(([a, b]) => (a + b) / 2);
  function makeMats() {
    const soft = G.Tex && G.Tex.spr ? G.Tex.spr.soft : null;
    // (what burns or shines does so unevenly: what lies at the corners counts for it)
    const lit = (c, key) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, vertexColors: true, side: THREE.DoubleSide, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0 }); m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor;'); }; m.customProgramCacheKey = () => key; return m; };
    return { pnt: coated('plPaint', { metalness: 0.15 }), pn2: coated('plPaint', { metalness: 0.15 }), stl: coated('steel', { roughness: 0.8, metalness: 0.45 }), chr: coated('steel', { roughness: 0.3, metalness: 0.9 }), grt: coated('plGrate', { metalness: 0.4 }), plt: coated('plPlate', { metalness: 0.3 }), rub: coated('polymer'), con: coated('plConc'), gls: coated('polymer', { roughness: 0.18, metalness: 0.2 }),
      bal: coated('steel', { roughness: 0.85, metalness: 0.4 }), hot: lit(0x120c0a, 'fbHighLit'), lmp: lit(0x2a2622, 'fbHighLit'),
      halo: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, map: soft }),
      bands: BANDS.map(([a, b]) => new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 }, uT: { value: 0 }, uR0: { value: a }, uR1: { value: b } }, vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: BAND_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide })) };
  }
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
  const one = (parent, geo, mat, cast) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast !== false; m.receiveShadow = cast !== false; parent.add(m); return m; };
  const NAMES = ['trk', 'hou', 'hood', 'doorL', 'doorR', 'core', 'beac', 'foot', 'boom', 'stick', 'ball', 'chain', 'ramA', 'rodA', 'ramB', 'rodB', 'sUp', 'sFo', 'sHead', 'jaw1', 'jaw-1', 'ramC', 'rodC', 'ramD', 'rodD', 'beam'];
  const GEOM = { doorL: 'door1', doorR: 'door-1' }, GONE = -40;
  const WH = [[1, 1], [-1, 1], [1, -1], [-1, -1]]; // (the wheels: which side, before or behind; the jacks the same)
  function buildBody(root) {
    const Gm = geo(), M = makeMats(), J = { M, root, p: {} }, set = (j, o) => { for (const k in o) one(j, o[k], M[k], k !== 'hot' && k !== 'lmp'); return j; };
    for (const n of NAMES) J.p[n] = set(joint(root), Gm[GEOM[n] || n]);
    J.wh = WH.map(([, f]) => set(joint(root), f > 0 ? Gm.whF : Gm.whR)); J.jack = WH.map(() => set(joint(root), Gm.jack));
    J.shoes = new THREE.InstancedMesh(Gm.shoe, M.stl, TRN * 2); J.shoes.castShadow = J.shoes.receiveShadow = true; J.shoes.frustumCulled = false; J.p.trk.add(J.shoes); J.ph = [0, 0]; layShoes(J);
    J.junk = [0, 1, 2, 0, 1].map((i) => { const j = set(joint(root, 0, GONE, 0), Gm.junk[i]); j.visible = false; j.userData.kind = i; return j; });
    const flat = new THREE.PlaneGeometry(1, 1); J.haze = one(J.p.core, flat, M.halo, false); J.haze.renderOrder = 7; J.haze.position.z = 0.75; J.haze.scale.setScalar(3.4);
    J.band = BANDS.map(([a, b], i) => { const j = joint(root, 0, 0.07 + i * 0.004, 0), m = one(j, new THREE.RingGeometry(a, b, 72, 1), M.bands[i], false); m.rotation.x = -PI / 2; m.renderOrder = 5; j.visible = false; return j; });
    // ---- what it tells the guests' pages by where these stand: how hot it burns, how its lamps shine, its smoke; the doors open, the two bands
    J.sig = joint(root, 0, 0, 0); J.sig2 = joint(root, 0, 0, 0); J.own = [flat, ...J.band.map((j) => j.children[0].geometry)];
    return J;
  }
  function applyVariant(J, k) {
    const v = VARS[k] || VARS[0], M = J.M; J.v = v; M.pnt.color.setRGB(...v.paint); M.pn2.color.setRGB(...v.two); M.hot.emissive.setHex(v.hot); M.halo.color.setHex(v.hot); M.lmp.emissive.setHex(v.lamp); M.bal.emissive.setHex(v.hot); M.bal.emissiveIntensity = 0;
  }
  // the shoes of both tracks, each track run on by J.ph (metres)
  const TRL = 4 * TRS + 2 * PI * (TRR + 0.05), SM = new THREE.Matrix4(), SQ = new THREE.Quaternion(), SP = V(), S1V = V(1, 1, 1), AX = V(1, 0, 0);
  function layShoes(J) {
    const r = TRR + 0.05, arc = PI * r;
    for (let t = 0; t < 2; t++) for (let i = 0; i < TRN; i++) {
      let u = ((i / TRN * TRL + J.ph[t]) % TRL + TRL) % TRL, y, z, a; // (along the floor from the back to the front, up round the front, back over the top)
      if (u < 2 * TRS) { z = TRS - u; y = -r; a = 0; } else if ((u -= 2 * TRS) < arc) { const q = u / r; z = -TRS - Math.sin(q) * r; y = -Math.cos(q) * r; a = q; } else if ((u -= arc) < 2 * TRS) { z = -TRS + u; y = r - 0.03 * Math.sin(u / (2 * TRS) * PI * 3) ** 2; a = PI; } else { u -= 2 * TRS; const q = u / r; z = TRS + Math.sin(q) * r; y = Math.cos(q) * r; a = PI + q; }
      SM.compose(SP.set((t ? -1 : 1) * TRX, 0.8 + y, z), SQ.setFromAxisAngle(AX, a), S1V); J.shoes.setMatrixAt(t * TRN + i, SM);
    }
    if (J.shoes.instanceMatrix) J.shoes.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- where every piece is (all in the root's own frame: +z ahead, +x its left)
  //  lift: how high its jacks stand it; pitch (+ leant forward), roll, tw: the house on its race; tp: the tracks' pitch; door, jaw: how wide;
  //  jk: how far the jacks are out; trk: the tracks' way round against the root
  const POSE = { lift: 0, pitch: 0, roll: 0, tw: 0, tp: 0, door: 0, jaw: 0.35, jk: 0 };
  const X0 = V(), X1 = V(), X2 = V(), QH = new THREE.Quaternion(), QT = new THREE.Quaternion(), QN = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E0 = new THREE.Euler(), M0 = new THREE.Matrix4(), UP = V(0, 1, 0), PV = V();
  const SB = V(0, 3.05, 0.5), SS = V(-2.05, 1.42, 1.85), BS0 = V(), EB = V(), TB = V(), SS0 = V(), ES = V(), WS = V(), NB = V(1, 0, 0), NS = V(1, 0, 0), DB = V(), DS = V(), DR2 = V(), PA = V(), PB = V(), HP = V(), BL = V();
  // how a length that hangs from a down dir is turned, its x kept to n
  function lay(q, dir, n) { X1.copy(dir).negate().normalize(); X0.copy(n).addScaledVector(X1, -n.dot(X1)); if (X0.lengthSq() < 1e-5) X0.set(1, 0, 0).addScaledVector(X1, -X1.x); X0.normalize(); X2.crossVectors(X0, X1); return q.setFromRotationMatrix(M0.makeBasis(X0, X1, X2)); }
  const hp = (o, v) => o.copy(v).applyQuaternion(QH).add(PV), at = (o, j, x, y, z) => o.set(x, y, z).applyQuaternion(j.quaternion).add(j.position);
  const newState = () => { const st = {}; for (const n of NAMES) st[n] = { n, off: 0, cp: V(), cq: new THREE.Quaternion(), v: V(), w: V() }; return st; };
  // two lengths from S toward T, bent upward: the joint between them (E), the plane's normal kept in n, T brought within their reach
  function bend(S, T, l1, l2, n, E, h0) {
    X0.subVectors(T, S); let d = X0.length() || 1e-3; const fl = Math.hypot(X0.x, X0.z), h = fl > 0.25 ? Math.atan2(X0.x, X0.z) : h0; n.set(Math.cos(h), 0, -Math.sin(h)); X0.multiplyScalar(1 / d); d = clamp(d, Math.abs(l1 - l2) + 0.35, l1 + l2 - 0.02); T.copy(S).addScaledVector(X0, d);
    const u = (l1 * l1 + d * d - l2 * l2) / (2 * d), v = Math.sqrt(Math.max(0, l1 * l1 - u * u)); X1.crossVectors(X0, n); if (X1.y < 0 || (Math.abs(X1.y) < 0.02 && X0.y > 0)) X1.negate(); E.copy(S).addScaledVector(X0, u).addScaledVector(X1, v); return h;
  }
  function ram(J, a, b, A, B, n, l) { const p = J.p[a], r = J.p[b]; DR2.subVectors(B, A); const d = DR2.length() || 0.01; p.position.copy(A); lay(p.quaternion, DR2, n); r.position.copy(B); lay(r.quaternion, DR2.negate(), n); r.scale.set(1, clamp(d - l * 0.72, 0.15, 4), 1); }
  // s: { pos, yaw, trk, A, tip (the ball's arm's end), ball (its middle, in the world), sh: { tip, dir }, cut (the stick gone: tip is only the way
  // the boom points), st, hold (the girder in the jaws), spin: the wheels' turn of each side }
  function poseBody(J, s) {
    const A = s.A, st = s.st, p = J.p, root = J.root; root.position.set(s.pos.x, 0, s.pos.z); root.rotation.set(0, s.yaw, 0); const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), loc = (o, v) => { const x = v.x - s.pos.x, z = v.z - s.pos.z; return o.set(x * cs - z * sn, v.y, x * sn + z * cs); };
    QT.setFromEuler(E0.set(A.tp, s.trk, 0, 'YXZ')); E0.order = 'XYZ'; p.trk.position.set(0, A.lift, 0); p.trk.quaternion.copy(QT); WH.forEach(([x, z], i) => { const j = J.wh[i]; j.position.set(x * TRX, 0.8, z * TRS).applyQuaternion(QT); j.position.y += A.lift; j.quaternion.copy(QT).multiply(Q1.setFromAxisAngle(AX, s.spin[x > 0 ? 0 : 1])); const k = J.jack[i]; k.position.set(x * 0.98, 1.5, z * 2.95).applyQuaternion(QT); k.position.y += A.lift; k.quaternion.copy(QT); k.scale.set(1, lerp(0.95, Math.max(0.95, k.position.y), clamp(A.jk, 0, 1)) / 1.92, 1); });
    PV.set(0, DECK + A.lift, 0); QH.setFromEuler(E0.set(A.pitch, A.tw, A.roll, 'YXZ')); E0.order = 'XYZ'; p.hou.position.copy(PV); p.hou.quaternion.copy(QH);
    const on = (n, x, y, z) => { const j = p[n]; j.position.set(x, y, z).applyQuaternion(QH).add(PV); j.quaternion.copy(QH); return j; };
    on('hood', 0, 1.22, -1.95); on('core', 0, 1.5, 1.32).quaternion.multiply(Q1.setFromAxisAngle(AX, s.rev || 0)); on('doorL', 1.03, 1.53, 2.13).quaternion.multiply(Q1.setFromAxisAngle(UP, A.door * 2.05)); on('doorR', -1.03, 1.53, 2.13).quaternion.multiply(Q1.setFromAxisAngle(UP, -A.door * 2.05)); on('beac', 2.25, 2.92, 0.6).quaternion.multiply(Q1.setFromAxisAngle(UP, s.turn || 0));
    // ---- the ball's arm
    hp(BS0, SB); TB.copy(s.tip); if (s.cut) { X0.subVectors(TB, BS0).normalize(); s.hb = Math.hypot(X0.x, X0.z) > 0.05 ? Math.atan2(X0.x, X0.z) : s.hb || 0; NB.set(Math.cos(s.hb), 0, -Math.sin(s.hb)); EB.copy(BS0).addScaledVector(X0, L1); } else s.hb = bend(BS0, TB, L1, L2, NB, EB, s.hb || 0);
    p.foot.position.copy(BS0); p.foot.quaternion.setFromAxisAngle(UP, s.hb); p.boom.position.copy(BS0); lay(p.boom.quaternion, DB.subVectors(EB, BS0), NB); ram(J, 'ramA', 'rodA', at(PA, p.foot, 0, -0.28, 1.1), at(PB, p.boom, 0, -2.6, -0.28), NB, 1.6);
    if (!s.cut) { p.stick.position.copy(EB); lay(p.stick.quaternion, DS.subVectors(TB, EB), NB); ram(J, 'ramB', 'rodB', at(PA, p.boom, 0, -2.62, 1.18), at(PB, p.stick, 0, 0.75, 0.15), NB, 1.7); loc(BL, s.ball); DS.subVectors(BL, TB); const d = DS.length() || 0.01; p.chain.position.copy(TB); lay(p.chain.quaternion, DS, NB); p.chain.scale.set(1, clamp((d - BR - 0.2) / CHG, 0.25, 2), 1); p.ball.position.copy(BL); lay(p.ball.quaternion, DS, NB); p.ball.quaternion.multiply(Q1.setFromAxisAngle(UP, s.bt || 0)); }
    // ---- the shear's
    hp(SS0, SS); WS.copy(s.sh.tip).addScaledVector(s.sh.dir, -S3); s.hs = bend(SS0, WS, S1, S2, NS, ES, s.hs || 0); p.sUp.position.copy(SS0); lay(p.sUp.quaternion, DB.subVectors(ES, SS0), NS); p.sFo.position.copy(ES); lay(p.sFo.quaternion, DS.subVectors(WS, ES), NS); p.sHead.position.copy(WS); lay(p.sHead.quaternion, s.sh.dir, NS);
    hp(PA, HP.set(-2.05, 0.72, 1.95)); ram(J, 'ramC', 'rodC', PA, at(PB, p.sUp, 0, -1.3, -0.42), NS, 1.15); ram(J, 'ramD', 'rodD', at(PA, p.sUp, 0, -1.1, 0.76), at(PB, p.sFo, 0, 0.5, 0.14), NS, 1.1);
    for (const q of [1, -1]) { const j = p['jaw' + q]; at(j.position, p.sHead, 0, -0.62, 0); j.quaternion.copy(p.sHead.quaternion).multiply(Q1.setFromAxisAngle(AX, -q * A.jaw)); } if (s.hold) { at(p.beam.position, p.sHead, 0, -1.35, 0); p.beam.quaternion.copy(p.sHead.quaternion); }
    // ---- what is thrown off it flies by itself, and what is gone is out of sight
    QN.setFromAxisAngle(UP, -s.yaw); for (const n of NAMES) { const q = st[n], j = p[n]; if (q.off === 2 || (n === 'beam' && !s.hold && !q.off)) { j.visible = false; continue; } j.visible = true; if (q.off) { loc(j.position, q.cp); j.quaternion.copy(QN).multiply(q.cq); j.scale.set(1, 1, 1); } }
  }
  const REST = { tip: V(3.5, 6.5, 4.9), sh: V(-3.3, 2.5, 5.4), sd: V(0.18, -0.55, 0.8).normalize() };
  // a body posed by itself, for the hall before it wakes and for pictures. asleep: its arms let down, the ball on the floor
  function still(J, o) { const s = Object.assign({ pos: V(), yaw: 0, trk: 0, A: Object.assign({}, POSE), tip: REST.tip.clone(), ball: null, sh: { tip: REST.sh.clone(), dir: REST.sd.clone() }, st: newState(), spin: [0, 0], cut: false, hold: false }, o || {}); if (o && o.asleep) { sleepPose(s); } if (!s.ball) { const c = Math.cos(s.yaw), n = Math.sin(s.yaw), t = s.tip; s.ball = V(s.pos.x + t.x * c + t.z * n, t.y - CHL, s.pos.z - t.x * n + t.z * c); } poseBody(J, s); return s; }
  const SLEEP = { tip: V(2.5, 3.9, 6.2), sh: V(-3.0, 0.45, 5.9), sd: V(0, -0.86, 0.5).normalize() };
  function sleepPose(s) { s.tip.copy(SLEEP.tip); s.sh.tip.copy(SLEEP.sh); s.sh.dir.copy(SLEEP.sd); s.A.pitch = 0.05; s.A.roll = -0.015; s.A.door = 0.12; const c = Math.cos(s.yaw), n = Math.sin(s.yaw), x = 3.0, z = 6.9; s.ball = V(s.pos.x + x * c + z * n, BR, s.pos.z - x * n + z * c); }
  function setup() {
    const BS = G.bosses, U = G.U; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    const Pl = () => G.player, FX = () => G.fx, VX = () => G.vfx;
    const sfx = (fn, ...a) => { try { if (G.sfx[fn]) G.sfx[fn](...a); } catch (e) { /* no sound */ } }, mach = (p, k) => sfx('plantFoeNet', p.clone(), k);
    const T1 = V(), T2 = V(), T3 = V(), T4 = V();
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), near = (a, b) => b + Math.round((a - b) / (PI * 2)) * PI * 2;
    const DUST = 0x9a948a, SOOT = 0x2a2624, SPARK = 0xffd9a0, KEYS = Object.keys(POSE);

    class Foreman extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = [NUM.p2, NUM.p3]; this.bloodColor = 0x2a2018;
        this.S = { radius: NUM.radius, speed: NUM.speed, stride: 3, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root)); J.height = 9; J.anim = (b, dt) => b.animate(dt); applyVariant(J, 0); this.variant = 0; const w = world, p = J.p;
        this.pos.set(w.arenaCenter.x, 0, w.arenaCenter.z - 8); this.yaw = 0; this.ty = 0;
        if (w.fbHighriseProps) { for (const q of w.fbHighriseProps) if (q.parent) q.parent.remove(q); w.fbHighriseProps = null; }
        const b = (n, r, x, y, z, part, f) => ({ n: p[n], r, part: part || 'body', o: V(x, y, z), pn: n, f });
        // (the engine's own round counts only while the doors stand open: until then the doors are what is struck. f: which of these holds when, updateHits)
        const H = [b('hou', 0.95, 1.9, 1.5, 1.35), b('hou', 0.85, 0, 2.75, 1.1), b('core', 0.74, 0, 0, 0.35, 'core', 'open'), b('doorL', 0.5, -0.45, 0.45, 0), b('doorL', 0.5, -0.45, -0.45, 0), b('doorR', 0.5, 0.45, 0.45, 0), b('doorR', 0.5, 0.45, -0.45, 0),
          b('hou', 0.8, -2.0, 1.1, 1.35), b('hou', 1.0, 0, 0.2, 0.2), b('hou', 1.25, 1.2, 1.1, -1.8), b('hou', 1.25, -1.2, 1.1, -1.8), b('hou', 0.95, 1.45, 1.15, -3.2), b('hou', 0.95, -1.45, 1.15, -3.2), b('hou', 0.95, 0, 1.15, -3.2),
          b('trk', 0.85, TRX, 0.8, 2.1, 'track'), b('trk', 0.85, TRX, 0.8, 0.7, 'track'), b('trk', 0.85, TRX, 0.8, -0.7, 'track'), b('trk', 0.85, TRX, 0.8, -2.1, 'track'), b('trk', 0.85, -TRX, 0.8, 2.1, 'track'), b('trk', 0.85, -TRX, 0.8, 0.7, 'track'), b('trk', 0.85, -TRX, 0.8, -0.7, 'track'), b('trk', 0.85, -TRX, 0.8, -2.1, 'track'), b('trk', 0.7, 0, 0.9, 2.6, 'track'),
          b('sUp', 0.45, 0, -0.7, 0.1, 'arm'), b('sUp', 0.45, 0, -1.6, 0.2, 'arm'), b('sUp', 0.42, 0, -2.5, 0.1, 'arm'), b('sFo', 0.4, 0, -0.5, 0, 'arm'), b('sFo', 0.38, 0, -1.6, 0, 'arm'), b('sHead', 0.45, 0, -0.5, 0, 'arm'), b('sHead', 0.42, 0, -1.2, 0, 'arm'),
          b('boom', 0.5, 0, -0.9, 0.15, 'arm', 'cut'), b('boom', 0.55, 0, -2.2, 0.4, 'arm', 'cut'), b('boom', 0.5, 0, -3.5, 0.4, 'arm', 'cut'), b('boom', 0.45, 0, -4.8, 0.1, 'arm', 'cut')];
        this.main = this.part({ name: def.name, hitW: H, blood: this.bloodColor, radius: NUM.radius, height: 5 }); this.main.dmgMul = (info) => this.dmgMulOf(info);
        // the ball's arm: a part of its own. What it loses is read each step (so it is the same whoever struck it, and by what)
        const ah = Math.round(this.maxHp * NUM.armHp); this.armP = this.part({ name: '鉄球の腕', shared: false, hp: ah, maxHp: ah, showBar: true, hitW: [b('stick', 0.45, 0, -1.9, 0), b('boom', 0.5, 0, -0.9, 0.15), b('boom', 0.55, 0, -2.2, 0.4), b('boom', 0.5, 0, -3.5, 0.4), b('boom', 0.45, 0, -4.8, 0.1), b('stick', 0.45, 0, -0.5, 0), b('stick', 0.4, 0, -3.2, 0), b('ball', BR, 0, 0, 0)], radius: 0.8, height: 2.4 }); this.armP.die = () => false; this.aSeen = this.aMx = ah; this.cut = false; this.hpS = this.hp;
        this.state = 'intro'; this.introT = 0; this.cd = 2.0; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1; this.lastK = null; this.lastAt = {}; this.ventT = 0; this.stunDue = 0;
        this.T = Object.assign({}, POSE); this.A = Object.assign({}, POSE); this.kP = 5; this.look = { hot: 0, lamp: 0.12, smoke: 0 }; this.bk = [0, 0]; this.open = 0; this.hold = false; this.bm = { on: 0, rise: 0 };
        // the ball's arm's end goes by its way round, how far off and how high (so that it goes round the house, not through it)
        this.tp = { a: 0.62, r: 6.0, y: 6.5 }; this.tt = { a: 0.62, r: 6.0, y: 6.5, k: 4 }; this.sh = { tip: REST.sh.clone(), dir: REST.sd.clone() }; this.st2 = { tip: REST.sh.clone(), dir: REST.sd.clone(), k: 4 };
        this.bl = { p: V(), v: V(), set: 0, a: 0, r: 0, y: 0, S: [] };
        this.ps = { pos: this.pos, yaw: 0, trk: 0, A: this.A, tip: V(), ball: this.bl.p, sh: this.sh, st: newState(), spin: [0, 0], cut: false, hold: false, rev: 0, turn: 0, bt: 0 };
        this.junk = J.junk.map((n, i) => ({ n, i, mode: 'off', p: V(), q: V(), dir: V() }));
        this.light = { pos: V(), color: new THREE.Color(0xffa050), intensity: 0, range: 14, flame: 0, emit: false, ph: 0, prio: 5, steady: true }; if (world.lightSources) world.lightSources.push(this.light);
        this.asleep(); if (typeof world.query !== 'function') this.showPose(); // (a model only - the codex, an echo)
        this.animate(0); this.updateHits();
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant % VARS.length); }
      asleep() { const s = { pos: this.pos, yaw: this.yaw, tip: V(), sh: this.sh, A: this.A, ball: null }; sleepPose(s); this.tp.a = Math.atan2(s.tip.x, s.tip.z); this.tp.r = Math.hypot(s.tip.x, s.tip.z); this.tp.y = s.tip.y; Object.assign(this.tt, this.tp); this.bl.p.copy(s.ball); this.bl.v.set(0, 0, 0); this.st2.tip.copy(this.sh.tip); this.st2.dir.copy(this.sh.dir); this.ty = this.yaw; }
      whole() { this.state = this.state === 'intro' ? 'fight' : this.state; }
      showPose() { this.state = 'fight'; Object.assign(this.look, { hot: 0.9, lamp: 1, smoke: 0 }); Object.assign(this.T, POSE); Object.assign(this.A, POSE); this.rest(9); Object.assign(this.tp, { a: this.tt.a, r: this.tt.r, y: this.tt.y }); this.sh.tip.copy(this.st2.tip); this.sh.dir.copy(this.st2.dir); this.hang0(); }
      hang0() { this.tipW(this.bl.p); this.bl.p.y -= CHL; this.bl.v.set(0, 0, 0); }
      phaseText() {
        if (this.state === 'stun') return '💫 停止 — 開いた機関部を撃て';
        const HINT = { swing: '⚠ 頭の高さの鉄球 — しゃがめ', drop: '⚠ 鉄球の振り下ろし — 円から出て衝撃は跳べ', spin: '⚠ 鉄球の大回し — 赤い帯から出ろ', charge: '⚠ 突進 — 線から横へ', pivot: '⚠ 急旋回 — 円の外まで離れろ', shear: '⚠ はさみ — 線から横へ', hurl: '⚠ 資材投げ — 円から出ろ', stamp: '⚠ 油圧の衝撃 — 円から出て跳べ', beam: '⚠ 鉄骨の薙ぎ払い — 跳べ', chop: '⚠ 鉄骨の振り下ろし — 線から横へ' };
        const k = this.act && this.act.k; if (HINT[k]) return HINT[k]; return this.ventT > 0 ? '排熱中 — 機関部を撃て' : this.cut ? '正面の機関部が弱点' : '鉄球の腕を壊せば止まる';
      }
      dmgMulOf(info) { const p = info && info.part, N = NUM.mul; return (p === 'core' ? (this.open > 1.5 ? N.core : this.open > 0.5 ? N.bare : 1) : p === 'track' ? N.track : p === 'arm' ? N.arm : 1) * (this.state === 'stun' ? N.stun : 1); }
      dispose() { super.dispose(); const J = this.J; for (const k in J.M) { const m = J.M[k]; for (const q of Array.isArray(m) ? m : [m]) if (q && q.dispose) q.dispose(); } for (const g of J.own) g.dispose(); if (J.shoes.dispose) J.shoes.dispose(); } // (the pieces' shapes are kept: geo)

      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt; const P = Pl(), frac = this.hp / this.maxHp, lk = this.look;
        if (!this._placed) { this._placed = 1; if (this.state === 'intro') this.asleep(); } // (a group's guardian is moved aside after it is made: multiboss.js)
        this.armStep(); if (this.state !== 'intro' && this.state !== 'shift') { if (this.phase === 1 && frac <= NUM.p2) this.beginShift(2); else if (this.phase === 2 && frac <= NUM.p3) this.beginShift(3); }
        if (this.graceT > 0) this.graceT -= dt; if (this.ventT > 0) { this.ventT -= dt; if (!this.act || this.act.vent) { /* (it stands and blows its heat off) */ } }
        this.kP = 5; Object.assign(this.T, POSE); lk.hot = damp(lk.hot, 0.75 + 0.15 * this.phase, 3, dt); lk.lamp = damp(lk.lamp, 1, 3, dt); lk.smoke = damp(lk.smoke, 0.15 + 0.1 * this.phase, 2, dt); this.rest(4); this.bl.set = 0;
        // (an attack set from outside - tests/bosstest.js - is run at once, whatever it was doing)
        if (this.act && this.state !== 'fight') this.state = 'fight';
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'stun') this.updStun(dt);
        else if (this.act) this.runAct(dt);
        else if (this.ventT > 0) { lk.hot = 1.3; lk.smoke = 1; this.T.pitch = 0.03; }
        else {
          const dh = this.playerDistH(); this.face(P.pos, dt, NUM.turn * this.speedK); const w = U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw); this.T.tw = clamp(w, -0.7, 0.7);
          if (dh > NUM.range) { const f = this.dirTo(P.pos); this.drive(f.x, f.z, NUM.speed * this.speedK, dt); } else if (dh < 4.8) { const f = this.dirTo(P.pos); this.drive(-f.x, -f.z, NUM.speed * 0.6, dt); } else if (Math.sin(this.t * 0.6) > 0.2) { const f = this.dirTo(P.pos), s = Math.sin(this.t * 0.3) > 0 ? 1 : -1; this.drive(f.z * s + f.x * 0.4, -f.x * s + f.z * 0.4, NUM.speed * 0.5, dt); }
          this.cd -= dt * this.speedK * this.tempo; if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
        }
        if (this.ventT > 0 || this.state === 'stun') this.T.door = 1;
        this.apart(dt); this.updBeam(dt); this.animate(dt); this.updJunk(dt); this.updateHits(); this.bar();
      }
      dirTo(p) { T1.set(p.x - this.pos.x, 0, p.z - this.pos.z); if (T1.lengthSq() < 0.01) this.fwd(T1); return T1.normalize(); }
      // ---- the ball's arm: what it has lost taken from the guardian too, and its breaking. One blow that took in both the arm and the body takes
      // no more from the guardian than the greater of the two
      armStep() {
        const l = this.armP, body = Math.max(0, this.hpS - this.hp); if (!this.cut) {
          if (this.aMx !== l.maxHp) { this.aMx = l.maxHp; this.aSeen = l.hp; } // (its health set anew from outside: made harder for more players after it was built)
          if (l.hp < this.aSeen) { const d = (this.aSeen - Math.max(0, l.hp)) * NUM.armLeak - body; this.aSeen = Math.max(0, l.hp); if (d > 0 && this.hp > 1) this.hp = this.toGate(Math.max(1, this.hp - d)); }
          if (l.hp <= 0) { this.breakArm(); if (this.state === 'fight' || this.state === 'stun') this.stunned(NUM.stun); else if (this.state === 'shift') this.stunDue = 1; G.ui.toast(`🏗️ 鉄球の腕が壊れて${this.def.name}が止まった！`, 'good'); } } this.hpS = this.hp;
      }
      breakArm() {
        if (this.cut) return; this.cut = true; this.armP.alive = false; const st = this.ps.st, j = this.J.p.stick; j.updateWorldMatrix(true, false); const e = j.getWorldPosition(V());
        for (const n of ['ramB', 'rodB', 'chain']) st[n].off = 2; this.throwOff(['stick'], 3.5, 4); const q = st.ball; q.off = 1; q.cp.copy(this.bl.p); this.J.p.ball.getWorldQuaternion(q.cq); q.v.copy(this.bl.v).clampLength(0, 9); q.v.y = Math.max(q.v.y, 1); q.w.set(1.5, 0, 1); q.thru = 1;
        FX().explosion(e, 2.6, 0xffb060, { decal: false }); FX().sparks(e, null, 40, SPARK, 11); FX().debris(e, this.J.M.pnt, 12, 0.3, 9); FX().debris(e, this.J.M.stl, 12, 0.24, 9); FX().smoke(e.clone(), 8, 1.8, SOOT, 1, 1.5); sfx('explosion', e, 1.2); sfx('impact', e, 'metal'); sfx('chain', 1.2, 1.0); sfx('hiss', e, 1.4); Pl().addShake(0.6);
      }
      // pieces of it torn off for good: out and up, and down through the floor
      throwOff(L, v, up) { const c0 = this.pos; for (const n of L) { const q = this.ps.st[n], j = this.J.p[n]; if (q.off) continue; j.updateWorldMatrix(true, false); j.getWorldPosition(q.cp); j.getWorldQuaternion(q.cq); q.off = 1; T1.subVectors(q.cp, c0).setY(0); if (T1.lengthSq() < 0.05) this.fwd(T1); T1.normalize(); q.v.copy(T1).multiplyScalar(v).setY(up || U.rand(6, 9)); q.w.set(U.rand(-3, 3), U.rand(-2, 2), U.rand(-3, 3)); q.thru = 0; } }
      flyOff(dt) {
        for (const n of NAMES) { const q = this.ps.st[n]; if (q.off !== 1) continue; q.v.y -= 20 * dt; q.cp.addScaledVector(q.v, dt); q.cq.premultiply(Q1.setFromEuler(E0.set(q.w.x * dt, q.w.y * dt, q.w.z * dt)));
          const f = q.rest !== undefined ? q.rest : n === 'ball' ? BR : 0.3; if (q.cp.y < f && !(q.hit && q.rest === undefined)) { const c = q.cp.clone().setY(0.05), big = n === 'ball'; FX().dust(c, UP, DUST, big ? 24 : 10); FX().debris(c.clone().setY(0.3), this.J.M.con, big ? 16 : 5, 0.3, big ? 9 : 5); FX().smoke(c.clone().setY(0.5), big ? 8 : 3, 1.6, DUST, 1.1, 1.3); sfx('impact', c, big ? 'stone' : 'metal'); if (big) { sfx('explosion', c, 1.0); Pl().addShake(0.5); } q.hit = 1; if (q.rest !== undefined) { q.cp.y = f; if (q.v.y < -3) { q.v.y *= -0.2; q.v.x *= 0.5; q.v.z *= 0.5; q.w.multiplyScalar(0.3); } else { q.v.set(0, 0, 0); q.w.set(0, 0, 0); } } }
          if (q.rest === undefined && q.cp.y < -6) q.off = 2; }
      }
      // over the floor on its tracks toward (dx, dz): they come round to it first - or to the other way, if that is nearer, and run in reverse
      drive(dx, dz, sp, dt) { const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; let e = U.wrapAngle(Math.atan2(dx, dz) - this.ty); if (Math.abs(e) > PI / 2 + 0.1) e = U.wrapAngle(e + PI); this.ty += clamp(e, -1.7 * dt * this.speedK, 1.7 * dt * this.speedK); const k = clamp(1.3 * Math.cos(e) - 0.3, 0, 1); this._go = k * sp; return this.stepMove(dx, dz, sp * k, dt); }
      turnTracks(want, r, dt) { let e = U.wrapAngle(want - this.ty); if (Math.abs(e) > PI / 2 + 0.2 && r < 3) e = U.wrapAngle(e + PI); this.ty += clamp(e, -r * dt, r * dt); }
      stepMove(dx, dz, sp, dt) {
        const ox = this.pos.x, oz = this.pos.z, hit = this.groundMove(dx, dz, sp, dt, NUM.radius);
        if (this.world.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.4)) { this.pos.x = ox; this.pos.z = oz; return true; } return hit; // (extra's last hall: not out over a hole)
      }
      apart(dt) { if (!(BS.list && BS.list.length > 1)) return; const ox = this.pos.x, oz = this.pos.z; for (const o of BS.list) if (o && o !== this && !o.dead && o.pos && !o.air) { const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d = Math.hypot(dx, dz) || 0.01, m = 4.0 + ((o.S && o.S.radius) || 2); if (d < m) { const q = Math.min(m - d, dt * 4.5); this.pos.x += dx / d * q; this.pos.z += dz / d * q; } } if (this.world.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.4)) { this.pos.x = ox; this.pos.z = oz; } }
      // ---- its arms. tip: where the ball's arm's end goes, round from ahead (+ to its left), how far off, how high; shr: the shear's points, and which way they look
      tip(a, r, y, k) { const t = this.tt; t.a = a; t.r = r; t.y = y; t.k = k; }
      shr(x, y, z, dx, dy, dz, k) { const t = this.st2; t.tip.set(x, y, z); t.dir.set(dx, dy, dz).normalize(); t.k = k; }
      rest(k) { const s = Math.sin(this.t * 0.9) * 0.2; if (this.cut) this.tip(0.5, 7, 7.2 + s, k); else this.tip(near(this.tp.a, 0.62), 6.0, 6.5 + s, k); if (this.hold) this.shr(-3.3, 3.6 - s, 4.6, -0.35, 0.72, 0.6, k); else this.shr(-3.3, 2.5 - s, 5.4, 0.18, -0.55, 0.8, k); this.T.jaw = this.hold ? 0.12 : 0.35 + 0.12 * Math.sin(this.t * 1.3); }
      tipW(o) { const a = this.tp.a + this.yaw; return o.set(this.pos.x + Math.sin(a) * this.tp.r, this.tp.y, this.pos.z + Math.cos(a) * this.tp.r); }
      // the ball held on a course: round, how far off, how high, from the house's middle. now: it is there this moment, and what it went through on
      // the way is kept (S) for what it strikes; else drawn there (k)
      ballAt(a, r, y, k) { const b = this.bl; b.set = k; b.a = a; b.r = r; b.y = y; }
      ballNow(a, r, y) { const b = this.bl, S = b.S; S.length = 0; const n = b.on ? Math.max(1, Math.ceil(Math.max(Math.abs(a - b.a) * r, Math.abs(r - b.r), Math.abs(y - b.y)) / 0.4)) : 1, a0 = b.on ? b.a : a, r0 = b.on ? b.r : r, y0 = b.on ? b.y : y; for (let i = 1; i <= n; i++) { const u = i / n, q = lerp(a0, a, u) + this.yaw, R = lerp(r0, r, u); S.push([this.pos.x + Math.sin(q) * R, lerp(y0, y, u), this.pos.z + Math.cos(q) * R, lerp(a0, a, u)]); } b.a = a; b.r = r; b.y = y; b.on = 1; b.set = 99; }
      // whether the ball has gone through them since the last step, their height as they stand or crouch
      struck(lim) { const P = Pl(), y0 = P.pos.y, y1 = y0 + (P.crouching ? 1.12 : 1.7); for (const q of this.bl.S) { if (lim && Math.abs(q[3]) > lim) continue; const d = Math.hypot(P.pos.x - q[0], P.pos.z - q[2]); if (d > BR + 0.3) continue; const h = Math.sqrt(Math.max(0, BR * BR - Math.max(0, d - 0.3) ** 2)); if (y1 > q[1] - h && y0 < q[1] + h) return q; } return null; }
      ballStep(dt) {
        const b = this.bl, t = this.tipW(T2), w = this.world; if (this.cut) return; const was = T3.copy(b.p);
        if (b.set) { const q = b.a + this.yaw; T1.set(this.pos.x + Math.sin(q) * b.r, b.y, this.pos.z + Math.cos(q) * b.r); if (b.set > 50) b.p.copy(T1); else b.p.lerp(T1, 1 - Math.exp(-b.set * dt)); if (dt > 0) b.v.subVectors(b.p, was).multiplyScalar(1 / dt).clampLength(0, 26); return; }
        b.on = 0; if (!(dt > 0)) return; b.v.y -= 22 * dt; b.v.multiplyScalar(Math.exp(-0.9 * dt)); b.p.addScaledVector(b.v, dt); const fl = !w.tiles || (w.floorBelow && w.floorBelow(b.p.x, 3, b.p.z) > -1); if (fl && b.p.y < BR) { b.p.y = BR; if (b.v.y < -4) { sfx('impact', b.p.clone(), 'stone'); FX().dust(b.p.clone().setY(0.1), UP, DUST, 8); } }
        T1.subVectors(b.p, t); const d = T1.length(); if (d > CHL) b.p.copy(t).addScaledVector(T1, CHL / d); b.v.subVectors(b.p, was).multiplyScalar(1 / dt).clampLength(0, 22);
      }

      // ---------------------------------------------------------------- the states
      updIntro(dt) {
        const k = (this.introT += dt), T = this.T, lk = this.look, P = Pl(); this.kP = 6; const S = SLEEP, on = k > 2.1, e = ease((k - 2.2) / 1.4);
        // dark; the lamp in the empty cab comes on; the starter turns over twice and dies, then the engine catches; its arms come up off the floor
        lk.lamp = k < 0.5 ? 0.12 : on ? 1 : 0.45 + 0.3 * Math.max(0, Math.sin(k * 31)) * (k % 0.8 > 0.35 ? 1 : 0); lk.hot = on ? lerp(0.3, 1.1, ease((k - 2.1) / 0.5)) : k > 0.8 ? 0.25 * Math.max(0, Math.sin(k * 9)) : 0; lk.smoke = on ? 1 : 0;
        const a0 = Math.atan2(S.tip.x, S.tip.z), r0 = Math.hypot(S.tip.x, S.tip.z); this.tip(lerp(a0, 0.62, e), lerp(r0, 6.0, e), lerp(S.tip.y, 6.5, e), 9); this.shr(lerp(S.sh.x, -3.3, e), lerp(S.sh.y, 2.5, e), lerp(S.sh.z, 5.4, e), lerp(S.sd.x, 0.18, e), lerp(S.sd.y, -0.55, e), lerp(S.sd.z, 0.8, e), 9);
        T.pitch = lerp(0.05, 0, e); T.roll = lerp(-0.015, 0, e); T.door = 0.12 * (1 - e);
        for (const [t0, n] of [[0.8, 1], [1.45, 2]]) if (k > t0 && this._st !== n && !(this._st > n)) { this._st = n; mach(this.pos.clone().setY(3), 'mMove'); sfx('hiss', this.pos.clone().setY(3), 0.4); this.puff(6); P.addShake(0.12); } if (k > 0.8 && k < 2.1) T.roll += 0.012 * Math.sin(k * 40);
        if (on && !this._s2) { this._s2 = 1; mach(this.pos.clone().setY(3), 'mRun'); sfx('rumble', 2.6, 1.1); sfx('explosion', this.pos.clone().setY(5), 0.5); this.puff(16); P.addShake(0.35); } if (on) T.roll += 0.008 * Math.sin(k * 47); if (k > 2.4 && !this._s3) { this._s3 = 1; sfx('chain', 1.2, 1.0); mach(this.pos.clone().setY(6), 'mMove'); }
        const r = ease((k - 3.75) / 0.35) * (1 - ease((k - 4.9) / 0.45)); if (r > 0) this.roarPose(r, k);
        if (!this._s4 && k > 3.95) { this._s4 = 1; this.bellow(1.4); P.addShake(0.6); VX().nova(this.pos.clone().setY(0), 11, 0.5, { style: 'shock', dome: false, ground: 0xc8c4b8 }); G.ui.banner && G.ui.banner(this.def.name, '— 解体が始まる —', true); }
        if (k > 5.3) { this.state = 'fight'; this.cd = 0.8; }
      }
      // both arms flung up, the house reared back, the doors thrown open on the fire
      roarPose(r, k) { const T = this.T; T.pitch = lerp(T.pitch, -0.1, r); T.roll += 0.02 * Math.sin(k * 23) * r; T.door = Math.max(T.door, 0.9 * r); T.jaw = lerp(T.jaw, 0.75 + 0.2 * Math.sin(k * 17), r); this.look.hot = Math.max(this.look.hot, 1 + 0.9 * r); this.look.smoke = 1; this.tip(near(this.tp.a, 0.5), lerp(6, 4.2, r), lerp(6.5, 11.6, r), 7); this.shr(-5.2, 6.6, 3.6, -0.35, 0.75, 0.45, 7); }
      bellow(v) { const p = this.pos.clone().setY(4); mach(p, 'mDie'); sfx('monster', p, 'roar', 0.3, v); sfx('hiss', p, 1.6); sfx('rumble', 1.4, v * 0.8); this.puff(14); }
      // soot out of both its pipes
      puff(n) { const J = this.J; J.p.hou.updateWorldMatrix(true, false); for (const s of [-1, 1]) { const p = V(s * 0.75, 4.0, -2.95).applyMatrix4(J.p.hou.matrixWorld); FX().smoke(p, n >> 1, 1.6, SOOT, 1.0, 1.9); if (n > 10) FX().sparks(p, UP, 6, SPARK, 5); } }
      beginShift(n) { this.phase = n; this.endAct(true); this.state = 'shift'; this.shiftT = 0; this.ventT = 0; this._sh = 0; this.speedK = n >= 3 ? 1.22 : 1.1; G.ui.toast(n === 2 ? `🏗️ ${this.def.name}のエンジンカバーが吹き飛んだ` : `🏗️ ${this.def.name}の機関部の扉が外れた`, 'warn'); }
      updShift(dt) {
        const k = (this.shiftT += dt), T = this.T, P = Pl(), s = ease(k / 0.5) * (1 - ease((k - 1.0) / 0.2)), r = ease((k - 1.05) / 0.3) * (1 - ease((k - 2.3) / 0.5)); this.kP = k > 1 ? 13 : 7;
        // it seizes, shaking, its arms drawn in over it; the pressure goes, and something goes with it
        T.roll = 0.03 * Math.sin(k * 52) * s; T.pitch = 0.09 * s; this.look.hot = 1 + 1.3 * s + 0.6 * r; this.look.lamp = s > 0.3 ? 0.3 + 0.7 * (Math.sin(k * 37) > 0 ? 1 : 0) : 1; this.look.smoke = 1; if (s > 0) { this.tip(near(this.tp.a, 0.3), 5.0, 5.2, 7); this.shr(-2.6, 1.9, 4.4, 0.2, -0.6, 0.7, 7); if (Math.random() < dt * 18) FX().sparks(this.coreW(T2).clone(), null, 4, SPARK, 6); } if (r > 0) this.roarPose(r, k);
        if (!this._sh && k > 1.05) { this._sh = 1; const c = this.phase === 2 ? this.J.p.hood.getWorldPosition(V()) : this.coreW(V()); this.throwOff(this.phase === 2 ? ['hood'] : ['doorL', 'doorR'], this.phase === 2 ? 5 : 8, this.phase === 2 ? 11 : 6); FX().explosion(c, 3.6, 0xffb060, { decal: false }); FX().sparks(c, null, 34, SPARK, 11); FX().debris(c, this.J.M.pnt, 14, 0.34, 10); FX().smoke(c.clone(), 8, 2, SOOT, 1.4, 1.8); VX().nova(this.pos.clone().setY(0), 13, 0.5, { style: 'shock', dome: false, ground: 0xc8c4b8 }); P.addShake(0.7); sfx('explosion', c, 1.3); this.bellow(1.5); }
        if (k > 2.9) { this.state = 'fight'; if (this.stunDue) { this.stunDue = 0; this.stunned(NUM.stun); } else { this.recover(0.5); this.cd = 0.5; } }
      }
      coreW(o) { this.J.p.core.updateWorldMatrix(true, false); return this.J.p.core.getWorldPosition(o); }
      stunned(t) { this.endAct(true); this.ventT = 0; this.state = 'stun'; this.stunT = this.stunN = t; this.cd = NUM.cd[this.phase - 1]; this.hold = false; mach(this.pos.clone().setY(3), 'mDie'); sfx('hiss', this.pos.clone().setY(3), 1.5); }
      updStun(dt) {
        const T = this.T, k = (this.stunT -= dt), d = (1 - ease(1 - k / 0.7)) * ease((this.stunN - k) / 0.35), t = this.stunN - k; this.kP = 7;
        T.pitch = 0.085 * d; T.roll = (0.05 + 0.012 * Math.sin(this.t * 2)) * d; T.jaw = lerp(0.35, 0.8, d); this.look.hot = 1.5 + 0.35 * Math.sin(this.t * 11); this.look.lamp = Math.sin(this.t * 19) + Math.sin(this.t * 7.3) > 0.4 ? 0.9 : 0.15; this.look.smoke = 0.8;
        if (d > 0.05) { if (this.cut) this.tip(1.15, 7, lerp(7, 3.0, d), 3.5); else this.tip(near(this.tp.a, 1.0), 6.6, lerp(6.5, 3.9, d), 3.5); this.shr(-3.2, lerp(2.5, 0.6, d), 5.3, 0.1, -0.85, 0.45, 3.5); }
        if (Math.random() < dt * 12) FX().sparks(this.coreW(T2).clone().add(V(U.rand(-0.8, 0.8), U.rand(-0.6, 0.6), 0.3)), null, 3, SPARK, 4); if (this.cut && Math.random() < dt * 8) { this.J.p.boom.updateWorldMatrix(true, false); FX().sparks(V(0, -L1, 0).applyMatrix4(this.J.p.boom.matrixWorld), null, 4, SPARK, 4); } if (Math.random() < dt * 6) FX().smoke(this.coreW(T2).clone(), 1, 1.2, 0x8a8680, 0.9, 1.3); void t;
        if (k <= 0) { this.state = 'fight'; mach(this.pos.clone().setY(3), 'mRun'); this.puff(12); this.recover(0.7); if (this.cut) this.grabBeam(); }
      }
      // ---- the girder: pulled up out of the floor beside it into the jaws, and let go again
      grabBeam() { if (this.hold) return; const q = this.ps.st.beam; q.off = 0; this.hold = true; this.bm.rise = 0; this.sh.tip.copy(this.st2.tip); const c = this.jawW(V()).setY(0.1); if (!this.world.tiles || this.floorUnder(c.x, c.z, 0.3)) { FX().debris(c, this.J.M.con, 14, 0.3, 8); FX().dust(c, UP, DUST, 14); } sfx('impact', c, 'metal'); sfx('breakObj', c, 'stone'); }
      dropBeam() { if (!this.hold) return; this.hold = false; this.throwOff(['beam'], 2.5, 2); }
      updBeam(dt) { const b = this.bm; if (this.hold) b.rise = Math.min(1, b.rise + dt * 2.6); this.ps.hold = this.hold; this.flyOff(dt); }
      jawW(o) { const a = this.sh.tip, s = Math.sin(this.yaw), c = Math.cos(this.yaw); return o.set(this.pos.x + a.x * c + a.z * s, a.y, this.pos.z - a.x * s + a.z * c); }

      // ---------------------------------------------------------------- choosing
      choose(dh) {
        const free = !BS.bigFree || BS.bigFree(this), since = (k) => this.t - (this.lastAt[k] ?? -99);
        const list = BS.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (a.arm === undefined || a.arm === (this.cut ? 2 : 1)) && (free || !a.heavy) && !(a.gap && since(a.k) < a.gap) && !(a.k === 'charge' && this.openLen(this.pos, this.dirTo(Pl().pos).clone(), 9, 2) < 8)), dh);
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.k === this.lastK ? 0.2 : 1) * (a.heavy && BS.heavyMul ? BS.heavyMul() : 1); let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0]; for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } } this.startAct(pick);
      }
      startAct(spec) { this.act = Object.assign({ t: 0, step: 0 }, spec); this.lastK = spec.k; this.lastAt[spec.k] = this.t; this.ventT = 0; }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      endAct(quiet) { const a = this.act; this.act = null; this.bk.fill(0); this.bl.set = 0; if (Math.abs(this.A.tw) > PI) { const n = Math.round(this.A.tw / (PI * 2)) * PI * 2; this.A.tw -= n; this.tp.a -= n; } if (a && quiet) { BS.callOff(this); for (const c of this.junk) if (c.mode === 'hand') c.mode = 'off'; } if (!quiet) { this.cd = NUM.cd[Math.min(2, this.phase - 1)]; if (a && a.vent) this.ventT = a.vent; } }
      end(cd) { this.endAct(true); this.cd = cd ?? NUM.cd[Math.min(2, this.phase - 1)]; } // (multiboss.js calls it on one of a group that must wait)
      runAct(dt) {
        const a = this.act, rate = this.atkRate(); G.fx.teleK = rate; let done = false;
        try { a.t += dt * rate; done = this['a_' + a.k] ? this['a_' + a.k](a, dt * rate, dt) : true; } finally { G.fx.teleK = 1; }
        if (done && this.act === a) this.endAct(false);
      }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src || 'melee', pos, elem); }
      fwd(o) { return (o || T1).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      push(from, h, up) { const P = Pl(), d = T4.copy(P.pos).sub(from).setY(0); if (d.lengthSq() < 0.01) this.fwd(d); d.normalize(); P.vel.addScaledVector(d, h); P.vel.y = Math.max(P.vel.y, up); }
      arenaClamp(p, m) { const w = this.world; m = m || 3; p.x = clamp(p.x, m, w.W - m); p.z = clamp(p.z, m, (w.arenaD || w.D) - m); return p; }
      floorUnder(x, z, r) { const w = this.world; if (!w.tiles || !w.floorBelow) return true; for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!(w.floorBelow(x + dx, 3, z + dz) > -1)) return false; return true; }
      openLen(o, f, L, side, y) { const w = this.world; let l = L; if (w.raycast) for (const q of side ? [-side, 0, side] : [0]) { const h = w.raycast(T2.set(o.x + f.z * q, y || 1.2, o.z - f.x * q), f, L, { bars: true }); if (h) l = Math.min(l, h.t); } if (w.tiles && side) { let k = 1; while (k < l && this.floorUnder(o.x + f.x * k, o.z + f.z * k, 1.4)) k += 0.8; l = Math.min(l, k); } return l; }
      // a wall between c and the one looked at
      shut(c, y) { const w = this.world, P = Pl(); if (!w.raycast) return false; T2.set(c.x, (c.y || 0) + (y ?? 1.1) + this.floorOf(), c.z); T3.set(P.pos.x, P.pos.y + 1, P.pos.z).sub(T2); const d = T3.length(); if (d < 0.6) return false; const h = w.raycast(T2, T3.divideScalar(d), d); return !!(h && h.t < d - 0.4); }
      // a shock running out from c over the floor: o keeps where it is; called each step, true while it runs
      ringOut(o, c, R, T, r0, dmg) { const P = Pl(), rf = R * Math.min(1, o.t / T); if (o.t > T * 1.03) return false; this.area(() => { const d = hd(P.pos, c); if (!o.hitP && d > r0 && d < R && Math.abs(d - rf) < 0.85 && this.over() < 0.6 && !this.shut(c, 0.5)) { o.hitP = true; this.hit(dmg, 'aoe', c.clone(), null); P.vel.y = Math.max(P.vel.y, 3); } }, o, 0, { hitP: false }, 0.6); return true; }
      ringShow(c, R, T) { VX().nova(c.clone(), R, T / this.atkRate(), { style: 'shock', dome: false, ground: 0xffc080, lin: true, hw: 0.8 }); }
      knock(q, d) { const P = Pl(), r = T4.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize(); P.vel.addScaledVector(r, 6); P.vel.x += r.z * 9 * d; P.vel.z -= r.x * 9 * d; P.vel.y = Math.max(P.vel.y, 4.5); sfx('impact', P.pos.clone(), 'flesh'); void q; }

      // ---------------------------------------------------------------- the attacks
      // swing: the ball swung round before it at the height of a head (crouch under it, or be nearer or farther than it goes). Back again in its last form
      a_swing(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? 1.0 : a.wind, SW = 0.62; if (this.cut) return true; const fy = this.swingY(a, W), d = a.dir || (a.dir = -1), Y = fy + 1.28 + BR;
        if (a.R === undefined || a.t < W - 0.45) a.R = clamp(this.playerDistH(), 5.6, 8.9);
        this.shr(-3.4, 6.0, 2.4, -0.25, 0.75, 0.5, 6);
        if (a.t < W) {
          this.face(P.pos, rdt, a.t < W - 0.45 ? 2.8 : 0); const e = ease(a.t / W * 1.25), th = -d * 2.0; T.tw = th * 0.45 * e; T.roll = d * 0.035 * e; T.pitch = -0.03 * e; this.tip(near(this.tp.a, lerp(near(th, this.tp.a), th, 1)), a.R - 2.2, fy + 4.9, 7); this.ballAt(th, a.R, lerp(4.5, Y, e), lerp(3, 16, e)); this.tt.a = th;
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(fy), 10.4, W - a.t, COL.duck, [this.yaw, 1.5]); mach(this.pos.clone().setY(4), 'mWind'); sfx('chain', 1.0, 0.9); } else G.fx.teleMove(a.tc, this.pos.clone().setY(fy), this.yaw); return false;
        }
        const s = (a.t - W) / SW;
        if (s <= 1) {
          this.kP = 22; const e = s * s * (3 - 2 * s) * 0.6 + s * 0.4, th = d * lerp(-2.0, 1.8, e); T.tw = th * 0.55; T.roll = -d * 0.05; this.tip(th + d * 0.12, a.R - 2.2, fy + 4.6, 40); if (!a.sw) { a.sw = 1; this.bl.on = 0; sfx('whoosh', 0.55, 1.5); mach(this.pos.clone().setY(4), 'mRun'); } this.ballNow(th, a.R, Y);
          this.each(a, a.n || 1, { hitP: false }, () => { if (a.hitP || this.shut(this.pos, 1.8)) return; const q = this.struck(1.5); if (q) { a.hitP = true; this.hit(a.dmg, 'melee', V(q[0], q[1], q[2]), null); this.knock(q, d); } }); if (Math.random() < 0.6) FX().dust(this.bl.p.clone().setY(fy + 0.1), UP, DUST, 2); return false;
        }
        if ((a.n || 1) < (this.phase >= 3 ? 2 : 1)) { a.n = (a.n || 1) + 1; a.t = 0; a.dir = -d; a.tc = null; a.hitP = false; a.sw = 0; a.fy = undefined; return false; }
        if (s < 1.5) { T.tw = d * 0.8; this.tip(d * 1.5, 6, 6, 3); } return a.t > W + SW + a.rec;
      }
      // drop: the ball hauled up behind it and whipped over onto the circle; the shock of it runs out over the floor (out of the circle, then jump)
      a_drop(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? 1.05 : a.wind, HITT = 0.2; if (this.cut) return true;
        if (!a.c) { const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1, R = clamp(d, 4.9, 8.9); a.c = this.arenaClamp(V(this.pos.x + dx / d * R, 0, this.pos.z + dz / d * R), 1.5); a.c.y = this.landY(a.c); a.tc = this.mark(a.c.clone(), a.r, W + HITT, COL.phys, 2.8); mach(this.pos.clone().setY(4), 'mWind'); sfx('chain', 1.2, 1.0); }
        const c = a.c, R = Math.max(2, hd(c, this.pos)), th = U.wrapAngle(Math.atan2(c.x - this.pos.x, c.z - this.pos.z) - this.yaw); this.shr(-3.8, 2.2, 4.4, -0.2, -0.5, 0.7, 6);
        if (a.t < W) { this.face(c, rdt, 3); const e = ease(a.t / W * 1.2); T.tw = th; T.pitch = -0.11 * e; this.tip(near(this.tp.a, th), lerp(5, 1.8, e), lerp(8, 13.0, e), 6); this.ballAt(th, lerp(6, -1.1, e), lerp(5, 12.2, e), lerp(3, 12, e)); this.bl.on = 0; return false; }
        const u = (a.t - W) / HITT, q = Math.min(1, u); this.kP = 26; T.tw = th; T.pitch = 0.1; this.tip(near(this.tp.a, th), lerp(1.8, R - 1.5, q), lerp(13, c.y + 4.0, q * q), 45); this.ballNow(th, lerp(-1.1, R, Math.sqrt(q)), lerp(12.2, c.y + BR * 0.86, q * q)); if (u < 1) { if (!a.sw) { a.sw = 1; sfx('whoosh', 0.42, 1.5); } return false; }
        const down = a.t - W - HITT;
        if (!a.land) {
          a.land = 1; a.ro = { t: 0, hitP: false }; this.ringShow(c, a.ring, 0.72); VX().quake && VX().quake(c.clone(), a.r, this.fwd(T1).clone()); FX().dust(c, UP, DUST, 26); FX().debris(V(c.x, c.y + 0.4, c.z), this.J.M.con, 22, 0.32, 9); FX().sparks(V(c.x, c.y + 0.4, c.z), null, 16, SPARK, 8); for (let i = 0; i < 6; i++) FX().smoke(V(c.x + Math.sin(i) * 1.5, c.y + 0.4, c.z + Math.cos(i) * 1.5), 3, 1.6, DUST, 1.1, 1.3); sfx('impact', c.clone(), 'stone'); sfx('explosion', c.clone(), 1.2); P.addShake(Math.max(0.2, 0.9 - hd(P.pos, c) * 0.03));
          this.area(() => { if (hd(P.pos, c) < a.r && this.felt(c, a.r, 3)) { this.hit(a.dmg, 'aoe', c.clone(), null); this.push(c, 9, 5); a.ro.hitP = true; } }, a.ro, 0, { hitP: false });
        }
        a.ro.t = down; if (!a.ro.out) a.ro.out = !this.ringOut(a.ro, c, a.ring, 0.72, a.r, NUM.dmg.ring); T.roll = 0.03 * Math.sin(down * 40) * Math.exp(-down * 6);
        if (a.ro.out && down > 0.75 && (a.n || 1) < (this.phase >= 3 ? 2 : 1)) { a.n = 2; a.t = 0; a.c = null; a.land = a.sw = 0; a.tc = null; return false; }
        if (down > 0.6) { this.bl.set = 0; this.kP = 4; this.rest(3); T.pitch = 0; } return down > a.rec && a.ro.out;
      }
      // spin: the house set going round and round on its race, the ball out at the end of it: first high over the heads, then down in the band that
      // is marked; up again, and down in the other (step over from one to the other). The heat of it opens the doors after
      a_spin(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, HOT = 1.55, SW = 1.1, ST = this.phase >= 3 ? [0, 1, 0] : [1, 0], per = HOT + SW, TT = W + ST.length * HOT + (ST.length - 1) * SW; if (this.cut) return true;
        if (a.an === undefined) { a.an = this.tp.a; a.om = 0; a.br = BMID[ST[0]]; a.by = 5; a.c = this.pos.clone().setY(0); a.tw0 = a.an; mach(this.pos.clone().setY(4), 'mCharge'); sfx('chain', 1.6, 1.0); sfx('rumble', TT / this.atkRate(), 0.7); }
        const out = a.t > TT, om = out ? 7.2 * Math.max(0, 1 - (a.t - TT) / 1.0) : 7.2 * ease(a.t / W); a.an += om * rdt; let live = null, lb = ST[0]; this.bk.fill(0);
        for (let i = 0; i < ST.length; i++) { const t0 = W + i * per, lead = i ? SW + HOT * 0.35 : W; if (a.t >= t0 && a.t < t0 + HOT) { live = i; this.bk[ST[i]] = 1 + Math.min(1, (a.t - t0) * 9); } else if (a.t < t0 && a.t > t0 - lead) this.bk[ST[i]] = Math.max(this.bk[ST[i]], (a.t - t0 + lead) / lead); if (a.t > t0 - (i ? SW : W)) lb = ST[i]; }
        const nx = Math.ceil((a.t - W) / per), tn = W + Math.max(0, nx) * per - a.t, low = live !== null || (!out && nx < ST.length && tn < 0.3); a.br = damp(a.br, BMID[lb], 5, rdt); a.by = damp(a.by, low ? BR + 0.22 : 4.9, low ? 14 : 7, rdt);
        // (the bands lie on the hall's floor: one who stands up on something in a band that is coming has a mark of their own, up there)
        { const i = Math.max(0, nx); if (i < ST.length && a.up !== i && this.world.floorBelow) { const y = this.world.floorBelow(P.pos.x, P.pos.y + 0.35, P.pos.z), d = hd(P.pos, a.c), b = BANDS[ST[i]]; if (tn > 0.35 && tn < (i ? SW : W) && y > 0.3 && y < 2.2 && d > b[0] - 0.5 && d < b[1] + 0.5) { a.up = i; G.fx.telegraph(V(P.pos.x, y, P.pos.z), 1.3, tn, COL.phys); } } }
        this.kP = 40; T.tw = a.an - a.tw0 * ease(1 - a.t); T.roll = 0.03 * Math.sin(a.an * 1.0) * (om / 7.2); T.pitch = -0.02; this.tip(a.an + 0.22 * om / 7.2, Math.min(7.9, a.br - 1.7), a.by + 2.55, a.t < 0.5 ? 9 : 45); this.shr(-3.0, 4.6, 3.4, -0.3, 0.4, 0.8, 8); this.look.hot = 1 + 0.8 * ease(a.t / TT); this.look.smoke = 1;
        if (a.t < 0.45 || (out && om < 2)) { if (!out) this.ballAt(a.an, a.br, a.by, lerp(4, 30, ease(a.t / 0.45))); else this.bl.set = 0; if (!out) this.bl.on = 0; } else this.ballNow(a.an, a.br, a.by);
        if (live !== null) {
          const o = (a.H = a.H || [])[live] || (a.H[live] = { hitP: false }); if (!o.snd) { o.snd = 1; sfx('whoosh', 0.9, 1.6); P.addShake(0.25); } a.ws = (a.ws || 0) + rdt; if (a.ws > 0.44) { a.ws = 0; sfx('whoosh', 0.5, 1.2); }
          this.area(() => { if (o.hitP || this.shut(a.c, 1.2)) return; const q = this.struck(), d = hd(P.pos, a.c), b = BANDS[ST[live]]; if (q && d > b[0] && d < b[1]) { o.hitP = true; this.hit(a.dmg, 'aoe', P.pos.clone(), null); this.knock(q, 1); } }, o, 0, { hitP: false }); if (Math.random() < rdt * 30) { FX().dust(this.bl.p.clone().setY(0.1), UP, DUST, 3); if (Math.random() < 0.3) FX().sparks(this.bl.p.clone().setY(0.2), null, 2, SPARK, 4); }
        }
        return a.t > TT + 1.0;
      }
      // charge: its tracks brought round and run flat out along the line (be off it). Into a wall: it stalls. In its last form twice
      a_charge(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? a.wind * 0.85 : a.wind, SP = 19, LK = 0.85, TIP = 4.0; if (!this.cut) this.tip(near(this.tp.a, 1.9), 5.0, 9.2, 5); this.shr(-3.2, 5.2, 3.2, -0.2, 0.6, 0.7, 6);
        if (a.t < W) {
          const e = ease(a.t / W * 1.2); if (a.t < W - LK) this.face(P.pos, rdt, 4.5); else if (!a.tl) { const f = this.fwd(V()).clone(), o = this.pos.clone().setY(0), wall = this.openLen(o, f, 42, 2.1); let l = Math.max(2, Math.min(wall - 2, Math.max(14, this.playerDistH() + 9))); if (!this.world.tiles && wall < 42 && wall - TIP - l < 5) l = wall; a.f = f; a.len = l; a.tl = G.fx.teleLine(o.clone().addScaledVector(f, 0.5), o.clone().addScaledVector(f, Math.min(wall + (this.floorOf() > 0 ? 1.4 : 0), l + TIP)), a.wid, W - a.t, COL.phys); mach(this.pos.clone().setY(3), 'mCharge'); this.puff(14); }
          const tw = this.yaw; this.ty += clamp(U.wrapAngle(tw - this.ty), -5 * rdt, 5 * rdt); T.pitch = -0.05 * e; T.tp = -0.035 * e; T.roll = 0.012 * Math.sin(a.t * 50) * e; this.look.smoke = 1; this.look.hot = 1 + 0.6 * e; if (Math.random() < rdt * 20 * e) { const s = Math.random() < 0.5 ? -1 : 1, q = this.fwd(T2), p = V(this.pos.x + q.z * s * TRX - q.x * 2.8, 0.15, this.pos.z - q.x * s * TRX - q.z * 2.8); FX().dust(p, UP, DUST, 3); FX().sparks(p, null, 1, SPARK, 4); } return false;
        }
        if (!a.end) {
          a.went = a.went || 0; const ox = this.pos.x, oz = this.pos.z, s = a.t - W, bl = this.stepMove(a.f.x, a.f.z, SP * ease(s / 0.25 + 0.22), rdt); a.went += Math.hypot(this.pos.x - ox, this.pos.z - oz); this.ty = this.yaw; this.kP = 16; T.pitch = 0.05; T.tp = 0.01 * Math.sin(s * 30); T.roll = 0.02 * Math.sin(s * 21); this.look.hot = 1.6; this.look.smoke = 1;
          if (!a.go) { a.go = 1; sfx('whoosh', 0.4, 1.4); sfx('rumble', 1.1, 1.5); mach(this.pos.clone().setY(2), 'mRun'); }
          this.each(a, a.n || 1, { hitP: false }, () => { const x = P.pos.x - this.pos.x, z = P.pos.z - this.pos.z, al = x * a.f.x + z * a.f.z, si = x * a.f.z - z * a.f.x; if (!a.hitP && al > -2.6 && al < TIP - 0.2 && Math.abs(si) < a.wid / 2 - 0.1 && P.pos.y < 3.6) { a.hitP = true; this.hit(a.dmg, 'melee', this.pos.clone().setY(1.5), null); P.vel.addScaledVector(a.f, 9).addScaledVector(T4.set(a.f.z, 0, -a.f.x), 11 * (si >= 0 ? 1 : -1)); P.vel.y = Math.max(P.vel.y, 6); sfx('impact', P.pos.clone(), 'flesh'); } });
          for (const q of [-1, 1]) if (Math.random() < rdt * 26) { const p = V(this.pos.x + a.f.z * q * TRX - a.f.x * 2.4, 0.2, this.pos.z - a.f.x * q * TRX - a.f.z * 2.4); FX().smoke(p, 2, 1.2, DUST, 1.0, 1.0); FX().debris(p, this.J.M.con, 1, 0.16, 5); } P.addShake(rdt * Math.max(0, 1.6 - this.playerDistH() * 0.06));
          const h = !this.world.tiles && this.world.raycast ? [-1.9, 0, 1.9].map((q) => this.world.raycast(T2.set(this.pos.x + a.f.z * q, 1.3, this.pos.z - a.f.x * q), a.f, TIP, { bars: true })).find((q) => q && q.t < TIP - 0.5) : null;
          if (h && a.went > 0.5) { const c = this.pos.clone().addScaledVector(a.f, h.t).setY(1.5); FX().debris(c.clone(), this.J.M.con, 24, 0.35, 10); FX().debris(c.clone(), this.J.M.stl, 10, 0.25, 9); for (let i = 0; i < 5; i++) FX().smoke(c.clone().add(V(U.rand(-2, 2), U.rand(0, 2), U.rand(-2, 2))), 4, 2, DUST, 1.4, 1.5); FX().sparks(c.clone(), null, 30, SPARK, 10); sfx('impact', c.clone(), 'metal'); sfx('explosion', c.clone(), 1.3); P.addShake(0.8); G.ui.toast(`💫 ${this.def.name}が壁に激突して止まった！`, 'good'); this.stunned(NUM.crash); return false; }
          if ((bl && a.went > 1) || a.went >= a.len || a.t > W + 4) { a.end = a.t; a.v = bl ? 0 : SP * 0.7; } return false;
        }
        const s = a.t - a.end, e = Math.max(0, 1 - s / 0.55); if (e > 0 && a.v) { this.stepMove(a.f.x, a.f.z, a.v * e * e, rdt); if (Math.random() < 0.5) FX().sparks(this.pos.clone().addScaledVector(a.f, -2).setY(0.1), null, 2, SPARK, 4); } T.pitch = 0.09 * Math.sin(clamp(s / 0.7, 0, 1) * PI); T.tp = 0.05 * Math.sin(clamp(s / 0.6, 0, 1) * PI); if (s > 0.35) this.face(P.pos, rdt, 3);
        if (s > 0.8 && this.phase >= 3 && (a.n || 1) < 2) { a.n = 2; a.t = 0; a.end = 0; a.went = 0; a.go = 0; a.tl = null; a.hitP = false; return false; } return s > 0.8 + a.rec;
      }
      // pivot: one track ahead, the other back: the whole of it thrown round on the spot, its weight behind sweeping what stands close (get away from it)
      a_pivot(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, SW = 0.8; if (!this.cut) this.tip(near(this.tp.a, 0.4), 3.6, 11.4, 6); this.shr(-4.0, 1.6, 4.6, -0.5, -0.1, 0.8, 7); this.look.smoke = 1;
        if (a.t < W) { if (!a.tc) { a.tc = this.mark(this.pos.clone().setY(0), a.r, W, COL.phys, 3.4); a.d = Math.random() < 0.5 ? -1 : 1; mach(this.pos.clone().setY(2), 'mWind'); this.puff(10); } const e = ease(a.t / W); this.yaw -= a.d * 0.35 * rdt * e; this.ty -= a.d * 0.35 * rdt * e; T.roll = a.d * 0.05 * e; T.tp = 0.01 * Math.sin(a.t * 50) * e; return false; }
        const s = (a.t - W) / SW;
        if (s < 1) { this.kP = 20; const q = a.d * PI * 2 * rdt / SW; this.yaw = U.wrapAngle(this.yaw + q); this.ty += q; T.roll = -a.d * 0.06; T.tw = -a.d * 0.25; if (!a.go) { a.go = 1; sfx('whoosh', 0.45, 1.5); sfx('stoneGrind', this.pos.clone(), 0.8); P.addShake(Math.max(0.1, 0.5 - this.playerDistH() * 0.03)); } for (let i = 0; i < 2; i++) { const an = Math.random() * 6.28; FX().dust(V(this.pos.x + Math.sin(an) * 3.4, 0.1, this.pos.z + Math.cos(an) * 3.4), UP, DUST, 3); if (Math.random() < 0.4) FX().sparks(V(this.pos.x + Math.sin(an) * 2.6, 0.1, this.pos.z + Math.cos(an) * 2.6), null, 2, SPARK, 5); }
          if (s < 0.75) this.area(() => { if (!a.hitP && hd(P.pos, this.pos) < a.r && P.pos.y < 3.2 && !this.shut(this.pos, 1.2)) { a.hitP = true; this.hit(a.dmg, 'aoe', this.pos.clone().setY(1.5), null); this.push(this.pos, 13, 5); sfx('impact', P.pos.clone(), 'flesh'); } }, a, 0, { hitP: false }); return false; }
        T.roll = a.d * 0.03 * Math.exp(-(s - 1) * 5); return a.t > W + SW + a.rec;
      }
      // shear: drawn back wide open, and shot out along the line (off it to the side); again at once, as often as its form is high
      a_shear(a, dt, rdt) {
        const P = Pl(), T = this.T, n = a.n || 1, N = Math.min(3, this.phase + (this.cut ? 1 : 0)), W = n > 1 ? 0.85 : a.wind, LK = 0.5, SN = 0.13; this.dropBeam(); if (!this.cut) this.tip(near(this.tp.a, 1.1), 5.4, 8.4, 5);
        if (a.t < W) {
          const e = ease(a.t / (W * 0.75)); if (a.t < W - LK) { this.face(P.pos, rdt, 5); } else if (!a.f) { a.f = this.fwd(V()).clone(); a.o = this.pos.clone().setY(0); a.y = this.floorOf(); a.L = Math.min(9.6, this.openLen(a.o, a.f, 9.6, 0, a.y + 1.2) + 0.3); a.tl = G.fx.teleLine(a.o.clone().addScaledVector(a.f, 2.4), a.o.clone().addScaledVector(a.f, a.L), a.wid, W - a.t, COL.phys); mach(this.pos.clone().setY(3), 'mMove'); }
          T.tw = -0.3 * e; T.pitch = -0.04 * e; T.jaw = lerp(0.35, 1.0, e); this.shr(-2.5, 3.5, 4.0, 0.25, -0.3, 0.9, 9); return false;
        }
        const s = a.t - W, D = a.L - 0.9, g = ease(s / SN), b = ease((s - 0.3) / 0.35); this.kP = 24; T.tw = lerp(-0.3, 0.28, g) * (1 - b * 0.6); T.pitch = 0.07 * g * (1 - b); T.jaw = lerp(1.0, 0.02, ease((s - SN * 0.7) / 0.07)); this.shr(lerp(-2.5, 0, g) - 2 * b, lerp(3.5, 1.05 + a.y, g) + 1.6 * b, lerp(4.0, D, g) - 3.2 * b, 0.12, -0.16, 1, b > 0 ? 8 : 48);
        if (!a.go) { a.go = 1; sfx('whoosh', 0.3, 1.5); } if (s > SN && !a.cl) { a.cl = 1; const c = this.jawW(V()); sfx('impact', c, 'metal'); FX().sparks(c, null, 14, SPARK, 7); P.addShake(Math.max(0.05, 0.35 - hd(P.pos, c) * 0.03)); }
        if (s < SN + 0.1) this.each(a, n, { hitP: false }, () => { const x = P.pos.x - a.o.x, z = P.pos.z - a.o.z, al = x * a.f.x + z * a.f.z, si = x * a.f.z - z * a.f.x; if (!a.hitP && al > 2.4 && al < Math.min(a.L, 3.5 + (a.L - 3.5) * g + 0.5) && Math.abs(si) < a.wid / 2 && P.pos.y < a.y + 2.6 && !this.shut(a.o, 1.2)) { a.hitP = true; this.hit(a.dmg, 'melee', this.jawW(V()), null); P.vel.addScaledVector(a.f, 6).addScaledVector(T4.set(a.f.z, 0, -a.f.x), 6 * (si >= 0 ? 1 : -1)); P.vel.y = Math.max(P.vel.y, 4); sfx('impact', P.pos.clone(), 'flesh'); } });
        if (s > 0.5 && n < N) { a.n = n + 1; a.t = 0; a.f = null; a.go = a.cl = 0; a.hitP = false; return false; } return s > 0.5 + a.rec;
      }
      // hurl: a piece of the floor torn up with the shear, or a bundle that lay there, and flung (out of the circles)
      a_hurl(a, dt, rdt) {
        const P = Pl(), T = this.T, N = this.phase + 1, CY = 1.12, i = Math.min(N - 1, Math.floor(a.t / CY)), k = a.t - i * CY; this.face(P.pos, rdt, 2.4); this.dropBeam(); if (!this.cut) this.tip(near(this.tp.a, 1.0), 5.4, 8.6, 5);
        if (i < N && a.t < N * CY) {
          const dn = ease(k / 0.3), up = ease((k - 0.36) / 0.34), th = ease((k - 0.72) / 0.14); T.pitch = 0.05 * dn * (1 - up) - 0.05 * up + 0.09 * th; T.tw = lerp(-0.45, -0.75, up) * (1 - th) + 0.4 * th; T.jaw = k < 0.3 ? 0.9 : 0.3; this.shr(lerp(lerp(-3.9, -4.6, up), -0.6, th), lerp(lerp(3.4 - 2.9 * dn, 6.8, up), 6.2, th), lerp(lerp(4.6, 1.6, up), 6.0, th), lerp(-0.1, 0.2, th), lerp(-0.9, 0.75, up) - 0.5 * th, 0.5 + 0.5 * th, th > 0 ? 30 : 11);
          if (a.g !== i && k > 0.32) { a.g = i; const c = this.junk.find((q) => q.mode === 'off'), g = this.jawW(V()).setY(0.1); a.cur = c; if (c) { c.mode = 'hand'; c.p.copy(g); c.q.set(0, this.yaw, 0); FX().debris(g, this.J.M.con, 12, 0.3, 7); FX().dust(g, UP, DUST, 12); sfx('breakObj', g, 'stone'); sfx('impact', g, 'metal'); } }
          if (a.th !== i && k > 0.82) { a.th = i; const c = a.cur; if (c && c.mode === 'hand') { const to = P.pos.clone().setY(0).addScaledVector(T4.copy(P.vel).setY(0), i % 2 ? 0.3 : 0.08); this.arenaClamp(to, 1.5); to.y = this.landY(to); c.mode = 'fly'; c.fr = c.p.clone(); c.to = to; c.t = 0; c.T = a.air; c.arc = this.world.arcRoom ? this.world.arcRoom(c.fr, to, 3, 0.6, 0.4) : 3; c.dmg = a.dmg; c.r = a.r; c.tc = this.mark(to.clone(), a.r, a.air, COL.phys, 3); if (BS.loose) BS.loose(c.tc); sfx('whoosh', 0.5, 1.2); mach(this.pos.clone().setY(4), 'mMove'); } }
          return false;
        }
        return a.t > N * CY + a.rec + 0.5;
      }
      updJunk(dt) {
        const P = Pl(), rate = this.atkRate();
        for (const c of this.junk) {
          if (c.mode === 'off') { c.p.y = GONE; continue; }
          if (c.mode === 'hand') { this.jawW(c.p); c.p.y = Math.max(0.3, c.p.y - 0.3); c.q.x += dt; continue; }
          const was = T1.copy(c.p); c.t += dt * rate; const u = Math.min(1, c.t / c.T); c.p.lerpVectors(c.fr, c.to, u); c.p.y += 4 * u * (1 - u) * c.arc; c.q.x += dt * 5; c.q.z += dt * 2.4; const d = T2.subVectors(c.p, was), l = d.length(); let stop = u >= 1;
          if (!stop && c.t > 0.15 && l > 1e-3 && this.world.raycast) { const h = this.world.raycast(was, d.multiplyScalar(1 / l), l + 0.15); if (h) { stop = true; c.p.copy(h.point); } } if (Math.random() < 0.3) FX().smoke(c.p.clone(), 1, 0.5, DUST, 0.2, 0.6);
          if (stop) {
            const q = c.p.clone(), r = c.r; if (hd(q, c.to) > 0.8) G.fx.endTelegraph(c.tc); const M = this.J.M, pipe = c.n.userData.kind % 3 === 1; FX().dust(q.clone(), UP, DUST, 18); FX().debris(q.clone().setY(q.y + 0.4), pipe ? M.stl : M.con, 16, 0.32, 9); FX().smoke(q.clone().setY(q.y + 0.5), 6, 1.4, DUST, 1, 1.3); VX().nova(q.clone(), r, 0.18, { style: 'shock', dome: false, ground: 0xffc890, clip: q.y > 0.2 && BS.topBox ? BS.topBox(q.x, q.y, q.z) : null }); sfx('impact', q.clone(), pipe ? 'metal' : 'stone'); sfx('explosion', q.clone(), 0.7); P.addShake(Math.max(0.05, 0.4 - hd(P.pos, q) * 0.03));
            this.area(() => { if (hd(P.pos, q) < r && this.felt(q, r, 3) && !this.shut(q, 0.7)) { this.hit(c.dmg, 'aoe', q.clone(), null); this.push(q, 7, 3.5); } }); c.mode = 'off'; c.p.y = GONE;
          }
        }
      }
      // stamp: its four jacks push it up off its tracks, and let it go: it comes down on the floor with all its weight, and the shock runs out (jump
      // each; not under it). The valves are open after, and so are the doors
      a_stamp(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, N = this.phase, GAP = 1.5, FALL = 0.14, RT = a.ring / 12.5; a.R = a.R || []; if (!a.tc) { a.c = this.pos.clone().setY(0); a.tc = this.mark(a.c.clone(), a.r, W + FALL, COL.phys, 3); mach(this.pos.clone().setY(2), 'mWind'); sfx('hiss', this.pos.clone().setY(1), 1.2); } if (!this.cut) this.tip(near(this.tp.a, 0.8), 5.6, 9.0, 4); this.shr(-4.2, 3.2, 4.0, -0.4, -0.1, 0.8, 5);
        const i = a.R.length, next = W + FALL + i * GAP, lt = i ? a.t - a.R[i - 1].at : 9, q = i < N ? next - a.t : 9, H = i ? 1.0 : 1.35; this.kP = 30;
        if (i < N && q > FALL) { const u = i ? ease((lt - 0.45) / (GAP - 0.45 - FALL - 0.1)) : ease(a.t / (W - 0.15)); T.lift = H * u; T.jk = 1; T.roll = 0.015 * Math.sin(a.t * 31) * u; if (i && lt < 0.45) T.jk = 1; this.kP = i && lt < 0.4 ? 30 : 9; } else if (i < N) { T.lift = H * (q / FALL) * (q / FALL); T.jk = 0.6; this.kP = 60; } else { T.lift = 0; T.jk = 1 - ease((lt - 0.3) / 0.5); this.kP = 20; }
        T.pitch = 0.05 * Math.exp(-lt * 7); if (lt < 0.4) T.roll += 0.03 * Math.sin(lt * 45) * Math.exp(-lt * 8); this.look.smoke = 1; this.look.hot = 1 + 0.5 * ease(a.t / W);
        if (i < N && a.t >= next) {
          const o = { at: a.t, t: 0, hitP: false }; a.R.push(o); this.ringShow(a.c, a.ring, RT); if (!i) VX().quake && VX().quake(a.c.clone(), a.r, this.fwd(T1).clone()); for (let j = 0; j < 10; j++) { const an = j * 0.628, p = V(a.c.x + Math.sin(an) * 3.2, 0.2, a.c.z + Math.cos(an) * 3.2); FX().dust(p, UP, DUST, 4); FX().smoke(p, 2, 1.3, DUST, 1, 1.1); } FX().debris(a.c.clone().setY(0.4), this.J.M.con, 16, 0.28, 9); sfx('explosion', a.c.clone(), 1.1); sfx('impact', a.c.clone(), 'metal'); P.addShake(Math.max(0.15, 0.8 - this.playerDistH() * 0.025));
          this.area(() => { if (hd(P.pos, a.c) < a.r && P.pos.y < (i ? 0.6 : 3)) { this.hit(i ? a.dmg : a.dmg * 1.3, 'aoe', a.c.clone(), null); this.push(a.c, 10, 5); o.hitP = true; } }, o, 0, { hitP: false });
        }
        for (const o of a.R) if (!o.out) { o.t = a.t - o.at; o.out = !this.ringOut(o, a.c, a.ring, RT, a.r, a.dmg); } return a.R.length >= N && a.t > a.R[N - 1].at + a.rec;
      }
      // beam: the girder swung out to its right and drawn low across all before it (jump it). In its last form it comes back the other way
      beamSet() { const q = this.wp || (this.wp = [V(), V(), V(), V()]), n = this.J.p.beam; q[2].copy(q[0]); q[3].copy(q[1]); n.updateWorldMatrix(true, false); q[0].set(0, 0.2, 0).applyMatrix4(n.matrixWorld); q[1].set(0, -BEAM - 0.1, 0).applyMatrix4(n.matrixWorld); }
      a_beam(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? 0.85 : a.wind, SW = 0.55, fy = this.swingY(a, W), d = a.dir || (a.dir = 1); if (!this.hold && a.t < 0.4) { if (!a.gr) { a.gr = 1; } this.shr(-4.2, 0.6, 4.2, -0.1, -0.95, 0.2, 14); this.face(P.pos, rdt, 2.6); if (a.t > 0.3) this.grabBeam(); } if (!this.cut) this.tip(near(this.tp.a, 1.6), 4.2, 11.4, 6);
        const set = (th, e, k) => { const s = Math.sin(th), c = Math.cos(th), R = 5.3; T.tw = th * 0.62 * e; T.roll = -th * 0.03 * e; T.pitch = 0.03 * e; this.shr(s * R, fy + lerp(2.4, 1.0, e), c * R, s, -0.11, c, k); T.jaw = 0.12; };
        if (a.t < W) {
          this.face(P.pos, rdt, a.t < W - 0.35 ? 2.6 : 0.5); if (this.hold) set(-d * 1.75, ease((a.t - (a.gr ? 0.4 : 0)) / (W - (a.gr ? 0.4 : 0)) * 1.3), a.n > 1 ? 14 : 9);
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(fy), a.r, W - a.t, COL.phys, [this.yaw, 1.3]); mach(this.pos.clone().setY(3), 'mWind'); } else G.fx.teleMove(a.tc, this.pos.clone().setY(fy), this.yaw); if (this.hold) this.beamSet(); return false;
        }
        const s = (a.t - W) / SW;
        if (s <= 1.12) {
          this.kP = 20; set(d * lerp(-1.75, 1.5, ease(s)), 1, 60); if (!a.sw) { a.sw = 1; sfx('whoosh', 0.55, 1.5); } this.beamSet(); const q = this.wp, at = q[1].clone();
          this.each(a, a.n || 1, { hitP: false }, () => { if (a.hitP || !this.swept(a, 0.72) || hd(P.pos, this.pos) > a.r || this.shut(this.pos, 1.2)) return; for (let i = 0; i < 5; i++) { const g = i / 4; for (let j = 0; j <= 12; j++) { const h = j / 12, x = lerp(lerp(q[2].x, q[0].x, g), lerp(q[3].x, q[1].x, g), h), z = lerp(lerp(q[2].z, q[0].z, g), lerp(q[3].z, q[1].z, g), h); if (Math.hypot(P.pos.x - x, P.pos.z - z) < 0.72) { a.hitP = true; this.hit(a.dmg, 'melee', at.clone().setY(1), null); this.knock(q, d); return; } } } });
          if (Math.random() < 0.8) { const c = at.clone().setY(fy + 0.1); FX().dust(c, UP, DUST, 4); if (Math.random() < 0.6) FX().sparks(c, null, 3, SPARK, 5); } return false;
        }
        if ((a.n || 1) < (this.phase >= 3 ? 2 : 1)) { a.n = (a.n || 1) + 1; a.t = 0; a.dir = -d; a.tc = null; a.hitP = false; a.sw = 0; a.fy = undefined; a.gr = 0; return false; }
        if (!this.cut && a.t > W + SW + a.rec * 0.5) this.dropBeam(); return a.t > W + SW + a.rec;
      }
      // chop: the girder stood straight up over it, and brought down along the line (off it to the side). In its last form once more
      a_chop(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? 1.05 : a.wind, LK = 0.65, FT = 0.17; if (!this.hold && a.t < 0.4) { a.gr = 1; this.shr(-4.2, 0.6, 4.2, -0.1, -0.95, 0.2, 14); this.face(P.pos, rdt, 3); if (a.t > 0.3) this.grabBeam(); } if (!this.cut) this.tip(near(this.tp.a, 1.5), 4.2, 11.0, 6); T.jaw = 0.12;
        if (a.t < W) {
          const e = ease(a.t / W * 1.2); if (a.t < W - LK) this.face(P.pos, rdt, 4); else if (!a.f) { a.f = this.fwd(V()).clone(); a.o = this.pos.clone().setY(0); a.tl = G.fx.teleLine(a.o.clone().addScaledVector(a.f, 2.6), a.o.clone().addScaledVector(a.f, a.len), a.wid, W - a.t + FT, COL.phys); mach(this.pos.clone().setY(5), 'mWind'); }
          T.pitch = -0.1 * e; T.tw = 0.2 * e; if (this.hold) this.shr(-1.2, 7.6, 2.0, 0.08, 0.95, -0.28, 8); return false;
        }
        const s = a.t - W, q = Math.min(1, s / FT), an = lerp(1.85, -0.1, q * q); this.kP = 26; T.pitch = 0.1; T.tw = 0.12; this.shr(lerp(-1.2, -0.1, q), lerp(7.6, 1.05, q * q), lerp(2.0, 5.5, q), 0.02, Math.sin(an), Math.cos(an), 55); if (!a.sw) { a.sw = 1; sfx('whoosh', 0.4, 1.5); } if (s < FT) return false;
        if (!a.land) {
          a.land = 1; const at = (k) => V(a.o.x + a.f.x * k, 0.15, a.o.z + a.f.z * k); for (let k = 5; k < a.len; k += 1.1) { FX().dust(at(k), UP, DUST, 7); FX().debris(at(k).setY(0.35), this.J.M.con, 4, 0.26, 7); } FX().sparks(at(8), null, 20, SPARK, 8); VX().quake && VX().quake(at(7.5), 3, a.f.clone()); sfx('impact', at(8), 'metal'); sfx('explosion', at(8), 1.1); P.addShake(Math.max(0.15, 0.75 - this.playerDistH() * 0.03));
          this.area(() => { const x = P.pos.x - a.o.x, z = P.pos.z - a.o.z, al = x * a.f.x + z * a.f.z, si = x * a.f.z - z * a.f.x; if (al > 2.6 && al < a.len && Math.abs(si) < a.wid / 2 && P.pos.y < 2.4 && !this.shut(a.o, 1.2)) { this.hit(a.dmg, 'aoe', P.pos.clone(), null); P.vel.addScaledVector(T4.set(a.f.z, 0, -a.f.x), 9 * (si >= 0 ? 1 : -1)); P.vel.y = Math.max(P.vel.y, 5); } });
        }
        if (s > 0.55 && this.phase >= 3 && (a.n || 1) < 2) { a.n = 2; a.t = 0; a.f = null; a.land = a.sw = a.gr = 0; return false; } if (s > 0.6) { this.kP = 5; T.pitch = 0; if (!this.cut) this.dropBeam(); this.rest(4); } return s > a.rec;
      }

      // ---------------------------------------------------------------- the body in motion
      animate(dt) {
        const T = this.T, A = this.A, J = this.J, S = this.ps, k = this.kP; for (const n of KEYS) A[n] = dt > 0 ? damp(A[n], T[n], n === 'door' ? Math.max(5, Math.min(k, 9)) : n === 'jaw' ? Math.max(k, 9) : k, dt) : A[n];
        const t = this.tp, q = this.tt, f = dt > 0 ? 1 - Math.exp(-q.k * dt) : 0; t.a += (q.a - t.a) * f; t.r += (q.r - t.r) * f; t.y += (q.y - t.y) * f; { const g = dt > 0 ? 1 - Math.exp(-this.st2.k * dt) : 0; this.sh.tip.lerp(this.st2.tip, g); this.sh.dir.lerp(this.st2.dir, g); if (this.sh.dir.lengthSq() < 0.03) this.sh.dir.z += 0.3; this.sh.dir.normalize(); }
        // (on a guest's page too the pipes shake with the engine; here it is in the turns that are sent)
        this.ballStep(dt); S.yaw = this.yaw; S.trk = this.ty - this.yaw; S.cut = this.cut; S.tip.set(Math.sin(t.a) * t.r, t.y, Math.cos(t.a) * t.r); S.rev += dt * (2 + this.look.hot * 9); S.turn = (S.turn + dt * 6) % (PI * 2); S.spin[0] = J.ph[0] / TRR; S.spin[1] = J.ph[1] / TRR; S.bt += dt * 0.25;
        poseBody(J, S); if (this.hold && this.bm.rise < 1) J.p.beam.position.addScaledVector(T1.copy(this.sh.dir), -(1 - ease(this.bm.rise)) * -BEAM * 0.9);
        const root = this.root, c = Math.cos(this.yaw), s = Math.sin(this.yaw); for (const o of this.junk) { o.n.visible = o.mode !== 'off'; const x = o.p.x - root.position.x, z = o.p.z - root.position.z; o.n.position.set(x * c - z * s, o.p.y, x * s + z * c); o.n.rotation.set(o.q.x, o.q.y - this.yaw, o.q.z); }
        const lk = this.look; J.sig.position.set(lk.hot, lk.lamp, lk.smoke); const gone = S.st.doorL.off ? 1 : 0; J.sig2.position.set(A.door > 0.4 || (gone && (this.ventT > 0 || this.state === 'stun')) ? 2 : gone, this.bk[0], this.bk[1]);
      }
      updateHits() { this.readLooks(); super.updateHits(); const cut = !this.J.p.stick.visible || this.cut; for (const p of this.parts) for (const h of p.hitW) if (h.pn && (!this.J.p[h.pn].visible || (h.f === 'open' && this.open < 0.5) || (h.f === 'cut' && !cut) || (p === this.armP && cut))) h.w.y = -60; if (cut) this.armP.pos.y = -60; }
      readLooks() {
        // one of a group wears the look of its place in it, here and on a guest's page alike, unless told otherwise
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && G.bosses.list && G.bosses.list.filter(Boolean).length > 1) { this._vI = this.mbI; this.variant = this.mbI % VARS.length; applyVariant(this.J, this.variant); }
        const J = this.J, M = J.M, now = performance.now() / 1000, dt = Math.min(0.1, now - (this._lt || now)); this._lt = now; const { x: hot, y: lamp, z: smoke } = J.sig.position, pu = 0.9 + 0.1 * Math.sin(now * (this.phase >= 3 ? 23 : 15)); this.open = J.sig2.position.x;
        M.hot.emissiveIntensity = hot * 2.1 * pu; M.lmp.emissiveIntensity = lamp * 2.4; M.halo.opacity = clamp(hot - 0.35, 0, 2) * (this.open > 0.5 ? 0.34 : 0.1) * pu; M.bal.emissiveIntensity = 0;
        const cam = G.camera; if (cam) { J.haze.parent.getWorldQuaternion(Q2); J.haze.quaternion.copy(Q2.invert()).multiply(cam.quaternion); }
        const B = J.sig2.position; for (let i = 0; i < 2; i++) { const v = i ? B.z : B.y, m = M.bands[i]; J.band[i].visible = v > 0.001; m.uniforms.uK.value = v; m.uniforms.uT.value = now % 1000; }
        // the tracks run as the root has gone over the floor and turned on it
        { const r = this.root, q = J.p.trk.quaternion, ty = r.rotation.y + 2 * Math.atan2(q.y, q.w), L = this._tk || (this._tk = { x: r.position.x, z: r.position.z, a: ty }), dx = r.position.x - L.x, dz = r.position.z - L.z, da = U.wrapAngle(ty - L.a); if (Math.hypot(dx, dz) < 3 && (Math.abs(dx) + Math.abs(dz) > 1e-4 || Math.abs(da) > 1e-4)) { const ds = dx * Math.sin(ty) + dz * Math.cos(ty); J.ph[0] = (J.ph[0] + ds - da * TRX) % TRL; J.ph[1] = (J.ph[1] + ds + da * TRX) % TRL; layShoes(J); } L.x = r.position.x; L.z = r.position.z; L.a = ty; }
        if (!this._off) { const L = this.light; J.p.core.getWorldPosition(L.pos); const a = this.root.rotation.y + 2 * Math.atan2(J.p.hou.quaternion.y, J.p.hou.quaternion.w); L.pos.x += Math.sin(a) * 1.9; L.pos.z += Math.cos(a) * 1.9; L.intensity = hot * (this.open > 0.5 ? 5.5 : 2.2) * pu / (G.LIGHT_K || 1); L.color.copy(M.hot.emissive); }
        if (!(dt > 0) || !(smoke > 0.01)) return; if (Math.random() < dt * (3 + smoke * 16)) { const p = V((Math.random() < 0.5 ? -1 : 1) * 0.75, 4.05, -2.98).applyMatrix4(J.p.hou.matrixWorld); G.fx.smoke(p, 1, 1.3 + smoke * 0.5, SOOT, 0.5, 1.8); if (this.phase >= 2 && Math.random() < 0.25) G.fx.sparks(p, UP, 2, SPARK, 3); }
      }
      extraDispose() { const L = this.world && this.world.lightSources, i = L ? L.indexOf(this.light) : -1; this.light.intensity = 0; if (i >= 0) L.splice(i, 1); }
      // ---------------------------------------------------------------- the fall
      // (a guest's copy is posed by the host's snapshots and falls on its own from here: each thing taken from where its joint stands)
      adoptPose() {
        const J = this.J, p = J.p, s = this.ps; this.root.updateMatrixWorld(true); this.pos.set(this.root.position.x, 0, this.root.position.z); this.yaw = this.root.rotation.y; this._placed = 1; const yq = (q) => 2 * Math.atan2(q.y, q.w); this.ty = this.yaw + yq(p.trk.quaternion); Object.assign(this.A, POSE, { tw: U.wrapAngle(yq(p.hou.quaternion)), lift: p.trk.position.y, door: 0 }); this.look = { hot: J.sig.position.x, lamp: J.sig.position.y, smoke: J.sig.position.z };
        for (const n of NAMES) if (!p[n].visible) s.st[n].off = 2; this.cut = !p.stick.visible; this.hold = p.beam.visible; this.bm.rise = 1; s.hold = this.hold; const t = this.cut ? V(0, -L1, 0).applyQuaternion(p.boom.quaternion).add(p.boom.position) : p.chain.position; this.tp.a = Math.atan2(t.x, t.z); this.tp.r = Math.hypot(t.x, t.z); this.tp.y = t.y; if (!this.cut) p.ball.getWorldPosition(this.bl.p); this.bl.v.set(0, 0, 0); this.sh.dir.set(0, -1, 0).applyQuaternion(p.sHead.quaternion); this.sh.tip.copy(p.sHead.position).addScaledVector(this.sh.dir, S3); for (const c of this.junk) c.mode = 'off';
      }
      kill() { const own = !this._kPose; super.kill(); if (!own) this.adoptPose(); else this.endAct(true); this.state = 'dead'; this._fallT = -2.6; this.ventT = 0; this.bk.fill(0); for (const c of this.junk) c.mode = 'off'; Object.assign(this.T, POSE); this.T.tw = this.A.tw; this.d0 = { a: this.tp.a, r: Math.max(5.4, Math.min(8.4, this.tp.r)), y: this.tp.y, s: this.sh.tip.clone() }; this.bellow(1.2); if (this.hold) this.dropBeam(); this.bl.set = 0; }
      // the engine seizes; its arms come down with no pressure to hold them, it sinks over on one track, the fire gets out - and only then it goes up
      updateDeath(dt) {
        const k = (this.deathT += dt), lk = this.look, P = Pl(), T = this.T, D = this.d0; this.t += dt; this.kP = 6; const fall = clamp((k - 0.55) / 0.85, 0, 1), f = fall * fall, lean = ease((k - 1.5) / 0.9), g = ease((k - 2.9) / 1.0);
        lk.lamp = k < 2.6 ? (Math.random() < 0.55 ? 0.8 : 0.05) * (1 - k / 3) : 0; lk.hot = k < 0.6 ? 1.4 : k < 2.6 ? 0.5 + 0.5 * Math.random() : 1 + 2 * g; lk.smoke = 1; T.pitch = 0.1 * f; T.roll = 0.05 * f + 0.1 * lean; T.tp = 0.03 * lean; T.jaw = lerp(0.35, 0.9, f); T.door = 1; if (k < 0.55) T.roll = 0.03 * Math.sin(k * 60);
        if (this.cut) this.tip(D.a, 7, lerp(D.y, -0.5, f), 20); else this.tip(D.a, lerp(D.r, 7.2, f), lerp(D.y, 0.75, f), 20); this.shr(lerp(D.s.x, -3.6, f), lerp(D.s.y, 0.4, f), lerp(D.s.z, 5.6, f), 0.1, -0.35, 0.9, 20);
        if (fall >= 1 && !this._d1) { this._d1 = 1; const a = D.a + this.yaw; for (const c of [V(this.pos.x + Math.sin(a) * 7, 0.2, this.pos.z + Math.cos(a) * 7), this.jawW(V()).setY(0.2)]) { FX().dust(c, UP, DUST, 18); FX().debris(c, this.J.M.con, 10, 0.3, 7); sfx('impact', c, 'metal'); } sfx('explosion', this.pos.clone(), 0.9); sfx('chain', 1.0, 1.0); P.addShake(0.5); } if (lean > 0.5 && !this._d2) { this._d2 = 1; sfx('stoneGrind', this.pos.clone(), 1); sfx('hiss', this.pos.clone().setY(2), 2); FX().dust(this.pos.clone(), UP, DUST, 20); P.addShake(0.35); }
        this.flyOff(dt); this.animate(dt); this.updateHitsDead(); if (Math.random() < dt * (8 + 26 * g)) FX().sparks(this.coreW(T2).clone(), null, 4, SPARK, 5 + 4 * g); if (Math.random() < dt * 9) FX().smoke(this.coreW(T2).clone().setY(3.5), 2, 2, SOOT, 1.2, 2.2); P.addShake(dt * 0.9 * g);
        if (k > 4.0) { const c = this.coreW(V()).clone(); FX().explosion(c.clone(), 8, 0xffc080); FX().sparks(c.clone(), null, 50, SPARK, 13); VX().nova(this.pos.clone().setY(0), 15, 0.6, { style: 'shock', dome: false, ground: 0xe8dcc0 }); for (const n of NAMES) { const j = this.J.p[n]; if (!j.visible) continue; const p = j.getWorldPosition(V()); p.y = Math.max(0.5, p.y); FX().debris(p, this.J.M[n[0] === 'r' || n === 'trk' || n === 'chain' ? 'stl' : 'pnt'], 5, 0.36, 11); if (Math.random() < 0.6) FX().smoke(p, 3, 1.9, SOOT, 1.4, 1.7); } sfx('explosion', c.clone(), 2.2); sfx('impact', c.clone(), 'metal'); sfx('bell'); P.addShake(Math.max(0.3, 1 - this.playerDistH() * 0.02)); this._off = 1; this.dispose(); BS.active = null; BS.defeated(this); return true; }
        return false;
      }
      updateHitsDead() { this.readLooks(); this.root.updateMatrixWorld(true); }
    }
    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn; onto: how high
    // a floor it gets to, ontoLow: its shock there: bosses.js; arm: 1 with the ball, 2 once that is gone; vent: how long its doors stand open after)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'swing', arm: 1, wind: 1.35, r: 10.4, dmg: D.swing, max: 10.5, w: 2.4, rec: 0.8, onto: 2.4 },
      { k: 'drop', arm: 1, wind: 1.4, r: 3.1, ring: 10.5, dmg: D.drop, max: 11.5, w: 2.2, rec: 1.1, onto: 2.4, ontoLow: 1.6 },
      { k: 'spin', arm: 1, wind: 1.9, r: 11, dmg: D.spin, max: 16, w: 2.2, rec: 0.6, gap: 15, phase: 2, heavy: 1, onto: 2.0, vent: 1.8 },
      { k: 'charge', wind: 1.45, wid: 5.6, dmg: D.charge, min: 8, max: 34, w: 2.0, rec: 0.5, gap: 6, onto: 2.4 },
      { k: 'pivot', wind: 1.85, r: 5.5, dmg: D.pivot, max: 6.6, w: 2.2, rec: 0.7, gap: 4, onto: 3 },
      { k: 'shear', wind: 1.05, wid: 2.5, dmg: D.shear, min: 3.5, max: 10, w: 1.8, rec: 0.6, onto: 2.4 },
      { k: 'hurl', wind: 0.8, r: 2.7, air: 1.35, dmg: D.hurl, min: 7.5, max: 34, w: 2.0, rec: 0.4, gap: 6, onto: 99 },
      { k: 'stamp', wind: 1.5, r: 4.4, ring: 17, dmg: D.stamp, max: 17, w: 1.6, rec: 1.0, gap: 9, onto: 1.6, vent: 1.5 },
      { k: 'beam', arm: 2, wind: 1.35, r: 11.0, dmg: D.beam, max: 11, w: 2.5, rec: 0.7, onto: 2.4 },
      { k: 'chop', arm: 2, wind: 1.35, len: 11.4, wid: 2.4, dmg: D.chop, min: 3, max: 12, w: 2.2, rec: 1.0, onto: 2.2 },
    ];
    BS.CLS[ID] = Foreman;
    if (G.Blame && G.Blame.BOSS) G.Blame.BOSS[ID] = { ...G.Blame.BOSS[ID], swing: '鉄球の横なぎ', drop: '鉄球の振り下ろし', spin: '鉄球の大回し', charge: '突進', pivot: '急旋回', shear: 'はさみ', hurl: '資材投げ', stamp: '油圧の衝撃', beam: '鉄骨の薙ぎ払い', chop: '鉄骨の振り下ろし' };

    // ---------------------------------------------------------------- at one who stays up in the air (fboss_air.js runs it)
    // Seven in ten are thrown: K, a piece of the floor or a bundle of pipes taken up in the shears and hurled; G, once the ball is gone, the girder itself, like a
    // spear, by turns with that. Else, for one who is near enough, the ball swung up at the end of its chain (B).
    const AB = G.AirBoss, MVS = G.FoeMoves;
    if (AB && G.Air) {
      const AIR = G.Air, MC = {}, stuff = (k) => MC[k] || (MC[k] = k === 'con' ? coated('plConc') : k === 'rub' ? coated('polymer') : coated('steel', { roughness: 0.8, metalness: 0.45 })), parts = (o) => Object.keys(o).map((k) => ({ g: o[k], m: stuff(k) }));
      if (MVS && MVS.shotShape) {
        for (let i = 0; i < 3; i++) MVS.shotShape('hjunk' + i, () => { const L = parts(geo().junk[i]); L.roll = i === 1 ? 4.5 : 5.5; return L; });
        MVS.shotShape('hbeam', () => parts(geo().beam).map((q) => { const g = q.g.clone(); g.rotateX(-PI / 2); g.translate(0, 0, -BEAM * 0.72); return { g, m: q.m }; }));
      }
      const cnt = (b) => (b.airN = b.airN || { K: 0, o: 0, last: '' }), eye = (b) => V(b.pos.x, 6, b.pos.z), R0 = 3.4, pole = { r: 0, y: 0 };
      const loose = (b, a, look, g, r, m) => { const v = a.at.clone().sub(a.from).multiplyScalar(1 / a.H); v.y += g * a.H / 2; AIR.shoot(b.main, a.from, a.at, a.H, { kind: look, radius: r, vel: v, grav: g, dmg: AIR.most(a.sp.dmg, b.dmgScale) * b.dmgScale, life: 5, onHitWorld: (h) => { const p = h.point.clone(), M = b.J.M; FX().debris(p, M[m] || stuff('con'), 14, 0.32, 8); FX().dust(p, UP, DUST, 12); if (m === 'stl') FX().sparks(p, null, 16, SPARK, 8); sfx('impact', p, m === 'stl' ? 'metal' : 'stone'); if (m !== 'stl') sfx('breakObj', p, 'stone'); } }); };
      const letGo = (a) => { if (a.lump && a.lump.mode === 'hand') a.lump.mode = 'off'; a.lump = null; };
      const stand = (b, a, dt) => { b.face(a.at, dt, 2.6); const d = b.playerDistH(), f = b.dirTo(a.at); if (d > 17) b.stepMove(f.x, f.z, 3, dt); else if (d < (a.sp.shot ? 9 : 5)) b.stepMove(-f.x, -f.z, 3, dt); };
      // (how far before it lets go: never so far that what it throws is at you as it leaves)
      const ahead = (b, a, z) => clamp(hd(a.at, b.pos) - 4.2, 0.8, z);
      // the boom's head on the line from its foot to the ball, a chain's length short of it
      const swing = (b, th, r, y) => { const dy = y - R0, L = Math.hypot(r, dy) || 1, q = clamp(L - CHL + 0.1, 4.6, 9.3); pole.r = Math.max(1.4, r / L * q); pole.y = Math.max(3.2, R0 + dy / L * q); b.tip(near(b.tp.a, th), pole.r, pole.y, 30); };
      const thTo = (b, p) => U.wrapAngle(Math.atan2(p.x - b.pos.x, p.z - b.pos.z) - b.yaw), ballOut = (b) => b.bl.p.clone();
      AB[ID] = {
        hint: '鉄球の振り上げ — 切り返せ', dmg: 32, r: 1.5, wind: 1.15, again: 1.0, rest: 1.0, reach: 30, row: 1, tip: true,
        which(b) { const n = cnt(b), c = AIR.chest(); if (b.cut) return n.last === 'K' ? 'G' : 'K'; return n.K > 2.2 * n.o && Math.hypot(c.x - b.pos.x, c.y - R0, c.z - b.pos.z) < 12 ? 'B' : 'K'; },
        eye, mouth: eye, from: ballOut, ok: (b) => !b.cut,
        // the ball let down low behind it on one side, the house turned after it; then up and over at you
        pose(b, a, k, dt) { const e = ease(k / 0.75), T = b.T, th = thTo(b, a.at), A = th + 1.9 * e; stand(b, a, dt); b.kP = 7; T.tw = th + 0.7 * e; T.pitch = 0.05 * e; T.roll = -0.04 * e; b.shr(-3.9, 2.4, 4.0, -0.2, -0.5, 0.7, 5); b.tip(near(b.tp.a, A), lerp(6, 6.6, e), lerp(7, 5.2, e), 7); b.ballAt(A, lerp(6, 8.2, e), lerp(3.4, 2.5, e), lerp(3, 12, e)); b.bl.on = 0; if (a.cr !== a.i && k > 0.3) { a.cr = a.i; sfx('chain', 1.1, 0.9); mach(b.pos.clone().setY(4), 'mWind'); } },
        loosed(b, a) { const n = cnt(b), p = b.bl.p; n.o++; n.last = 'B'; a.s0 = { a: U.wrapAngle(Math.atan2(p.x - b.pos.x, p.z - b.pos.z) - b.yaw), r: hd(p, b.pos), y: p.y }; sfx('whoosh', 0.5, 1.6); },
        strike(b, a, k) { const e = k * k * (3 - 2 * k), s = a.s0, th = s.a + U.wrapAngle(thTo(b, a.at) - s.a) * ease(k / 0.9), r = lerp(s.r, Math.max(1.6, hd(a.at, b.pos)), e), y = lerp(s.y, a.at.y, e * e); b.kP = 24; b.T.tw = lerp(thTo(b, a.at) + 0.7, thTo(b, a.at) - 0.25, e); b.T.pitch = lerp(0.05, -0.12, e); b.T.roll = lerp(-0.04, 0.05, e); b.ballNow(th, r, y); swing(b, th, r, y); const q = th + b.yaw; return V(b.pos.x + Math.sin(q) * r, y, b.pos.z + Math.cos(q) * r); },
        struck() { const c = AIR.chest(); sfx('impact', c, 'metal'); FX().sparks(c, null, 18, SPARK, 8); Pl().addShake(0.5); },
        land(b) { sfx('chain', 1.1, 0.8); b.bl.set = 0; },
        back(b, a, k) { b.bl.set = 0; b.kP = 5; b.T.pitch = lerp(-0.12, 0, k); if (k > 0.3) b.rest(4); }, off(b) { b.bl.set = 0; },
        ways: {
          K: {
            way: 'K', hint: '資材の投げ上げ — 切り返せ', plain: true, shot: true, dmg: 32, r: 1.1, wind: 1.2, again: 1.1, rest: 0.9, hs: 0.44, min: 3.4, reach: 30, row: 3, eye, mouth: (b) => b.jawW(V()).setY(8), from: (b, a) => (a.lump ? a.lump.p.clone() : b.jawW(V())),
            // the shears down for it, drawn far back with the whole house, and round and up
            pose(b, a, k, dt) {
              const T = b.T, t = k * a.W, take = a.W * 0.34, th0 = a.W - 0.14, dn = ease(t / (take * 0.9)), up = ease((t - take) / (th0 - take)), th = ease((t - th0) / 0.14); if (th === 0) stand(b, a, dt); b.dropBeam(); if (!b.cut) b.tip(near(b.tp.a, 1.0), 5.4, 8.6, 5); else b.tip(0.5, 7, 7.2, 5);
              T.pitch = lerp(0.06 * dn * (1 - up) - 0.09 * up, 0.08, th); T.tw = lerp(-0.45 * dn - 0.5 * up, 0.35, th); T.jaw = t < take ? 0.9 : 0.3; b.kP = th > 0 ? 24 : 8;
              b.shr(lerp(lerp(-3.9, -4.6, up), -1.0, th), lerp(lerp(3.4 - 2.9 * dn, 7.0, up), 8.2, th), lerp(lerp(4.6, 0.6, up), ahead(b, a, 5.4), th), lerp(-0.1, 0.1, th), lerp(lerp(-0.9, 0.5, up), 0.6, th), lerp(lerp(0.5, -0.5, up), 1, th), th > 0 ? 34 : 11);
              if (t > take && !a.lump) { const c = b.junk.find((q) => q.mode === 'off' && q.n.userData.kind % 3 !== 2) || b.junk.find((q) => q.mode === 'off'); if (c) { const g = b.jawW(V()).setY(0.1); a.lump = c; c.mode = 'hand'; c.p.copy(g); c.q.set(0, b.yaw, 0); FX().debris(g, b.J.M.con, 12, 0.3, 7); FX().dust(g, UP, DUST, 12); sfx('breakObj', g, 'stone'); sfx('impact', g, 'metal'); } }
              if (t > th0 && a.sw !== a.i) { a.sw = a.i; sfx('whoosh', 0.5, 1.4); mach(b.pos.clone().setY(4), 'mMove'); }
            },
            loosed(b, a) { const n = cnt(b), c = a.lump, i = c ? c.n.userData.kind % 3 : 0; n.K++; n.last = 'K'; letGo(a); b.T.jaw = 0.9; loose(b, a, 'hjunk' + i, 13, 0.74, i === 1 ? 'stl' : 'con'); FX().dust(a.from.clone(), UP, DUST, 6); },
            after(b, k) { const T = b.T; b.kP = 10; T.jaw = lerp(0.9, 0.4, k); T.tw = lerp(0.35, 0.55, k); T.pitch = lerp(0.08, 0.02, k); b.shr(lerp(-1.0, 1.2, k), lerp(8.2, 5.4, k), lerp(5.4, 5.8, k), 0.2, lerp(0.6, -0.3, k), 1, 14); },
            strike(b, a, k) { this.after(b, ease(k * 1.2)); return null; }, back(b, a, k) { if (k < 0.3) this.after(b, 1); else { b.kP = 4; b.T.tw = b.T.pitch = 0; b.rest(4); } }, off(b, a) { letGo(a); },
          },
          G: {
            way: 'G', hint: '鉄骨の投げ槍 — 切り返せ', plain: true, shot: true, dmg: 34, r: 1.1, wind: 1.35, again: 1.25, rest: 1.0, hs: 0.38, min: 3.4, reach: 30, row: 2, eye, ok: (b) => b.cut, mouth: (b) => b.jawW(V()).setY(8), from: (b) => b.jawW(V()),
            // the girder drawn up out of the floor, laid back over its shoulder with its end at you, and thrown
            pose(b, a, k, dt) {
              const T = b.T, t = k * a.W, grab = a.W * 0.2, take = a.W * 0.47, th0 = a.W - 0.14, pull = ease((t - grab) / (take - grab)), up = ease((t - take) / (th0 - take) * 1.2), th = ease((t - th0) / 0.14); if (th === 0) stand(b, a, dt); b.tip(0.5, 7, 7.2, 5); T.jaw = 0.12;
              if (!b.hold && t > grab) b.grabBeam();
              if (t < take) { b.shr(-4.2, lerp(0.6, 3.4, pull), 4.2, -0.1, -0.95, 0.2, 14); T.pitch = lerp(0.05, -0.03, pull); return; } const q = thTo(b, a.at), h = hd(a.at, b.pos), x = Math.sin(q) * h + 2.6, y = a.at.y - 7.6, z = Math.cos(q) * h - 1, l = Math.hypot(x, y, z) || 1; b.kP = th > 0 ? 24 : 7; T.pitch = lerp(-0.1 * up, 0.08, th); T.tw = lerp(-0.7 * up, 0.3, th); T.roll = -0.03 * up;
              b.shr(lerp(lerp(-4.2, -3.6, up), -1.6, th), lerp(lerp(3.4, 7.4, up), 8.0, th), lerp(lerp(4.2, -0.8, up), ahead(b, a, 4.6), th), lerp(-0.1, x / l, up), lerp(-0.95, y / l, up), lerp(0.2, z / l, up), th > 0 ? 36 : 9); if (t > th0 && a.sw !== a.i) { a.sw = a.i; sfx('whoosh', 0.6, 1.6); mach(b.pos.clone().setY(4), 'mMove'); }
            },
            loosed(b, a) { const n = cnt(b); n.K++; n.last = 'G'; b.hold = false; b.ps.hold = false; b.ps.st.beam.off = 2; b.T.jaw = 0.9; loose(b, a, 'hbeam', 8, 0.85, 'stl'); sfx('impact', a.from.clone(), 'metal'); },
            strike(b, a, k) { AB[ID].ways.K.after(b, ease(k * 1.2)); return null; }, back(b, a, k) { AB[ID].ways.K.back(b, a, k); },
          },
        },
      };
    }

    // ---------------------------------------------------------------- the hall: it stands there already, dark, its arms let down
    const LG = G.LevelGen, lb = LG && LG.boss;
    if (lb && !lb._fbHighrise) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try {
          const ids = Array.isArray(bossId) ? bossId : [bossId];
          if (w && w.group && ids.includes(ID) && w.arenaCenter && !w.final && !w.abyssIds) { // (not in extra's last hall of falling tiles: bossabyss.js)
            const n = ids.length, sp = SPREAD[n] || [0]; w.fbHighriseProps = [];
            ids.forEach((id, i) => { if (id !== ID) return; const g = new THREE.Group(), J = buildBody(g); applyVariant(J, n > 1 ? i % VARS.length : 0); J.M.lmp.emissiveIntensity = 0.25; still(J, { asleep: 1, pos: V(w.arenaCenter.x + (sp[i] || 0), 0, w.arenaCenter.z - 8) }); w.group.add(g); w.fbHighriseProps.push(g); });
          }
        } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbHighrise = true;
    }
  }
  G.FBossHighrise = { NUM, VARS, POSE, geo, buildBody, applyVariant, poseBody, still, NAMES, BANDS, REST, CHL };
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
