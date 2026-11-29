'use strict';
// Player character model, shown only in third-person moments (grapple / pile driver); the same figure is the class screen's preview
// (classes.js) and a team-mate's body in co-op (coop/body.js).
// One figure for everyone (a body in a plain suit: skin, suit, gloves, boots), dressed per class in the class's colours (AV.dress).
// Every figure has its own materials, so a buff's glow on your own body (pstatus.js, AV.mats) never lights up anyone else's.
(function () {
  const AV = (G.avatar = { tpK: 0 });
  const V = G.U.V;
  const U = G.U;
  let root, J = {};

  // ---- shapes made once: a rounded limb, a box narrower at the bottom, a dome, an open hood, flared skirts
  const GEO = {};
  function geo() {
    if (GEO.limb) return GEO;
    GEO.limb = new THREE.CapsuleGeometry(0.5, 1, 4, 10); // (scale (d, h / 2, d): d across, h long with its rounded ends)
    GEO.dome = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    // a hood: a sphere left open at the front (the face) and at the bottom (the neck)
    GEO.hood = new THREE.SphereGeometry(1, 18, 12, Math.PI / 2 + 0.8, Math.PI * 2 - 1.6, 0, Math.PI * 0.74);
    GEO.flare = new THREE.CylinderGeometry(0.62, 1, 1, 16);  // a robe's or a hakama's skirt
    GEO.cape = new THREE.CylinderGeometry(0.72, 1, 1, 16);   // a capelet over the shoulders
    GEO.ring = new THREE.TorusGeometry(1, 0.08, 6, 24);
    GEO.seam = new THREE.TorusGeometry(1, 0.022, 3, 22);   // a stitched seam sunk into padding (thin, for its size)
    GEO.arc = new THREE.TorusGeometry(1, 0.022, 3, 14, Math.PI);   // the same over a half turn (a seam over a cap)
    GEO.arc2 = new THREE.TorusGeometry(1, 0.022, 3, 12, 2);         // over two radians (a seam across the front or the back, clear of the arms)
    // the grenadier's coat skirt: a little wider at the hem than where it leaves the belt, its cloth's grain at the scale it is worn
    // (about 0.21 m round and 0.3 m long: the weave repeats as it does on the melted jacket, 16 to the metre)
    GEO.skirt = new THREE.CylinderGeometry(0.79, 1, 1, 28, 2);
    { const uv = GEO.skirt.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 21, uv.getY(i) * 4.8); }
    // a cap's neck curtain: an open band round the back and the sides, wider at its hem (the face left open)
    GEO.curtain = new THREE.CylinderGeometry(1, 1.16, 1, 18, 1, true, Math.PI - 1.7, 3.4);
    { const uv = GEO.curtain.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.6, uv.getY(i) * 0.5); }
    GEO.plate = new THREE.BoxGeometry(1, 1, 1);   // a plain box with sharp edges (strap webbing, buckles: small or thin enough not to need rounding)
    GEO.nose = new THREE.SphereGeometry(1, 7, 4);
    GEO.c10 = new THREE.CylinderGeometry(1, 1, 1, 10, 1); GEO.ball = new THREE.SphereGeometry(1, 10, 7);   // (the grenades on the belt, made light)
    // open rims (a cuff, a turned-down boot top): no flat end to catch the light edge-on
    GEO.tube = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true); GEO.cuff = new THREE.CylinderGeometry(0.62, 1, 1, 16, 1, true);   // a round's nose (small: few faces)
    return GEO;
  }
  const tapers = {};
  // a box whose bottom is narrower (bx, bz of the top's width / depth): a torso, a breastplate, a cloak
  function taper(bx, bz) {
    const k = bx + ':' + bz;
    if (tapers[k]) return tapers[k];
    const g = new THREE.BoxGeometry(1, 1, 1, 1, 2, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = 0.5 - y; p.setX(i, p.getX(i) * (1 - (1 - bx) * t)); p.setZ(i, p.getZ(i) * (1 - (1 - bz) * t)); }
    g.computeVertexNormals();
    return (tapers[k] = g);
  }
  AV.geo = geo; AV.taper = taper;

  // the base materials (each figure clones its own)
  let BASE = null;
  function base() {
    if (BASE) return BASE;
    BASE = {
      suit: new THREE.MeshStandardMaterial({ color: 0x3a3a3e, roughness: 0.9 }),
      skin: new THREE.MeshStandardMaterial({ color: 0xc8957a, roughness: 0.75 }),
      glove: new THREE.MeshStandardMaterial({ color: 0x2c2620, roughness: 0.7 }),
      boot: new THREE.MeshStandardMaterial({ color: 0x2a231d, roughness: 0.65 }),
      hair: new THREE.MeshStandardMaterial({ color: 0x1e1814, roughness: 0.9 }),
      eye: new THREE.MeshBasicMaterial({ color: 0x0c0a08 }),
    };
    return BASE;
  }

  // the common figure on its own root. The joints (body, chest, head, arms: shoulder / elbow / hand, legs: hip / knee) stay where every pose expects them.
  // (the boxes of a figure and of what it wears have their edges softened, like a foe's: PG.rbox)
  AV.buildFigure = function () {
    const PG = G.Props.PG, GE = geo(), B = base();
    const M = {}; for (const k in B) M[k] = B[k].clone();
    const m = (parent, g, mat, sx, sy, sz, x, y, z, rx, ry, rz) => { const o = new THREE.Mesh((g === PG.box && PG.rbox) || g, mat); o.scale.set(sx, sy, sz); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = true; parent.add(o); return o; };
    const j = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
    const root = new THREE.Group(), J = { M };
    // (a body of masses like a foe's - ribs over a belly, shoulders, a skull with brow, jaw and nose, arms with their swells, hands
    // with fingers, thighs, calves, boots - melted into one surface joint by joint, gfx.js; its cloth and hide carry their own grain)
    const TX = (n) => (G.GFX && G.GFX.tex ? G.GFX.tex(n) : null), grain = (mat, n, uvk) => { const t = TX(n); if (t) { mat.map = t.map; mat.normalMap = t.normalMap; mat.roughnessMap = t.orm; mat.aoMap = t.orm; mat.userData.uvk = uvk; } };
    grain(M.suit, 'weave', 6); grain(M.glove, 'leather', 5); grain(M.boot, 'leather', 4);
    J.body = j(root, 0, 0.95, 0);                                       // pelvis pivot
    m(J.body, PG.sph, M.suit, 0.178, 0.15, 0.128, 0, -0.02, 0);        // hips
    J.chest = j(J.body, 0, 0.12, 0);
    m(J.chest, PG.sph, M.suit, 0.15, 0.28, 0.1, 0, 0.25, 0);           // the trunk's core
    m(J.chest, PG.sph, M.suit, 0.2, 0.2, 0.125, 0, 0.33, 0.005);       // ribs
    m(J.chest, PG.sph, M.suit, 0.16, 0.16, 0.11, 0, 0.12, 0.01);       // belly
    m(J.chest, PG.sph, M.suit, 0.16, 0.07, 0.09, 0, 0.5, -0.01);       // the yoke of the shoulders
    for (const s of [-1, 1]) m(J.chest, PG.sph, M.suit, 0.085, 0.075, 0.09, s * 0.215, 0.47, 0);
    m(J.chest, PG.cyl8, M.skin, 0.048, 0.1, 0.05, 0, 0.555, 0.005);    // neck
    J.head = j(J.chest, 0, 0.58, 0);
    m(J.head, PG.sph, M.skin, 0.105, 0.125, 0.115, 0, 0.125, -0.005);  // skull
    m(J.head, PG.box, M.skin, 0.13, 0.07, 0.11, 0, 0.04, 0.03);        // jaw
    m(J.head, PG.box, M.skin, 0.16, 0.03, 0.05, 0, 0.152, 0.085, 0.2); // brow
    m(J.head, PG.sph, M.skin, 0.02, 0.035, 0.028, 0, 0.1, 0.116);      // nose
    for (const s of [-1, 1]) { m(J.head, PG.sph, M.skin, 0.02, 0.032, 0.014, s * 0.108, 0.115, 0.0); m(J.head, PG.sph, M.eye, 0.014, 0.009, 0.008, s * 0.042, 0.128, 0.102); }
    m(J.head, PG.box, M.eye, 0.05, 0.006, 0.006, 0, 0.055, 0.086);     // mouth
    J.hood = m(J.head, PG.sph, M.hair, 0.112, 0.085, 0.125, 0, 0.185, -0.02); // hair (a class's hat hides it)
    J.arms = [];
    for (const s of [-1, 1]) {
      const sh = j(J.chest, s * 0.25, 0.48, 0);
      m(sh, PG.sph, M.suit, 0.066, 0.1, 0.07, 0, -0.04, 0); m(sh, PG.sph, M.suit, 0.056, 0.17, 0.06, 0, -0.16, 0);
      const el = j(sh, 0, -0.3, 0);
      m(el, PG.sph, M.suit, 0.05, 0.13, 0.054, 0, -0.1, 0.004); m(el, PG.cyl8, M.suit, 0.04, 0.26, 0.042, 0, -0.15, 0);
      const hand = j(el, 0, -0.3, 0);
      m(hand, PG.sph, M.glove, 0.042, 0.052, 0.03);
      for (let i = 0; i < 3; i++) m(hand, PG.sph, M.glove, 0.014, 0.04, 0.016, (i - 1) * 0.027, -0.062, 0.01);
      m(hand, PG.sph, M.glove, 0.015, 0.03, 0.016, -s * 0.043, -0.018, 0.02);   // thumb
      J.arms.push({ sh, el, hand });
    }
    J.legs = [];
    for (const s of [-1, 1]) {
      const hip = j(J.body, s * 0.1, -0.06, 0);
      m(hip, PG.sph, M.suit, 0.09, 0.25, 0.098, 0, -0.19, 0.005);
      const kn = j(hip, 0, -0.43, 0);
      m(kn, PG.sph, M.suit, 0.066, 0.16, 0.074, 0, -0.13, -0.014); m(kn, PG.cyl8, M.suit, 0.05, 0.36, 0.054, 0, -0.2, 0);
      m(kn, PG.cyl8, M.boot, 0.06, 0.17, 0.064, 0, -0.3, 0);           // the boot's leg
      m(kn, PG.box, M.boot, 0.1, 0.1, 0.16, 0, -0.4, 0.015);            // boot
      m(kn, PG.sph, M.boot, 0.05, 0.04, 0.07, 0, -0.425, 0.1);          // toe
      J.legs.push({ hip, kn });
    }
    if (G.GFX && G.GFX.fuse && G.Post && G.Post.active) {
      try { G.GFX.fuse(root, { keep: [J.hood] }, null, 'avatar', { still: true, pick: (c) => c !== J.hood && c.material !== M.eye }); root.traverse((o) => { if (o.isMesh) o.castShadow = true; }); } catch (e) { /* the body stays as it was built */ }
    }
    return { root, J };
  };
  AV.init = function (scene) {
    const PG = G.Props.PG;
    const gun = new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.4, metalness: 0.6 });
    const m = (parent, g, mat, sx, sy, sz, x, y, z, rx, ry, rz) => { const o = new THREE.Mesh((g === PG.box && PG.rbox) || g, mat); o.scale.set(sx, sy, sz); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = true; parent.add(o); return o; };
    { const F = AV.buildFigure(); root = F.root; J = F.J; AV._J = J; }
    // sidearm in the right hand (a blade instead in a duel)
    J.gun = m(J.arms[1].hand, PG.box, gun, 0.04, 0.06, 0.32, 0, -0.02, 0.12);
    J.blade = new THREE.Group(); J.arms[1].hand.add(J.blade);
    m(J.blade, PG.box, J.M.glove, 0.035, 0.045, 0.16, 0, -0.02, 0.06);
    m(J.blade, PG.box, gun, 0.14, 0.03, 0.03, 0, -0.02, 0.15);
    m(J.blade, PG.box, new THREE.MeshStandardMaterial({ color: 0xd8dce6, roughness: 0.2, metalness: 0.95 }), 0.02, 0.06, 0.62, 0, -0.02, 0.46);
    J.blade.visible = false;
    root.visible = false;
    scene.add(root);
    AV.root = root;
    AV.mats = mats(root);
  };
  // every material of a figure that can glow (pstatus.js lights your own body's up with a buff's colour)
  function mats(r) { const s = new Set(); r.traverse((o) => { const m = o.material; if (m && m.emissive && m.emissive.getHex() === 0) s.add(m); }); return [...s]; } // (what glows of itself, goggles and lenses, is left alone)

  // ---- the class's clothes over the common figure (also the bodies of team-mates in co-op, and the class screen's preview).
  // Colours per class: suit (under the clothes), main (the class's own colour), dark, accent (its brightest, the class colour itself), leather.
  const PAL = {
    soldier: { suit: 0x4a5236, main: 0x565f38, dark: 0x30361f, accent: 0x8a9a60, leather: 0x32281c },
    assault: { suit: 0x2a282a, main: 0x6a2a24, dark: 0x3a1a16, accent: 0x9c4636, leather: 0x241e1a },
    sniper: { suit: 0x1e2a38, main: 0x2c4466, dark: 0x141e2c, accent: 0x5a8ac8, leather: 0x20242a },
    blade: { suit: 0x26202a, main: 0x6a4426, dark: 0x24202e, accent: 0xa87a40, leather: 0x241e1a },
    heavy: { suit: 0x302a24, main: 0x6a4630, dark: 0x3a261a, accent: 0xa87850, leather: 0x4a3222 },
    mage: { suit: 0x211c2c, main: 0x33294a, dark: 0x261e3a, accent: 0x7a64ac, leather: 0x1e1826 },
    grenadier: { suit: 0x2c2a24, main: 0x5e5530, dark: 0x312d1e, accent: 0xb2a84a, leather: 0x3a2a1c },
  };
  AV.PAL = PAL;

  // ---- the grenadier (AV.dress). The padding is melted into one jacket like every class's clothes; the small hard things - the rounds
  // in the bandolier, the grenades on the belt, buckles, goggles, seams, soot - hang in groups of their own, so the melting leaves them
  // as they are. The jacket's surface is known as a few ellipsoids (the same ones it is built of): the bandolier, the closure and the
  // scorch marks are laid on it by casting rays from inside.
  function dressGrenadier(J, K) {
    const { PG, GE, P, mat, add, main, dark, acc, lea, steel, black } = K;
    const H = J.head, Ch = J.chest, B = J.body, A = J.arms, L = J.legs, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
    const TX = (n) => (G.GFX && G.GFX.tex ? G.GFX.tex(n) : null);
    const grain = (m, n, uvk, ns) => { if (m.userData.grained) return m; const t = TX(n); if (t) { m.map = t.map; m.normalMap = t.normalMap; m.roughnessMap = t.orm; m.aoMap = t.orm; m.userData.uvk = uvk; if (ns) m.normalScale.set(ns, ns); } m.userData.grained = 1; return m; };
    const canvas = grain(main, 'weave', 16, 0.7), dk = grain(dark, 'weave', 14, 0.7), hide = grain(lea, 'leather', 5);
    const web = grain(mat('gr_web', 0x50452e, { roughness: 0.95 }), 'weave', 9), loop = mat('gr_loop', 0x2c2017, { roughness: 0.62 });
    const bootDk = mat('gr_bootdk', 0x241a12, { roughness: 0.6 }), cord = mat('gr_cord', 0x5c4e32, { roughness: 1 });
    const brass = mat('gr_brass', 0x7a6434, { roughness: 0.5, metalness: 0.85 }), head = mat('gr_head', 0x3a3c2c, { roughness: 0.62, metalness: 0.5 });
    const thread = mat('gr_thread', 0x26221a, { roughness: 1 }), glass = mat('gr_glass', 0x0e1012, { roughness: 0.3, metalness: 0.7 });
    const band = mat('gr_band', 0x9a9240, { roughness: 0.85 });
    const dkP = mat('gr_dkP', dark.color.getHex(), { roughness: 0.9 }), webP = mat('gr_webP', 0x50452e, { roughness: 0.95 }), hideP = mat('gr_hideP', lea.color.getHex(), { roughness: 0.7 });   // (plain, for the small parts)   // (the class's yellow on cloth, dulled by soot: the armband)
    const _m4 = new THREE.Matrix4(), _x = V3(0, 0, 0), _y = V3(0, 0, 0);
    // a mesh lying on a surface: its z along the normal n, its y along d (laid flat into the surface)
    const orient = (o, n, d) => { _y.copy(d).addScaledVector(n, -d.dot(n)).normalize(); _x.crossVectors(_y, n).normalize(); o.quaternion.setFromRotationMatrix(_m4.makeBasis(_x, _y, n)); return o; };
    const grp = (parent) => { const g = new THREE.Group(); parent.add(g); J.dressed.push(g); return g; };
    const dm = (g, geo, m, sx, sy, sz, p, n, d) => { const o = new THREE.Mesh(geo === PG.box ? GE.plate : geo, m); o.scale.set(sx, sy, sz); o.position.copy(p); if (n) orient(o, n, d); o.castShadow = true; o.frustumCulled = false; g.add(o); return o; };
    const dr = (g, geo, m, sx, sy, sz, x, y, z, rx, ry, rz) => { const o = dm(g, geo, m, sx, sy, sz, V3(x, y, z)); o.rotation.set(rx || 0, ry || 0, rz || 0); return o; };

    // ---- the jacket: thick quilted canvas over the chest, the belly, a yoke and two padded shoulders, a high collar
    const E = [[0, 0.34, 0, 0.238, 0.22, 0.166], [0, 0.12, 0, 0.214, 0.2, 0.15], [0, 0.49, -0.005, 0.195, 0.085, 0.128], [-0.226, 0.5, 0, 0.092, 0.07, 0.1], [0.226, 0.5, 0, 0.092, 0.07, 0.1]], ET = E.slice(0, 3);
    for (const e of E) add(Ch, PG.sph, canvas, e[3], e[4], e[5], e[0], e[1], e[2]);
    add(Ch, PG.cyl8, canvas, 0.09, 0.1, 0.084, 0, 0.55, -0.005);
    const fE = (x, y, z, list) => { let v = 1e9; for (const e of list || E) { const a = (x - e[0]) / e[3], b = (y - e[1]) / e[4], c = (z - e[2]) / e[5]; v = Math.min(v, a * a + b * b + c * c - 1); } return v; };
    const surf = (c, d, list) => { let t = 0; while (t < 0.7 && fE(c.x + d.x * t, c.y + d.y * t, c.z + d.z * t, list) < 0) t += 0.005; let lo = Math.max(0, t - 0.005), hi = t; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (fE(c.x + d.x * m, c.y + d.y * m, c.z + d.z * m, list) < 0) lo = m; else hi = m; } return c.clone().addScaledVector(d, hi); };
    const nrm = (p) => { const h = 0.002; return V3(fE(p.x + h, p.y, p.z) - fE(p.x - h, p.y, p.z), fE(p.x, p.y + h, p.z) - fE(p.x, p.y - h, p.z), fE(p.x, p.y, p.z + h) - fE(p.x, p.y, p.z - h)).normalize(); };
    const front = (x, y, s, list) => surf(V3(x, y, 0), V3(0, 0, s || 1), list);   // (the jacket's face straight in front of (or behind) a point)
    const UP = V3(0, 1, 0), gJ = grp(Ch);
    // the quilting: stitched channels round the body, sunk into the padding
    for (const y of [0.115, 0.195, 0.275, 0.355, 0.435]) {
      const ax = surf(V3(0, y, 0), V3(1, 0, 0), ET).x, zf = front(0, y, 1, ET).z, zb = -front(0, y, -1, ET).z;
      for (const rz of [Math.PI / 2 - 1, -Math.PI / 2 - 1]) dr(gJ, GE.arc2, thread, ax * 1.006, (zf + zb) / 2 * 1.006, 0.25, 0, y, (zf - zb) / 2, Math.PI / 2, 0, rz);
    }
    dr(gJ, GE.ring, dkP, 0.091, 0.085, 0.4, 0, 0.6, -0.005, Math.PI / 2);              // the collar's edge, bound
    dr(gJ, GE.seam, thread, 0.092, 0.086, 0.3, 0, 0.53, -0.005, Math.PI / 2);
    // the closure: a storm flap down the right of the chest, three strap-and-buckle fastenings across it
    for (let i = 0; i < 9; i++) {
      const y0 = 0.49 - i * 0.052, y1 = y0 - 0.052, p0 = front(0.055, y0), p1 = front(0.055, y1), mid = p0.clone().add(p1).multiplyScalar(0.5), n = nrm(mid);
      dm(gJ, GE.plate, dkP, 0.058, p0.distanceTo(p1) * 1.12, 0.012, mid.addScaledVector(n, 0.004), n, p0.clone().sub(p1));
    }
    for (const y of [0.42, 0.3, 0.18]) {
      const p = front(0.04, y), n = nrm(p);
      dm(gJ, PG.box, hideP, 0.026, 0.1, 0.007, p.clone().addScaledVector(n, 0.014), n, V3(1, 0, 0));
      const b = front(0.09, y), nb = nrm(b), c = b.clone().addScaledVector(nb, 0.019);
      for (const [dx, dy, w, h] of [[0, 0.016, 0.034, 0.005], [0, -0.016, 0.034, 0.005], [-0.015, 0, 0.005, 0.036], [0.015, 0, 0.005, 0.036], [0, 0, 0.004, 0.032]]) { const o = dm(gJ, PG.box, steel, w, h, 0.006, c, nb, UP); o.translateX(dx); o.translateY(dy); }
    }
    // ---- the belt, and the grenades hung from it by leather tabs (the same shapes as the ones thrown: grenfx.js / gfx.js grenGeo)
    const ax = surf(V3(0, 0.03, 0), V3(1, 0, 0)).x + 0.014, az = front(0, 0.03).z + 0.014, azb = -front(0, 0.03, -1).z + 0.014;
    add(Ch, PG.cyl, hide, ax, 0.064, (az + azb) / 2, 0, 0.03, (az - azb) / 2);
    const gB = grp(Ch);
    for (const [x, y, w, h] of [[0, 0.054, 0.062, 0.007], [0, 0.006, 0.062, 0.007], [-0.028, 0.03, 0.007, 0.05], [0.028, 0.03, 0.007, 0.05]]) dr(gB, PG.box, steel, w, h, 0.008, x, y, az + 0.004);
    dr(gB, PG.box, loop, 0.034, 0.04, 0.006, 0.006, 0.03, az + 0.001);
    const belt = (th) => { const zc = (az - azb) / 2, rz = (az + azb) / 2, p = V3(ax * Math.sin(th), 0.03, zc + rz * Math.cos(th)), n = V3(Math.sin(th) / ax, 0, Math.cos(th) / rz).normalize(); return { p, n }; };
    const GF = G.GrenFX, kinds = ['g_cryo', 'g_fire', 'g_frag', 'g_toxic', 'g_frag', 'g_flash'];
    // (a grenade on the belt: the thrown one's model (grenfx.js) copied part by part in light shapes - each part a ten-sided drum, or the
    // fragmentation grenade's body an egg, or the spoon a plate, the size and place of the part and its colour - seen from a few metres
    // as the same thing, at a tenth of its vertices; their colours go to the matte and the metal shapes the bone's parts are put in)
    const BDK = 0.34, lowGren = (src, kind) => {
      const out = new THREE.Group(), bx = new THREE.Box3(), sz = V3(0, 0, 0), c = V3(0, 0, 0); src.updateMatrixWorld(true);
      let big = null, bn = 0; src.traverse((o) => { if (o.isMesh && o.geometry.attributes.position.count > bn) { bn = o.geometry.attributes.position.count; big = o; } });
      src.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        bx.setFromObject(o); bx.getSize(sz); bx.getCenter(c); if (sz.x < 1e-4 || sz.y < 1e-4) return;
        // (a part drawn with a texture over a light base colour: as dark as the texture makes it)
        const m = o.material, metal = (m.metalness || 0) >= 0.4 && o !== big, col = m.map ? m.color.clone().multiplyScalar(BDK).getHex() : m.color.getHex();   // (the body: painted)
        const mt = mat('gl' + (metal ? 'M' : 'P'), col, { roughness: metal ? 0.5 : 0.7, metalness: metal ? 0.8 : 0 });
        const spoon = o === src.userData.spoon, egg = kind === 'g_frag' && o === big;
        const q = new THREE.Mesh(spoon ? GE.plate : egg ? GE.ball : GE.c10, mt);
        if (egg) q.scale.set(sz.x / 2, sz.y / 2, sz.z / 2); else if (spoon) q.scale.copy(sz); else q.scale.set(sz.x / 2, sz.y, sz.z / 2);
        q.position.copy(c); q.castShadow = true; q.frustumCulled = false; out.add(q);
        // (the fragmentation grenade's cut segments: dark grooves round the egg)
        if (egg) for (const f of [-0.62, -0.31, 0, 0.31, 0.62]) { const r = Math.sqrt(1 - f * f) * 1.02, gq = new THREE.Mesh(GE.c10, mat('glG', new THREE.Color(col).multiplyScalar(0.45).getHex(), { roughness: 0.8 })); gq.scale.set(sz.x / 2 * r, sz.y * 0.035, sz.z / 2 * r); gq.position.set(c.x, c.y + f * sz.y / 2, c.z); out.add(gq); }
      });
      return out;
    };
    [-2.5, -2.0, -0.95, -0.47, 0.5, 2.25].forEach((th, i) => {
      const { p, n } = belt(th);
      dm(gB, PG.box, loop, 0.024, 0.062, 0.007, p.clone().addScaledVector(n, 0.006).addScaledVector(UP, -0.018), n, UP);
      dm(gB, PG.box, steel, 0.028, 0.006, 0.009, p.clone().addScaledVector(n, 0.009).addScaledVector(UP, -0.046), n, V3(-n.z, 0, n.x));
      if (!GF || !GF.build) return;
      let g = null; try { g = lowGren(GF.build(kinds[i]), kinds[i]); } catch (e) { g = null; }
      if (!g) return;
      g.scale.setScalar(0.82);
      g.position.copy(p).addScaledVector(n, 0.046).addScaledVector(UP, -0.085);
      g.rotation.set(0.12 * (i % 2 ? 1 : -1), Math.atan2(n.x, n.z) + (i % 3 - 1) * 0.35, 0.08 * (i % 2 ? -1 : 1), 'YXZ');
      gB.add(g);
    });
    // ---- the bandolier: canvas webbing over the left shoulder to the right hip, round the body, loops of leather holding the rounds
    // (a loop of the plane through the left shoulder and the right hip: rays from inside the body, turned round in that plane)
    const C = V3(0.02, 0.28, 0), u = V3(-0.33, 0.51, 0).normalize(), w = V3(0, 0, 1);
    const ray = (ph) => surf(C, w.clone().multiplyScalar(Math.cos(ph)).addScaledVector(u, Math.sin(ph)));
    const gS = grp(Ch), N = 48, pts = []; for (let i = 0; i <= N; i++) pts.push(ray(i / N * Math.PI * 2));
    for (let i = 0; i < N; i++) {
      const a = pts[i], b = pts[i + 1], mid = a.clone().add(b).multiplyScalar(0.5), n = nrm(mid);
      dm(gS, GE.plate, web, 0.064, a.distanceTo(b) * 1.15, 0.01, mid.clone().addScaledVector(n, 0.013), n, b.clone().sub(a));
      if (i % 2 === 0) for (const s of [-1, 1]) { const o = dm(gS, GE.plate, thread, 0.0025, a.distanceTo(b) * 1.1, 0.012, mid.clone().addScaledVector(n, 0.0135), n, b.clone().sub(a)); o.translateX(s * 0.026); }
    }
    const round = (ph, k) => {
      const p = ray(ph), n = nrm(p), d = ray(ph + 0.01).sub(ray(ph - 0.01)).normalize(), a = V3(0, 0, 0).crossVectors(n, d).normalize();
      if (a.y < 0) a.negate();
      const g = new THREE.Group(); g.position.copy(p).addScaledVector(n, 0.036); _x.crossVectors(a, n).normalize(); g.quaternion.setFromRotationMatrix(_m4.makeBasis(_x, a, n)); gS.add(g);
      dr(g, PG.cyl8, brass, 0.017, 0.05, 0.017, 0, -0.014, 0);                 // the case
      dr(g, PG.cyl8, brass, 0.0195, 0.006, 0.0195, 0, -0.04, 0);               // its rim
      dr(g, GE.nose, head, 0.0172, 0.032, 0.0172, 0, 0.011, 0);                 // the round's nose, dull painted steel
      dr(g, PG.cyl8, k % 3 === 1 ? acc : head, 0.0176, 0.006, 0.0176, 0, 0.016, 0); // a band of yellow on every third: the marked ones
      dr(g, PG.cyl8, loop, 0.0215, 0.022, 0.0215, 0, -0.016, -0.004);          // the leather loop round it
    };
    let k = 0; for (let ph = -0.98; ph <= 1.12; ph += 0.262) round(ph, k++);
    for (let ph = Math.PI - 0.95; ph <= Math.PI + 0.75; ph += 0.262) round(ph, k++);
    { const p = ray(-1.42), n = nrm(p), d = ray(-1.41).sub(ray(-1.43));        // a pouch on the strap at the hip, its flap buckled
      const o = dm(gS, PG.rbox, webP, 0.075, 0.085, 0.04, p.clone().addScaledVector(n, 0.032), n, d); o.rotateZ(Math.PI / 2);
      const f = dm(gS, PG.rbox, dkP, 0.08, 0.04, 0.044, p.clone().addScaledVector(n, 0.034), n, d); f.rotateZ(Math.PI / 2); f.translateX(0.024);
      const s = dm(gS, PG.box, brass, 0.012, 0.012, 0.006, p.clone().addScaledVector(n, 0.056), n, d); s.rotateZ(Math.PI / 2); s.translateX(0.012); }
    // ---- the skirt of the jacket to mid-thigh, split at the front, its hem bound
    add(B, GE.skirt, canvas, 0.234, 0.3, 0.172, 0, -0.01, 0);
    const gK = grp(B);
    dr(gK, GE.ring, loop, 0.235, 0.173, 0.3, 0, -0.158, 0, Math.PI / 2);
    dr(gK, GE.seam, thread, 0.22, 0.162, 0.3, 0, -0.08, 0, Math.PI / 2);
    dr(gK, PG.box, thread, 0.005, 0.26, 0.006, 0.05, -0.02, 0.152, -0.13);
    // the haversack on the left hip behind, a coil of fuse cord tied to it
    dr(gK, PG.rbox, webP, 0.18, 0.16, 0.07, -0.11, -0.04, -0.185, 0.05, 0.3, 0);
    dr(gK, PG.rbox, dkP, 0.186, 0.075, 0.078, -0.11, 0.015, -0.188, 0.05, 0.3, 0);
    dr(gK, PG.box, loop, 0.022, 0.12, 0.006, -0.11, 0.0, -0.228, 0.05, 0.3, 0);
    dr(gK, PG.box, brass, 0.014, 0.014, 0.006, -0.11, -0.04, -0.231, 0.05, 0.3, 0);
    for (let i = 0; i < 4; i++) dr(gK, GE.ring, cord, 0.052, 0.058, 0.32, -0.23 + i * 0.006, -0.06 - i * 0.004, -0.13, 0.1 * i, Math.PI / 2 + 0.3, 0);
    // ---- sleeves: padded and quilted like the body, an armband in the class's yellow on the left, gauntlet gloves
    A.forEach((a, i) => {
      add(a.sh, PG.sph, canvas, 0.08, 0.17, 0.082, 0, -0.13, 0); add(a.sh, PG.sph, canvas, 0.074, 0.06, 0.078, 0, -0.02, 0);   // (two, so they are melted into one sleeve)
      add(a.el, PG.sph, canvas, 0.066, 0.13, 0.068, 0, -0.08, 0); add(a.el, PG.cyl8, canvas, 0.058, 0.15, 0.06, 0, -0.16, 0);
      const g = grp(a.sh);
      for (const y of [-0.07, -0.21]) { const s = Math.sqrt(1 - Math.pow((y + 0.13) / 0.17, 2)); dr(g, GE.seam, thread, 0.08 * s * 1.03, 0.082 * s * 1.03, 0.25, 0, y, 0, Math.PI / 2); }
      if (i === 0) { dr(g, PG.cyl8, band, 0.088, 0.045, 0.09, 0, -0.14, 0); for (const y of [-0.12, -0.16]) dr(g, GE.seam, thread, 0.089, 0.091, 0.2, 0, y, 0, Math.PI / 2); }
      add(a.el, GE.cuff, grain(mat('gr_hide2', P.leather, { roughness: 0.7, side: THREE.DoubleSide }), 'leather', 5), 0.068, 0.11, 0.07, 0, -0.245, 0, Math.PI);
      add(a.hand, PG.sph, hide, 0.048, 0.058, 0.036, 0, 0.004, 0);
    });
    // ---- knee boots with a turned-down top and a strap, padded knees
    for (const l of L) {
      add(l.kn, PG.cyl8, hide, 0.067, 0.25, 0.071, 0, -0.245, 0);
      add(l.kn, PG.sph, canvas, 0.07, 0.075, 0.046, 0, -0.005, 0.042);
      const g = grp(l.kn);
      dr(g, GE.tube, bootDk, 0.074, 0.045, 0.078, 0, -0.118, 0);
      dr(g, GE.tube, loop, 0.07, 0.014, 0.074, 0, -0.2, 0);
      dr(g, PG.box, black, 0.006, 0.02, 0.018, (l === L[0] ? -1 : 1) * 0.07, -0.2, 0);
    }
    // ---- the head: a padded leather cap with ear flaps and a neck curtain, goggles down over the eyes, soot over the face
    J.hood.visible = false;
    add(H, GE.dome, hide, 0.122, 0.118, 0.13, 0, 0.15, -0.008);
    const gH = grp(H);
    dr(gH, GE.ring, hideP, 0.122, 0.13, 0.55, 0, 0.152, -0.008, Math.PI / 2);
    for (let i = 0; i < 3; i++) dr(gH, GE.arc, thread, 0.13, 0.12, 0.25, 0, 0.15, -0.008, 0, Math.PI / 2 + (i - 1) * 0.55, 0);   // the cap's panel seams, front to back
    dr(gH, GE.curtain, grain(mat('gr_hide2', P.leather, { roughness: 0.7, side: THREE.DoubleSide }), 'leather', 5), 0.121, 0.11, 0.129, 0, 0.098, -0.008);
    for (const s of [-1, 1]) { dr(gH, PG.box, loop, 0.007, 0.06, 0.008, s * 0.1, 0.02, 0.035, 0, 0, s * 0.3); dr(gH, PG.box, steel, 0.009, 0.01, 0.01, s * 0.115, 0.05, 0.022); }   // (the chin straps, unbuckled)
    dr(gH, GE.ring, black, 0.127, 0.131, 0.28, 0, 0.138, -0.003, Math.PI / 2 - 0.14);
    for (const s of [-1, 1]) {
      dr(gH, PG.cyl8, black, 0.031, 0.02, 0.031, s * 0.044, 0.13, 0.107, Math.PI / 2, 0, 0).rotation.set(Math.PI / 2, 0, -s * 0.28, 'YXZ');
      dr(gH, PG.cyl8, brass, 0.029, 0.012, 0.029, s * 0.046, 0.13, 0.121, Math.PI / 2, 0, 0).rotation.set(Math.PI / 2, 0, -s * 0.28, 'YXZ');
      dr(gH, PG.cyl8, glass, 0.023, 0.004, 0.023, s * 0.0475, 0.13, 0.1275, Math.PI / 2, 0, 0).rotation.set(Math.PI / 2, 0, -s * 0.28, 'YXZ');
    }
    dr(gH, PG.box, black, 0.022, 0.008, 0.01, 0, 0.132, 0.12);
    // the soot (and the scorch on the jacket): a film over the melted surfaces, laid once they are melted (AV.dress calls it after)
    if (J.M) J.M.skin.color.setHex(0x85624f);
    J.afterFuse = () => sootPaint(J, canvas, J.M && J.M.skin);
    // the small parts put together bone by bone (what one bone carries moves as one: the grenades on the belt too), a few shapes for each
    const kids = (b) => b.children.filter((o) => !o.isMesh && J.dressed.includes(o));
    mergeBone(J, [gJ, gB, gS], 'grC'); mergeBone(J, [gK], 'grB'); mergeBone(J, [gH], 'grH');
    A.forEach((a, i) => { mergeBone(J, kids(a.sh), 'grS' + i); mergeBone(J, kids(a.el), 'grE' + i); });
    L.forEach((l, i) => mergeBone(J, kids(l.kn), 'grK' + i));
  }
  // ---- the small parts on one bone put together. The matte ones in one shape and the metal ones in another, each part's colour carried
  // by its vertices (vMatte / vMetal: the figure's own); a part with a texture, a see-through, two-sided, glossy or glowing one in a
  // shape of its own material. Their corners stay shared (indexed): a ring or a ball is not five times its vertices. A part marked
  // keep, and all under it, stays as it is. The shapes are kept by key (the same figure dressed again, or another of the class)
  const MERGED = {};
  function vtxMats(J) {
    const mc = J.mc || (J.mc = {});
    return { matte: mc.vMatte || (mc.vMatte = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85, metalness: 0 })),
      metal: mc.vMetal || (mc.vMetal = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.52, metalness: 0.8 })) };
  }
  function bucketOf(m) {
    if (!m || Array.isArray(m) || !m.isMeshStandardMaterial || m.transparent || m.side === THREE.DoubleSide || m.map || m.normalMap || m.vertexColors || m.roughness < 0.25) return null;
    if (m.emissive && m.emissive.getHex() !== 0 && m.emissiveIntensity > 0) return null;
    return (m.metalness || 0) >= 0.4 ? 'metal' : 'matte';
  }
  // parts: [{ g: geometry, m4: its place, c: its colour }] -> one indexed geometry (position, normal, uv, and the colour if asked)
  function mergeIdx(parts, withCol) {
    let nv = 0, ni = 0;
    for (const p of parts) { const n = p.g.attributes.position.count; nv += n; ni += p.g.index ? p.g.index.count : n; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = withCol ? new Float32Array(nv * 3) : null;
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), v = new THREE.Vector3(), nm = new THREE.Matrix3();
    let o = 0, oi = 0;
    for (const p of parts) {
      const g = p.g, P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, n = P.count; nm.getNormalMatrix(p.m4);
      for (let i = 0; i < n; i++) {
        const j = (o + i) * 3;
        v.fromBufferAttribute(P, i).applyMatrix4(p.m4); pos[j] = v.x; pos[j + 1] = v.y; pos[j + 2] = v.z;
        if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[j] = v.x; nor[j + 1] = v.y; nor[j + 2] = v.z; }
        if (T) { uv[(o + i) * 2] = T.getX(i); uv[(o + i) * 2 + 1] = T.getY(i); }
        if (col) { col[j] = p.c.r; col[j + 1] = p.c.g; col[j + 2] = p.c.b; }
      }
      if (g.index) { const I = g.index; for (let i = 0; i < I.count; i++) idx[oi + i] = I.getX(i) + o; oi += I.count; }
      else { for (let i = 0; i < n; i++) idx[oi + i] = o + i; oi += n; }
      o += n;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere();
    return out;
  }
  // everything under the groups gs (all on one bone) put into the first of them
  function mergeBone(J, gs, key) {
    gs = gs.filter(Boolean); if (!gs.length) return;
    const g0 = gs[0]; g0.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g0.matrixWorld).invert(), by = new Map(), VM = vtxMats(J);
    const walk = (o) => { for (const c of o.children.slice()) { if (c.userData.keep) continue; if (c.isMesh) { const b = bucketOf(c.material), k = b || c.material; if (!by.has(k)) by.set(k, []); by.get(k).push(c); } else walk(c); } };
    for (const g of gs) { g.updateMatrixWorld(true); walk(g); }
    let i = 0;
    for (const [k, list] of by) {
      const vc = typeof k === 'string', mt = vc ? VM[k] : k, kk = key + '|' + (vc ? k : i++ + ':' + mt.color.getHex()) + '|' + list.length;
      if (!vc && list.length < 2 && list[0].parent === g0) continue;
      const geo = MERGED[kk] || (MERGED[kk] = mergeIdx(list.map((c) => ({ g: c.geometry, m4: new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld), c: c.material.color })), vc));
      for (const c of list) c.parent.remove(c);
      const o = new THREE.Mesh(geo, mt); o.castShadow = true; o.frustumCulled = false; g0.add(o);
    }
  }
  // ---- soot and scorch as a thin film over a figure's melted surfaces (the grenadier's): each point of the surface takes a darkness of
  // its own - grime all over, heavier toward the hem, burned patches with ragged edges; a face sooted all over but cleaner where the
  // goggles sat. Worked out in the figure's own frame (feet at 0, facing +z), so a figure always wears the same marks.
  const BURNS = [[-0.13, 1.19, 0.17, 0.075, 0.85], [0.13, 1.52, 0.16, 0.05, 0.6], [0.09, 1.32, -0.17, 0.085, 0.8], [-0.11, 1.52, -0.15, 0.055, 0.65], [-0.1, 0.84, 0.18, 0.06, 0.75], [0.14, 0.9, -0.18, 0.05, 0.6], [0.33, 1.28, 0.04, 0.05, 0.6], [-0.3, 1.05, 0.05, 0.045, 0.55]];
  const nz = (x, y, z) => Math.sin(x * 37.1 + Math.sin(y * 23.3) * 1.7) * Math.sin(y * 41.7 + Math.sin(z * 29.1) * 1.3) * Math.sin(z * 33.3 + Math.sin(x * 27.9) * 1.5);
  const nz2 = (x, y, z) => 0.6 * nz(x, y, z) + 0.4 * nz(x * 2.3 + 1.1, y * 2.1 + 0.7, z * 2.6 + 0.3);
  function sootAt(x, y, z, face) {
    if (face) {
      let a = 0.5 + 0.38 * nz2(x * 3.2, y * 3.2, z * 3.2) + 0.12 * Math.sin(x * 140) * Math.min(1, Math.max(0, 1.77 - y) * 12);   // (runs down the cheeks)
      for (const s of [-1, 1]) { const d = Math.hypot((x - s * 0.045) / 0.042, (y - 1.778) / 0.034); if (d < 1.25) a *= 0.25 + 0.6 * Math.max(0, d - 0.8) / 0.45; }
      return Math.max(0, Math.min(0.88, a));
    }
    let a = 0.2 + 0.16 * nz2(x, y, z) + Math.max(0, Math.min(1, (1.02 - y) / 0.25)) * 0.4;
    for (const b of BURNS) { const d = Math.hypot(x - b[0], y - b[1], z - b[2]) / b[3] * (1 + 0.35 * nz(x * 3, y * 3, z * 3)); if (d < 1.8) a = Math.max(a, Math.min(0.97, b[4] * 1.15) * Math.exp(-d * d * 1.3)); }
    return Math.max(0, Math.min(0.97, a));
  }
  // (laid on the vertices of the cloth and of the face: every surface of either takes a copy of its shape with a colour of its own - a
  // surface may be shared with other figures - and the two materials take their colours from the vertices. Undone as the figure is
  // dressed again: J.sootUndo)
  function sootPaint(J, cloth, skin) {
    const top = J.body.parent; if (!top) return;
    top.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(top.matrixWorld).invert(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), undo = [];
    top.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
      const face = !!skin && o.material === skin; if (o.material !== cloth && !face) return;
      const g0 = o.geometry, g = g0.clone(), ps = g.attributes.position, col = new Float32Array(ps.count * 3);
      m4.multiplyMatrices(inv, o.matrixWorld);
      // (a little deeper than the film's darkness: the film covered the surface's shine too, the colour does not)
      for (let i = 0; i < ps.count; i++) { v.fromBufferAttribute(ps, i).applyMatrix4(m4); const k = Math.pow(1 - sootAt(v.x, v.y, v.z, face), face ? 1.5 : 1.25); col[i * 3] = k; col[i * 3 + 1] = k * 0.985; col[i * 3 + 2] = k * 0.97; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.geometry = g; undo.push([o, g0]);
    });
    for (const m of [cloth, skin]) if (m && !m.vertexColors) { m.vertexColors = true; m.needsUpdate = true; }
    J.sootUndo = () => {
      for (const [o, g0] of undo) if (o.geometry !== g0) { o.geometry.dispose(); o.geometry = g0; }
      if (skin && skin.vertexColors) { skin.vertexColors = false; skin.needsUpdate = true; }
    };
  }
  AV.dress = function (J, cls) {
    if (J.sootUndo) { try { J.sootUndo(); } catch (e) { /* as it is */ } J.sootUndo = null; }
    for (const o of J.dressed || []) if (o.parent) o.parent.remove(o);
    J.afterFuse = null;
    J.dressed = []; J.orbs = null; J.dressCls = cls;
    if (J.hood) J.hood.visible = true;
    J.chest.scale.setScalar(1);
    const PG = G.Props.PG, GE = geo(), C = G.Classes && G.Classes.BY[cls], P = PAL[cls]; if (!C || !P) return;
    const mc = J.mc || (J.mc = {});
    // (kept by name and colour: a figure dressed again as another class must not keep the last class's colours)
    const mat = (k, col, o) => { const kk = k + ':' + col; return mc[kk] || (mc[kk] = new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.85 }, o || {}))); };
    const add = (parent, g, mt, sx, sy, sz, x, y, z, rx, ry, rz) => { const o = new THREE.Mesh((g === PG.box && PG.rbox) || g, mt); o.scale.set(sx, sy, sz); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = true; o.frustumCulled = false; parent.add(o); J.dressed.push(o); return o; };
    // the suit, the gloves and the boots take the class's colours (and the skin is clean again: the grenadier's is sooted)
    if (J.M) { J.M.suit.color.setHex(P.suit); J.M.glove.color.setHex(P.leather); J.M.boot.color.setHex(P.leather); J.M.skin.color.copy(base().skin.color); }
    const main = mat('main', P.main), dark = mat('dark', P.dark), acc = mat('acc', P.accent, { roughness: 0.55 }), lea = mat('lea', P.leather, { roughness: 0.7 });
    const steel = mat('steel', 0x6a6e74, { roughness: 0.55, metalness: 0.8 }), black = mat('black', 0x16130f, { roughness: 0.7 });
    const H = J.head, Ch = J.chest, B = J.body, A = J.arms, L = J.legs;
    switch (cls) {
      case 'soldier': {
        // helmet with goggles, a plate carrier with magazine pouches, a pack with a bedroll, knee pads
        J.hood.visible = false;
        add(H, GE.dome, main, 0.15, 0.13, 0.158, 0, 0.15, -0.005);
        add(H, PG.cyl, dark, 0.158, 0.014, 0.166, 0, 0.152, -0.005);
        for (const s of [-1, 1]) add(H, PG.box, black, 0.012, 0.1, 0.02, s * 0.112, 0.08, 0.02);
        add(H, PG.box, black, 0.17, 0.025, 0.02, 0, 0.215, 0.135);
        const lens = mat('lens', 0xffc040, { emissive: 0x5a3a00, roughness: 0.2 });
        for (const s of [-1, 1]) add(H, PG.cyl8, lens, 0.03, 0.02, 0.03, s * 0.045, 0.218, 0.142, Math.PI / 2);
        add(Ch, PG.sph, dark, 0.235, 0.2, 0.158, 0, 0.31, 0);
        for (const x of [-0.12, 0, 0.12]) add(Ch, PG.box, main, 0.085, 0.11, 0.05, x, 0.2, 0.16);
        add(Ch, PG.box, main, 0.07, 0.08, 0.04, 0.13, 0.4, 0.16);
        add(Ch, PG.box, black, 0.36, 0.05, 0.25, 0, 0.06, 0);
        for (const s of [-1, 1]) add(Ch, PG.box, main, 0.07, 0.08, 0.06, s * 0.15, 0.04, 0.12);
        add(Ch, PG.box, main, 0.32, 0.36, 0.14, 0, 0.3, -0.2);
        add(Ch, PG.cyl8, dark, 0.065, 0.32, 0.065, 0, 0.53, -0.2, 0, 0, Math.PI / 2);
        add(A[0].sh, PG.box, acc, 0.02, 0.05, 0.05, -0.052, -0.08, 0);
        for (const l of L) add(l.kn, PG.box, dark, 0.12, 0.09, 0.06, 0, 0, 0.055);
        break;
      }
      case 'assault': {
        // a red bandana with its tails, goggles up on the forehead, a scarf over the mouth, a light vest with a bandolier, red armbands
        add(H, PG.cyl8, main, 0.125, 0.045, 0.13, 0, 0.185, 0);
        add(H, PG.box, main, 0.03, 0.15, 0.05, 0.03, 0.15, -0.14, 0.6, 0, 0.2); add(H, PG.box, main, 0.03, 0.12, 0.05, -0.03, 0.15, -0.14, 0.7, 0, -0.25);
        add(H, PG.box, black, 0.21, 0.035, 0.03, 0, 0.225, 0.1);
        const lens = mat('lens', 0xffc040, { emissive: 0x6a4000, roughness: 0.2 });
        for (const s of [-1, 1]) add(H, PG.cyl8, lens, 0.034, 0.02, 0.034, s * 0.048, 0.228, 0.115, Math.PI / 2);
        add(H, PG.cyl8, dark, 0.118, 0.07, 0.124, 0, 0.055, 0.004);
        add(Ch, PG.sph, dark, 0.225, 0.18, 0.148, 0, 0.32, 0);
        for (const s of [-1, 1]) add(Ch, PG.box, main, 0.03, 0.3, 0.02, s * 0.12, 0.32, 0.14);
        add(Ch, PG.box, black, 0.05, 0.62, 0.03, 0, 0.28, 0.15, 0, 0, 0.62);
        const brass = mat('brass', 0xc8a050, { roughness: 0.35, metalness: 0.8 });
        for (let i = 0; i < 5; i++) add(Ch, PG.cyl8, brass, 0.012, 0.04, 0.012, -0.16 + i * 0.08, 0.06 + i * 0.105, 0.17, 0, 0, 0.62);
        add(A[0].sh, PG.sph, main, 0.12, 0.07, 0.12, 0, 0.02, 0);
        for (const a of A) add(a.sh, PG.cyl8, main, 0.058, 0.04, 0.058, 0, -0.14, 0);
        for (const l of L) add(l.hip, PG.box, main, 0.012, 0.38, 0.02, (l === L[0] ? -1 : 1) * 0.064, -0.21, 0);
        break;
      }
      case 'sniper': {
        // a blue hood open at the face, a mask, a scope's eyepiece on the right eye, a capelet and a long cloak torn at its hem
        J.hood.visible = false;
        const hood = mat('hood', P.main, { side: THREE.DoubleSide });
        add(H, GE.hood, hood, 0.15, 0.165, 0.155, 0, 0.135, -0.012);
        add(H, PG.cone, hood, 0.06, 0.14, 0.05, 0, 0.17, -0.17, -2.0);
        add(H, PG.box, dark, 0.15, 0.065, 0.05, 0, 0.065, 0.088);
        add(H, PG.cyl8, black, 0.026, 0.035, 0.026, 0.045, 0.14, 0.12, Math.PI / 2);
        add(H, PG.cyl8, new THREE.MeshBasicMaterial({ color: P.accent }), 0.02, 0.01, 0.02, 0.045, 0.14, 0.14, Math.PI / 2);
        add(Ch, GE.cape, main, 0.29, 0.15, 0.19, 0, 0.47, -0.005);
        add(Ch, taper(1.15, 1), main, 0.46, 0.95, 0.03, 0, 0.06, -0.165, 0.12);
        for (let i = 0; i < 6; i++) add(Ch, PG.box, i % 2 ? dark : main, 0.075, 0.2, 0.02, -0.2 + i * 0.08, -0.48, -0.23 - (i % 3) * 0.01, 0.16, 0, (i - 2.5) * 0.08);
        for (const a of A) add(a.el, PG.cyl8, dark, 0.055, 0.16, 0.055, 0, -0.17, 0);
        add(Ch, PG.box, black, 0.36, 0.05, 0.25, 0, 0.06, 0);
        break;
      }
      case 'blade': {
        // an orange haori over a dark kimono, wide sleeves, a dark hakama, a white hachimaki and obi, a sheath across the back, a topknot
        const wh = mat('white', 0xece6da);
        add(H, PG.sph, J.M ? J.M.hair : black, 0.04, 0.05, 0.04, 0, 0.27, -0.06);
        add(H, PG.cyl8, wh, 0.123, 0.026, 0.129, 0, 0.17, 0);
        add(H, PG.box, wh, 0.02, 0.14, 0.035, 0.02, 0.13, -0.14, 0.45, 0, 0.15); add(H, PG.box, wh, 0.02, 0.12, 0.035, -0.02, 0.13, -0.14, 0.55, 0, -0.2);
        add(Ch, PG.sph, main, 0.235, 0.3, 0.15, 0, 0.27, 0); add(Ch, PG.sph, main, 0.2, 0.09, 0.12, 0, 0.49, -0.005);
        add(Ch, PG.box, dark, 0.11, 0.3, 0.02, 0, 0.36, 0.135);
        for (const s of [-1, 1]) add(Ch, PG.box, wh, 0.025, 0.24, 0.02, s * 0.05, 0.4, 0.14, 0, 0, s * 0.35);
        add(Ch, PG.box, wh, 0.37, 0.065, 0.26, 0, 0.06, 0);
        add(Ch, PG.box, acc, 0.06, 0.04, 0.03, 0.07, 0.06, 0.13);
        add(B, PG.box, main, 0.47, 0.22, 0.28, 0, -0.07, 0);
        add(B, PG.box, mat('band', 0x9a5a14), 0.475, 0.03, 0.285, 0, -0.17, 0);
        for (const a of A) { add(a.sh, PG.box, main, 0.15, 0.3, 0.16, 0, -0.14, 0); add(a.sh, PG.box, wh, 0.152, 0.025, 0.162, 0, -0.29, 0); }
        add(B, GE.flare, dark, 0.24, 0.6, 0.2, 0, -0.42, 0);
        for (const x of [-0.08, 0, 0.08]) add(B, PG.box, black, 0.008, 0.5, 0.01, x, -0.42, 0.19, -0.12);
        add(Ch, PG.cyl8, black, 0.03, 0.85, 0.03, 0.05, 0.3, -0.17, 0, 0, 0.6);
        add(Ch, PG.cyl8, acc, 0.034, 0.05, 0.034, 0.16, 0.48, -0.17, 0, 0, 0.6);
        add(Ch, PG.cyl8, wh, 0.035, 0.12, 0.035, 0.29, 0.66, -0.17, 0, 0, 0.6);
        break;
      }
      case 'heavy': {
        // a great helm with a visor slit and a brown crest, a breastplate, layered pauldrons, a brown tabard and cape, vambraces, greaves
        J.hood.visible = false;
        const bronze = mat('bronze', 0xb08850, { roughness: 0.35, metalness: 0.8 });
        const hg = G.GFX && G.GFX.foeGear ? G.GFX.foeGear('helm') : null;   // (the great helm the cursed knights wear, to a man's measure: gfx.js)
        if (hg) { const hj = new THREE.Group(); hj.position.set(0, 0.005, 0); hj.scale.setScalar(0.82); H.add(hj); J.dressed.push(hj); const HM = { steel, trim: bronze, dark: black, mail: mat('mail', 0x2e2e33, { roughness: 0.75, metalness: 0.6 }) }; for (const q of hg) { const o = new THREE.Mesh(q.g, HM[q.m] || steel); o.castShadow = true; o.frustumCulled = false; hj.add(o); } }
        else { add(H, PG.cyl8, steel, 0.14, 0.27, 0.15, 0, 0.13, 0); add(H, GE.dome, steel, 0.14, 0.07, 0.15, 0, 0.265, 0); add(H, PG.box, black, 0.19, 0.022, 0.02, 0, 0.15, 0.147); add(H, PG.box, black, 0.02, 0.08, 0.02, 0, 0.09, 0.147); add(H, PG.box, main, 0.03, 0.1, 0.24, 0, 0.35, -0.01); }
        add(Ch, PG.sph, steel, 0.24, 0.24, 0.17, 0, 0.34, 0.01); add(Ch, PG.sph, steel, 0.06, 0.2, 0.05, 0, 0.34, 0.15);
        add(Ch, PG.box, steel, 0.38, 0.1, 0.27, 0, 0.1, 0);
        for (const s of [-1, 1]) { add(Ch, PG.sph, steel, 0.15, 0.1, 0.155, s * 0.28, 0.5, 0, 0, 0, -s * 0.3); add(Ch, PG.sph, steel, 0.125, 0.085, 0.135, s * 0.32, 0.43, 0, 0, 0, -s * 0.5); }
        add(Ch, PG.oct, acc, 0.07, 0.012, 0.07, 0, 0.38, 0.155, Math.PI / 2);
        add(Ch, PG.box, lea, 0.4, 0.06, 0.29, 0, 0.03, 0); add(Ch, PG.box, bronze, 0.06, 0.05, 0.02, 0, 0.03, 0.15);
        add(B, PG.box, main, 0.26, 0.48, 0.02, 0, -0.16, 0.135); add(B, PG.box, main, 0.26, 0.48, 0.02, 0, -0.16, -0.135);
        add(B, PG.box, acc, 0.265, 0.03, 0.025, 0, -0.39, 0.135);
        add(Ch, taper(1.25, 1), dark, 0.5, 1.05, 0.03, 0, 0.0, -0.185, 0.1);
        for (const a of A) { add(a.el, PG.cyl8, steel, 0.065, 0.2, 0.065, 0, -0.15, 0); add(a.hand, PG.box, steel, 0.08, 0.06, 0.085, 0, 0.02, 0); }
        for (const l of L) { add(l.kn, PG.cyl8, steel, 0.075, 0.32, 0.075, 0, -0.2, 0.005); add(l.kn, PG.sph, steel, 0.075, 0.065, 0.07, 0, 0, 0.04); add(l.kn, PG.box, steel, 0.125, 0.06, 0.2, 0, -0.36, 0.05); }
        J.chest.scale.setScalar(1.1);
        break;
      }
      case 'mage': {
        // a purple hood with the face in shadow and two glowing eyes, a robe trimmed with gold, a capelet, bell sleeves, a sash, a book; orbs
        J.hood.visible = false;
        const hood = mat('hood', P.main, { side: THREE.DoubleSide }), gold = mat('gold', 0x8c7036, { roughness: 0.5, metalness: 0.8 });
        add(H, GE.hood, hood, 0.16, 0.175, 0.165, 0, 0.13, -0.012);
        add(H, PG.cone, hood, 0.07, 0.17, 0.06, 0, 0.2, -0.17, -2.1);
        add(H, PG.sph, mat('shade', 0x0a0810, { roughness: 1 }), 0.119, 0.135, 0.123, 0, 0.12, 0.004); // (the face lost in the hood's shadow)
        for (const s of [-1, 1]) add(H, PG.sph, new THREE.MeshBasicMaterial({ color: P.accent }), 0.02, 0.013, 0.01, s * 0.042, 0.135, 0.124);
        add(Ch, PG.sph, main, 0.225, 0.29, 0.15, 0, 0.27, 0);
        for (const s of [-1, 1]) add(Ch, PG.box, gold, 0.025, 0.22, 0.02, s * 0.05, 0.42, 0.137, 0, 0, s * 0.4);
        add(Ch, PG.box, gold, 0.03, 0.34, 0.02, 0, 0.17, 0.137);
        add(Ch, GE.cape, dark, 0.28, 0.16, 0.19, 0, 0.47, 0);
        add(Ch, GE.ring, gold, 0.28, 0.19, 0.4, 0, 0.395, 0, Math.PI / 2);
        add(Ch, PG.box, gold, 0.42, 0.06, 0.28, 0, 0.06, 0);
        add(B, GE.flare, main, 0.25, 0.86, 0.22, 0, -0.43, 0);
        for (const s of [-1, 1]) add(B, PG.box, gold, 0.025, 0.84, 0.02, s * 0.06, -0.43, 0.18, -0.1);
        add(B, GE.ring, gold, 0.25, 0.22, 0.5, 0, -0.85, 0, Math.PI / 2);
        add(B, PG.box, gold, 0.035, 0.22, 0.02, 0.1, -0.08, 0.15);
        add(B, PG.box, mat('book', 0x3a2418), 0.12, 0.15, 0.045, -0.17, -0.02, 0.06, 0, 0.35, 0); add(B, PG.box, gold, 0.124, 0.02, 0.05, -0.17, -0.02, 0.06, 0, 0.35, 0);
        for (const a of A) { add(a.el, GE.flare, main, 0.075, 0.24, 0.075, 0, -0.17, 0); add(a.el, GE.ring, gold, 0.075, 0.075, 0.4, 0, -0.29, 0, Math.PI / 2); }
        const g = new THREE.Group(); g.position.set(0, 0.55, 0); B.add(g); J.dressed.push(g); J.orbs = g;
        for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const o = new THREE.Mesh(PG.sph, new THREE.MeshBasicMaterial({ color: P.accent })); o.scale.setScalar(0.05); o.position.set(Math.cos(a) * 0.5, Math.sin(a * 2) * 0.1, Math.sin(a) * 0.5); o.frustumCulled = false; g.add(o); }
        break;
      }
      case 'grenadier': {
        // a quilted blast jacket with a high collar, a bandolier of grenade rounds over the left shoulder, grenades on the belt,
        // a padded leather cap with goggles, a sooted face, gauntlet gloves, knee boots, a haversack with a coil of fuse
        dressGrenadier(J, { PG, GE, P, mat, add, main, dark, acc, lea, steel, black });
        break;
      }
    }
    // (what was put on is melted joint by joint like the body under it: gfx.js)
    if (G.GFX && G.GFX.fuse && G.Post && G.Post.active) {
      try {
        const top = J.body.parent, was = new Set(), put = new Set(J.dressed); top.traverse((o) => { if (o.isMesh) was.add(o); });
        G.GFX.fuse(top, {}, null, 'avatar', { still: true, pick: (c) => put.has(c) });
        top.traverse((o) => { if (o.isMesh && !was.has(o)) { o.frustumCulled = false; J.dressed.push(o); } });
      } catch (e) { /* as it was built */ }
    }
    if (J.afterFuse) { try { J.afterFuse(); } catch (e) { /* the clothes without their soot */ } J.afterFuse = null; }
    if (J === AV._J) AV.mats = mats(root);
  };
  // the mage's orbs turn and take the colour of the element in hand
  AV.orbTick = function (J, dt, el) {
    if (!J.orbs) return;
    J.orbs.rotation.y += dt * 2.2;
    const c = el && G.Elem && G.Elem.BY[el] ? G.Elem.BY[el].hex : PAL.mage.accent;
    for (const o of J.orbs.children) o.material.color.setHex(c);
  };

  const rot = (o, x, y, z, k) => { o.rotation.x = U.lerp(o.rotation.x, x, k); o.rotation.y = U.lerp(o.rotation.y, y, k); o.rotation.z = U.lerp(o.rotation.z, z, k); };
  AV.handWorld = function () { root.updateMatrixWorld(true); return J.arms[0].hand.getWorldPosition(V()); };

  AV.update = function (dt, P) {
    if (J.chest && J.dressCls !== P.cls) AV.dress(J, P.cls);
    if (J.orbs) AV.orbTick(J, dt, G.Elem && G.Elem.wEl(P.meleeMode ? P.melee : P.weapon));
    if (!root) return;
    // while easing back to first person, hide the body before the camera can pass through it
    root.visible = !P.dead && (AV.returning ? AV.tpK > 0.55 : AV.tpK > 0.03);
    if (!root.visible) return;
    root.position.copy(P.pos);
    root.rotation.y = P.yaw + Math.PI;
    const k = Math.min(1, dt * 12);
    const t = G.game.time;
    const gr = P.grapple;
    const duel = !!P.duelLock;
    J.gun.visible = !duel;
    J.blade.visible = duel && !!P.melee && P.melee.id !== (G.BARE_MELEE || 'fists');
    if (duel) {
      // a duel: a low guard stance, the legs walking with your speed; a parry snaps the blade up across the body
      root.rotation.x = 0; J.spin = 0;
      J.body.position.y = U.lerp(J.body.position.y, 0.9, k);
      const gd = G.weapons.gd || {}, par = Math.max(gd.pk > 0 ? 1 : 0, gd.kick || 0), sp = Math.min(1, (P.speedH || 0) / 6);
      J.walk = (J.walk || 0) + dt * (4 + (P.speedH || 0) * 1.6);
      const sw = Math.sin(J.walk) * sp;
      rot(J.body, 0.12, 0, 0, k); rot(J.chest, 0.15, 0, 0, k);
      if (par > 0.2) { rot(J.arms[1].sh, -1.9, 0, -0.6, 0.6); rot(J.arms[1].el, -0.7, 0, 0, 0.6); rot(J.arms[0].sh, -1.3, 0, 0.5, 0.6); rot(J.arms[0].el, -1.1, 0, 0, 0.6); }
      else { rot(J.arms[1].sh, -0.9, 0, 0.15, k); rot(J.arms[1].el, -0.9, 0, 0, k); rot(J.arms[0].sh, -0.7, 0, -0.2, k); rot(J.arms[0].el, -1.2, 0, 0, k); }
      rot(J.legs[0].hip, -0.15 + sw * 0.7, 0, 0, k); rot(J.legs[0].kn, 0.3 + Math.max(0, -sw) * 0.8, 0, 0, k);
      rot(J.legs[1].hip, 0.15 - sw * 0.7, 0, 0, k); rot(J.legs[1].kn, 0.3 + Math.max(0, sw) * 0.8, 0, 0, k);
    } else if (P.pileState === 'charge') {
      // tucked into a ball, spinning forward
      root.rotation.x = 0;
      J.spin = (J.spin || 0) + dt * 14;
      rot(J.body, J.spin, 0, 0, 1);
      rot(J.chest, 0.5, 0, 0, k);
      for (const a of J.arms) { rot(a.sh, -0.6, 0, 0, k); rot(a.el, -1.6, 0, 0, k); }
      for (const l of J.legs) { rot(l.hip, -1.7, 0, 0, k); rot(l.kn, 2.2, 0, 0, k); }
    } else if (P.pileState === 'fall') {
      // straight down, both fists cocked over the head
      J.spin = 0;
      rot(J.body, 0.15, 0, 0, k);
      rot(J.chest, 0.3, 0, 0, k);
      for (const [i, a] of J.arms.entries()) { rot(a.sh, -2.9, 0, (i ? -1 : 1) * 0.25, k); rot(a.el, -0.4, 0, 0, k); }
      for (const [i, l] of J.legs.entries()) { rot(l.hip, -0.2 - i * 0.3, 0, 0, k); rot(l.kn, 0.4 + i * 0.6, 0, 0, k); }
    } else if ((P.pileLandT || 0) > 0) {
      // superhero landing: one knee down, fist on the ground
      rot(J.body, 0, 0, 0, k);
      rot(J.chest, 0.7, 0, 0, k);
      rot(J.arms[0].sh, -0.4, 0, 0.1, k); rot(J.arms[0].el, -0.2, 0, 0, k);
      rot(J.arms[1].sh, 0.3, 0, -0.5, k); rot(J.arms[1].el, -0.6, 0, 0, k);
      rot(J.legs[0].hip, -1.4, 0, 0, k); rot(J.legs[0].kn, 1.5, 0, 0, k);
      rot(J.legs[1].hip, 0.6, 0, 0, k); rot(J.legs[1].kn, 1.9, 0, 0, k);
      J.body.position.y = U.lerp(J.body.position.y, 0.55, k);
    } else {
      // grapple / airborne: lead arm reaches toward the hook
      J.body.position.y = U.lerp(J.body.position.y, 0.95, k);
      const sw = Math.sin(t * 6);
      let reachX = -2.3, reachZ = 0.2;
      if (gr.state === 'attached' || gr.state === 'firing' || gr.state === 'reelEnemy') {
        const to = gr.hook.clone().sub(P.chestPos());
        const local = to.applyAxisAngle(V(0, 1, 0), -root.rotation.y);
        reachX = -Math.PI / 2 - Math.atan2(local.y, Math.hypot(local.x, local.z));
        reachZ = Math.atan2(local.x, local.z) * 0.5;
      }
      const lean = U.clamp(P.vel.y * 0.02, -0.3, 0.3);
      rot(J.body, 0.25 - lean, 0, U.clamp(-P.vel.x * 0.005, -0.2, 0.2), k);
      rot(J.chest, 0.1, 0, 0, k);
      rot(J.arms[0].sh, reachX, 0, reachZ, k); rot(J.arms[0].el, 0, 0, 0, k);
      rot(J.arms[1].sh, -1.2, 0, -0.3, k); rot(J.arms[1].el, -0.9, 0, 0, k);
      rot(J.legs[0].hip, 0.5 + sw * 0.25, 0, 0, k); rot(J.legs[0].kn, 0.6 + sw * 0.2, 0, 0, k);
      rot(J.legs[1].hip, -0.2 - sw * 0.25, 0, 0, k); rot(J.legs[1].kn, 1.0 - sw * 0.2, 0, 0, k);
    }
  };
})();
